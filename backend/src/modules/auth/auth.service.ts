import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ActorType, LicenseStatus, StaffRole, User, UserRole } from '@prisma/client';
import {
  buildTotpUri,
  decryptSensitiveField,
  encryptSensitiveField,
  generateRecoveryCredential,
  generateSalt,
  generateSecureToken,
  generateTotpSecret,
  hashSecret,
  sha256Hex,
  verifySecret,
  verifyTotpCode,
} from '../../common/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import {
  LinkDeviceDto,
  LoginUserDto,
  RegisterUserDto,
  RequestTrialDto,
} from './auth.dto';

export function normalizePhone(raw: string): string {
  const cleaned = raw.trim().replace(/[\s\-()]/g, '');
  if (cleaned.startsWith('0') && cleaned.length === 10) {
    return `+254${cleaned.slice(1)}`;
  }
  if (cleaned.startsWith('254') && cleaned.length === 12) {
    return `+${cleaned}`;
  }
  return cleaned;
}

export function isLicenseCurrentlyActive(user: User): boolean {
  if (user.disabled || user.licenseStatus === LicenseStatus.SUSPENDED) {
    return false;
  }
  if (user.role === UserRole.ADMIN || user.licenseStatus === LicenseStatus.PAID_LIFETIME) {
    return true;
  }
  if (
    user.licenseStatus === LicenseStatus.TRIAL_ACTIVE &&
    user.trialExpiresAt &&
    user.trialExpiresAt.getTime() > Date.now()
  ) {
    return true;
  }
  return false;
}

export function serializeUser(user: User) {
  const now = Date.now();
  const trialExpired =
    user.licenseStatus === LicenseStatus.TRIAL_ACTIVE &&
    user.trialExpiresAt !== null &&
    user.trialExpiresAt.getTime() <= now;

  const effectiveStatus = trialExpired ? LicenseStatus.UNPAID : user.licenseStatus;
  const trialDaysRemaining =
    effectiveStatus === LicenseStatus.TRIAL_ACTIVE && user.trialExpiresAt
      ? Math.max(0, Math.ceil((user.trialExpiresAt.getTime() - now) / 86_400_000))
      : 0;

  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    phoneNumber: user.phoneNumber,
    countryCode: user.countryCode,
    role: user.role,
    staffRole: user.role === UserRole.ADMIN ? (user.staffRole ?? StaffRole.SUPER_ADMIN) : null,
    mfaEnabled: user.mfaEnabled,
    licenseStatus: effectiveStatus,
    hasActiveLicense: isLicenseCurrentlyActive(user),
    trialRequestedAt: user.trialRequestedAt,
    trialRequestNote: user.trialRequestNote,
    trialStartsAt: user.trialStartsAt,
    trialExpiresAt: user.trialExpiresAt,
    trialDaysRemaining,
    paidAt: user.paidAt,
    disabled: user.disabled,
    createdAt: user.createdAt,
  };
}

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async register(dto: RegisterUserDto, clientIp?: string, userAgent?: string) {
    const email = dto.email.trim().toLowerCase();
    const phone = normalizePhone(dto.phoneNumber);
    const country = (dto.countryCode ?? 'KE').trim().toUpperCase();

    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { phoneNumber: phone }] },
    });
    if (existing) {
      throw new ConflictException(
        existing.email === email
          ? 'An account with this email already exists.'
          : 'An account with this phone number already exists.',
      );
    }

    const salt = generateSalt();
    const passwordHash = hashSecret(dto.password, salt);
    const wantsTrial = dto.requestTrial === true;

    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email,
        phoneNumber: phone,
        countryCode: country,
        role: UserRole.USER,
        passwordHash,
        salt,
        licenseStatus: wantsTrial
          ? LicenseStatus.TRIAL_REQUESTED
          : LicenseStatus.UNPAID,
        trialRequestedAt: wantsTrial ? new Date() : null,
        trialRequestNote: wantsTrial
          ? dto.trialRequestNote?.trim() || 'Requested free trial during sign-up'
          : null,
      },
    });

    let deviceEnrollment: Record<string, unknown> | null = null;
    if (dto.appDeviceId && dto.appDeviceId.trim().length >= 6) {
      deviceEnrollment = await this.linkDevice(user, {
        appDeviceId: dto.appDeviceId.trim(),
        manufacturer: dto.manufacturer,
        model: dto.model,
        androidVersion: dto.androidVersion,
        appVersion: dto.appVersion,
      });
    }

    const session = await this.createSession(user.id, clientIp, userAgent);

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: user.id,
        action: wantsTrial ? 'USER_REGISTER_TRIAL_REQUEST' : 'USER_REGISTER',
        outcome: 'SUCCESS',
        clientIp,
        details: { countryCode: country, phoneNumber: phone },
      },
    });

    return {
      accessToken: session.rawToken,
      expiresAt: session.expiresAt,
      user: serializeUser(user),
      deviceEnrollment,
    };
  }

  async login(dto: LoginUserDto, clientIp?: string, userAgent?: string) {
    const rawId = dto.identifier.trim();
    const emailCandidate = rawId.toLowerCase();
    const phoneCandidate = normalizePhone(rawId);

    const user = await this.prisma.user.findFirst({
      where: {
        OR: [{ email: emailCandidate }, { phoneNumber: phoneCandidate }],
      },
    });

    if (!user || !verifySecret(dto.password, user.salt, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email/phone or password.');
    }

    if (user.disabled) {
      throw new ForbiddenException(
        'Your account has been suspended. Please contact support.',
      );
    }

    if (user.mfaEnabled && user.mfaSecretEnc) {
      if (!dto.totpCode || !dto.totpCode.trim()) {
        return {
          mfaRequired: true,
          message: 'Enter the 6-digit code from your authenticator app.',
        };
      }
      const secret = decryptSensitiveField(user.mfaSecretEnc);
      if (!verifyTotpCode(secret, dto.totpCode)) {
        throw new UnauthorizedException('Invalid multifactor authentication code.');
      }
    }

    // Auto-expire finished trials cleanly
    let currentUser = user;
    if (
      user.licenseStatus === LicenseStatus.TRIAL_ACTIVE &&
      user.trialExpiresAt &&
      user.trialExpiresAt.getTime() <= Date.now()
    ) {
      currentUser = await this.prisma.user.update({
        where: { id: user.id },
        data: { licenseStatus: LicenseStatus.UNPAID },
      });
    }

    let deviceEnrollment: Record<string, unknown> | null = null;
    if (dto.appDeviceId && dto.appDeviceId.trim().length >= 6) {
      deviceEnrollment = await this.linkDevice(currentUser, {
        appDeviceId: dto.appDeviceId.trim(),
      });
    }

    const session = await this.createSession(currentUser.id, clientIp, userAgent);

    await this.prisma.auditLog.create({
      data: {
        actorType: currentUser.role === UserRole.ADMIN ? ActorType.ADMIN : ActorType.USER,
        actorId: currentUser.id,
        action: 'USER_LOGIN',
        outcome: 'SUCCESS',
        clientIp,
      },
    });

    return {
      accessToken: session.rawToken,
      expiresAt: session.expiresAt,
      user: serializeUser(currentUser),
      deviceEnrollment,
    };
  }

  async logout(sessionId: string) {
    await this.prisma.userSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });
    return { status: 'SIGNED_OUT' };
  }

  async getMe(user: User) {
    const fresh = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      include: {
        deviceLinks: {
          where: { unlinkedAt: null },
          include: {
            device: {
              include: {
                _count: { select: { incidents: true, locations: true } },
              },
            },
          },
        },
        payments: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });

    const totalAlerts = fresh.deviceLinks.reduce(
      (sum, link) => sum + link.device._count.incidents,
      0,
    );

    return {
      user: serializeUser(fresh),
      totalAlerts,
      devices: fresh.deviceLinks.map((l) => ({
        id: l.device.id,
        appDeviceId: l.device.appDeviceId,
        nickname: l.device.nickname,
        manufacturer: l.device.manufacturer,
        model: l.device.model,
        androidVersion: l.device.androidVersion,
        appVersion: l.device.appVersion,
        lastSyncAt: l.device.lastSyncAt,
        alertsCount: l.device._count.incidents,
        locationsCount: l.device._count.locations,
      })),
      payments: fresh.payments.map((p) => ({
        id: p.id,
        amount: p.amount,
        currency: p.currency,
        method: p.method,
        status: p.status,
        payerPhone: p.payerPhone,
        transactionRef: p.transactionRef,
        notes: p.notes,
        createdAt: p.createdAt,
        approvedAt: p.approvedAt,
      })),
    };
  }

  async requestTrial(user: User, dto: RequestTrialDto, clientIp?: string) {
    if (user.licenseStatus === LicenseStatus.PAID_LIFETIME) {
      return {
        message: 'Your account already has an active lifetime license.',
        user: serializeUser(user),
      };
    }
    if (
      user.licenseStatus === LicenseStatus.TRIAL_ACTIVE &&
      user.trialExpiresAt &&
      user.trialExpiresAt.getTime() > Date.now()
    ) {
      return {
        message: 'Your trial is already active.',
        user: serializeUser(user),
      };
    }

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        licenseStatus: LicenseStatus.TRIAL_REQUESTED,
        trialRequestedAt: new Date(),
        trialRequestNote:
          dto.note?.trim() || 'User requested a free trial period from the mobile app.',
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: user.id,
        action: 'TRIAL_REQUESTED',
        outcome: 'PENDING_ADMIN_APPROVAL',
        clientIp,
        details: { note: updated.trialRequestNote },
      },
    });

    return {
      message:
        'Trial request submitted. An administrator will review and activate your trial shortly.',
      user: serializeUser(updated),
    };
  }

  async linkDevice(user: User, dto: LinkDeviceDto) {
    const device = await this.prisma.device.upsert({
      where: { appDeviceId: dto.appDeviceId },
      update: {
        nickname: dto.nickname ?? undefined,
        manufacturer: dto.manufacturer ?? undefined,
        model: dto.model ?? undefined,
        androidVersion: dto.androidVersion ?? undefined,
        appVersion: dto.appVersion ?? undefined,
        enrollmentStatus: 'ENROLLED',
        unenrolledAt: null,
      },
      create: {
        appDeviceId: dto.appDeviceId,
        nickname: dto.nickname ?? `${user.fullName}'s Phone`,
        manufacturer: dto.manufacturer,
        model: dto.model,
        androidVersion: dto.androidVersion,
        appVersion: dto.appVersion,
      },
    });

    await this.prisma.deviceAccountAssociation.upsert({
      where: {
        deviceId_userId: { deviceId: device.id, userId: user.id },
      },
      update: { unlinkedAt: null },
      create: {
        deviceId: device.id,
        userId: user.id,
        role: 'OWNER',
      },
    });

    // Ensure the device has sync credentials if none active yet
    const existingCred = await this.prisma.deviceCredential.findFirst({
      where: { deviceId: device.id, active: true },
    });

    if (!existingCred) {
      const keyId = `dk_${generateSecureToken(12)}`;
      const deviceSecret = generateSecureToken(32);
      const devSalt = generateSalt();
      const recoveryCredential = generateRecoveryCredential();
      const recSalt = generateSalt();

      await this.prisma.$transaction([
        this.prisma.deviceCredential.create({
          data: {
            deviceId: device.id,
            keyId,
            salt: devSalt,
            secretHash: hashSecret(deviceSecret, devSalt),
            active: true,
          },
        }),
        this.prisma.recoveryPortalCredential.create({
          data: {
            deviceId: device.id,
            salt: recSalt,
            credentialHash: hashSecret(recoveryCredential, recSalt),
            label: 'Primary Recovery Credential',
            active: true,
          },
        }),
      ]);

      return {
        deviceId: device.id,
        appDeviceId: device.appDeviceId,
        keyId,
        deviceSecret,
        recoveryCredential,
        newlyEnrolled: true,
      };
    }

    return {
      deviceId: device.id,
      appDeviceId: device.appDeviceId,
      newlyEnrolled: false,
    };
  }

  private async createSession(
    userId: string,
    clientIp?: string,
    userAgent?: string,
  ) {
    const rawToken = generateSecureToken(36);
    const tokenHash = sha256Hex(rawToken);
    const expiresAt = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000); // 365 days persistent mobile login

    await this.prisma.userSession.create({
      data: {
        userId,
        tokenHash,
        expiresAt,
        clientIp: clientIp?.slice(0, 64),
        userAgent: userAgent?.slice(0, 255),
      },
    });

    return { rawToken, expiresAt };
  }

  async setupMfa(user: User) {
    const secret = generateTotpSecret();
    const enc = encryptSensitiveField(secret);
    await this.prisma.user.update({
      where: { id: user.id },
      data: { mfaSecretEnc: enc },
    });
    return {
      secret,
      otpauthUri: buildTotpUri(user.email, secret, 'Mulika Mwizi'),
    };
  }

  async enableMfa(user: User, code: string) {
    const fresh = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!fresh.mfaSecretEnc) {
      throw new BadRequestException('Run MFA setup first before verifying.');
    }
    const secret = decryptSensitiveField(fresh.mfaSecretEnc);
    if (!verifyTotpCode(secret, code)) {
      throw new BadRequestException('Invalid 6-digit authenticator code.');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { mfaEnabled: true },
    });
    await this.prisma.auditLog.create({
      data: {
        actorType: user.role === UserRole.ADMIN ? ActorType.ADMIN : ActorType.USER,
        actorId: user.id,
        action: 'MFA_ENABLED',
        outcome: 'SUCCESS',
      },
    });
    return { mfaEnabled: true, message: 'Multifactor authentication enabled.' };
  }

  async disableMfa(user: User, code: string) {
    const fresh = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (fresh.mfaEnabled && fresh.mfaSecretEnc) {
      const secret = decryptSensitiveField(fresh.mfaSecretEnc);
      if (!verifyTotpCode(secret, code)) {
        throw new BadRequestException('Enter a valid current 6-digit TOTP code to disable MFA.');
      }
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { mfaEnabled: false, mfaSecretEnc: null },
    });
    await this.prisma.auditLog.create({
      data: {
        actorType: user.role === UserRole.ADMIN ? ActorType.ADMIN : ActorType.USER,
        actorId: user.id,
        action: 'MFA_DISABLED',
        outcome: 'SUCCESS',
      },
    });
    return { mfaEnabled: false, message: 'Multifactor authentication disabled.' };
  }

  async listSessions(user: User, currentSessionId?: string) {
    const sessions = await this.prisma.userSession.findMany({
      where: {
        userId: user.id,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
    return {
      sessions: sessions.map((s) => ({
        id: s.id,
        clientIp: s.clientIp,
        userAgent: s.userAgent,
        createdAt: s.createdAt,
        expiresAt: s.expiresAt,
        isCurrent: s.id === currentSessionId,
      })),
    };
  }

  async revokeSession(user: User, sessionId: string) {
    await this.prisma.userSession.updateMany({
      where: { id: sessionId, userId: user.id },
      data: { revokedAt: new Date() },
    });
    return { status: 'REVOKED', sessionId };
  }

  async verifyCurrentPassword(user: User, password: string) {
    const valid = verifySecret(password, user.salt, user.passwordHash);
    return { verified: valid };
  }

  async selfDeleteAccount(rawEmail: string, password: string, clientIp?: string) {
    const email = rawEmail.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: {
        deviceLinks: {
          where: { unlinkedAt: null },
          select: { deviceId: true },
        },
      },
    });

    if (!user || !verifySecret(password, user.salt, user.passwordHash)) {
      throw new UnauthorizedException('Invalid email address or password.');
    }

    if (user.role === UserRole.ADMIN) {
      throw new ForbiddenException(
        'Administrator accounts cannot be deleted through the public self-service form.',
      );
    }

    const linkedDeviceIds = user.deviceLinks.map((d) => d.deviceId);

    await this.prisma.$transaction(async (tx) => {
      // Remove all linked devices owned by this user (cascades GPS locations, photos, incidents, portal sessions)
      if (linkedDeviceIds.length > 0) {
        await tx.device.deleteMany({
          where: { id: { in: linkedDeviceIds } },
        });
      }

      // Remove user account (cascades sessions, tokens, device associations, coupon redemptions, payments)
      await tx.user.delete({
        where: { id: user.id },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: user.id,
          action: 'USER_SELF_DELETE_ACCOUNT',
          outcome: 'DELETED',
          clientIp,
          details: {
            deletedDevicesCount: linkedDeviceIds.length,
          },
        },
      });
    });

    return {
      deleted: true,
      deletedDevicesCount: linkedDeviceIds.length,
      message:
        'Your DMS Mulika Mwizi account and all associated device recovery records have been permanently deleted.',
    };
  }

  /**
   * Returns all saved Alert Mode recovery photos (and latest triggered locations)
   * across every Android device linked to the signed-in user's account, so the
   * user sees photos taken while their phone was lost as soon as they log in.
   */
  async listMyPhotos(user: User, limit = 40) {
    const safeLimit = Math.min(Math.max(Number(limit) || 40, 1), 100);
    const links = await this.prisma.deviceAccountAssociation.findMany({
      where: { userId: user.id, unlinkedAt: null },
      select: { deviceId: true },
    });
    const deviceIds = links.map((l) => l.deviceId);
    if (deviceIds.length === 0) {
      return { total: 0, photos: [] };
    }

    const photos = await this.prisma.recoveryPhoto.findMany({
      where: { deviceId: { in: deviceIds } },
      orderBy: { recordedAt: 'desc' },
      take: safeLimit,
      include: {
        device: {
          select: {
            id: true,
            appDeviceId: true,
            nickname: true,
            manufacturer: true,
            model: true,
          },
        },
        incident: {
          select: {
            id: true,
            clientIncidentId: true,
            status: true,
            triggerSource: true,
          },
        },
      },
    });

    return {
      total: photos.length,
      photos: photos.map((p) => {
        const deviceLabel =
          p.device.nickname ||
          [p.device.manufacturer, p.device.model].filter(Boolean).join(' ') ||
          p.device.appDeviceId;
        return {
          id: p.id,
          clientPhotoId: p.clientPhotoId,
          deviceId: p.deviceId,
          appDeviceId: p.device.appDeviceId,
          deviceLabel,
          incidentId: p.incidentId,
          incidentCode: p.incident?.clientIncidentId ?? null,
          incidentStatus: p.incident?.status ?? null,
          triggerReason: p.triggerReason,
          mimeType: p.mimeType,
          imageBase64: p.imageBase64,
          imageDataUrl: `data:${p.mimeType};base64,${p.imageBase64}`,
          byteSize: p.byteSize,
          batteryPercent: p.batteryPercent,
          recordedAt: p.recordedAt.toISOString(),
          uploadedAt: p.uploadedAt.toISOString(),
        };
      }),
    };
  }
}

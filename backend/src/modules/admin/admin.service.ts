import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  ActorType,
  CouponBenefitType,
  IncidentStatus,
  LicenseStatus,
  PaymentMethod,
  PaymentStatus,
  StaffRole,
  User,
  UserRole,
} from '@prisma/client';
import { randomBytes } from 'crypto';
import { encryptSensitiveField, generateSalt, hashSecret } from '../../common/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizePhone, serializeUser } from '../auth/auth.service';
import { BillingService } from '../billing/billing.service';
import {
  AdminCreateUserDto,
  BulkGrantLifetimeDto,
  CreateCouponDto,
  GrantTrialDto,
  RejectPaymentDto,
  TestMpesaStkDto,
  UpdateBillingSettingsDto,
  UpdateLicenseDto,
} from './admin.dto';

@Injectable()
export class AdminService implements OnModuleInit {
  private readonly logger = new Logger(AdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly billingService: BillingService,
  ) {}

  async onModuleInit() {
    await this.ensureDefaultSettingsAndAdmin();
  }

  private async ensureDefaultSettingsAndAdmin() {
    try {
      await this.billingService.getOrCreateBillingSettings();

      const adminEmail = (process.env.ADMIN_EMAIL || 'mettoalex@gmail.com')
        .trim()
        .toLowerCase();
      const adminPassword = (process.env.ADMIN_PASSWORD || 'Digital@2026').trim();
      const adminPhone = normalizePhone(process.env.ADMIN_PHONE || '+254700000000');
      const adminName = (process.env.ADMIN_NAME || 'Mulika Mwizi Administrator').trim();

      const existingByEmail = await this.prisma.user.findUnique({
        where: { email: adminEmail },
      });

      if (!existingByEmail && adminPassword.length >= 6) {
        const phoneTaken = await this.prisma.user.findUnique({
          where: { phoneNumber: adminPhone },
        });
        const salt = generateSalt();
        await this.prisma.user.create({
          data: {
            fullName: adminName,
            email: adminEmail,
            phoneNumber: phoneTaken ? null : adminPhone,
            countryCode: 'KE',
            role: UserRole.ADMIN,
            staffRole: StaffRole.SUPER_ADMIN,
            passwordHash: hashSecret(adminPassword, salt),
            salt,
            licenseStatus: LicenseStatus.PAID_LIFETIME,
            paidAt: new Date(),
            emailVerified: true,
          },
        });
        this.logger.log(`Seeded Administrator account (${adminEmail}).`);
      } else if (existingByEmail && existingByEmail.role !== UserRole.ADMIN) {
        await this.prisma.user.update({
          where: { id: existingByEmail.id },
          data: {
            role: UserRole.ADMIN,
            licenseStatus: LicenseStatus.PAID_LIFETIME,
            disabled: false,
          },
        });
        this.logger.log(`Promoted Administrator account (${adminEmail}).`);
      }
    } catch (err) {
      this.logger.warn(`Admin bootstrap skipped/deferred: ${(err as Error).message}`);
    }
  }

  async getOverview() {
    const [
      totalUsers,
      paidUsers,
      activeTrials,
      trialRequests,
      pendingPayments,
      totalDevices,
      totalAlerts,
      activeAlerts,
      completedKes,
      completedUsd,
      settings,
    ] = await Promise.all([
      this.prisma.user.count({ where: { role: UserRole.USER } }),
      this.prisma.user.count({
        where: { role: UserRole.USER, licenseStatus: LicenseStatus.PAID_LIFETIME },
      }),
      this.prisma.user.count({
        where: {
          role: UserRole.USER,
          licenseStatus: LicenseStatus.TRIAL_ACTIVE,
          trialExpiresAt: { gt: new Date() },
        },
      }),
      this.prisma.user.count({
        where: { role: UserRole.USER, licenseStatus: LicenseStatus.TRIAL_REQUESTED },
      }),
      this.prisma.payment.count({ where: { status: PaymentStatus.PENDING } }),
      this.prisma.device.count(),
      this.prisma.recoveryIncident.count(),
      this.prisma.recoveryIncident.count({ where: { status: IncidentStatus.ACTIVE } }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: { status: PaymentStatus.COMPLETED, currency: 'KES' },
      }),
      this.prisma.payment.aggregate({
        _sum: { amount: true },
        where: { status: PaymentStatus.COMPLETED, currency: 'USD' },
      }),
      this.billingService.getOrCreateBillingSettings(),
    ]);

    return {
      metrics: {
        totalUsers,
        paidUsers,
        activeTrials,
        trialRequests,
        pendingPayments,
        totalDevices,
        totalAlerts,
        activeAlerts,
        revenueKes: completedKes._sum.amount ?? 0,
        revenueUsd: completedUsd._sum.amount ?? 0,
      },
      billingSettings: settings,
    };
  }

  async listUsers(search?: string, statusFilter?: string) {
    const where: Record<string, unknown> = {};
    if (statusFilter && statusFilter !== 'ALL') {
      where.licenseStatus = statusFilter;
    }
    if (search && search.trim().length > 0) {
      const q = search.trim();
      where.OR = [
        { fullName: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phoneNumber: { contains: q, mode: 'insensitive' } },
      ];
    }

    const users = await this.prisma.user.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 250,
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
          take: 3,
        },
      },
    });

    return {
      users: users.map((u) => {
        const alertsCount = u.deviceLinks.reduce(
          (sum, link) => sum + link.device._count.incidents,
          0,
        );
        const locationsCount = u.deviceLinks.reduce(
          (sum, link) => sum + link.device._count.locations,
          0,
        );
        return {
          ...serializeUser(u),
          devicesCount: u.deviceLinks.length,
          alertsCount,
          locationsCount,
          devices: u.deviceLinks.map((l) => ({
            id: l.device.id,
            appDeviceId: l.device.appDeviceId,
            model: l.device.model,
            manufacturer: l.device.manufacturer,
            lastSyncAt: l.device.lastSyncAt,
            alertsCount: l.device._count.incidents,
          })),
          latestPayment: u.payments[0] ?? null,
        };
      }),
    };
  }

  async createUser(admin: User, dto: AdminCreateUserDto, clientIp?: string) {
    const email = dto.email.trim().toLowerCase();
    const phone = normalizePhone(dto.phoneNumber);
    const existing = await this.prisma.user.findFirst({
      where: { OR: [{ email }, { phoneNumber: phone }] },
    });
    if (existing) {
      throw new ConflictException('A user with this email or phone number already exists.');
    }

    const settings = await this.billingService.getOrCreateBillingSettings();
    const salt = generateSalt();
    const passwordHash = hashSecret(dto.password, salt);

    const license = (dto.initialLicense ?? 'UNPAID') as LicenseStatus;
    const now = new Date();
    const trialDays = dto.trialDays ?? settings.defaultTrialDays;

    const user = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email,
        phoneNumber: phone,
        countryCode: (dto.countryCode ?? 'KE').trim().toUpperCase(),
        role: (dto.role ?? 'USER') as UserRole,
        passwordHash,
        salt,
        licenseStatus: license,
        trialStartsAt: license === LicenseStatus.TRIAL_ACTIVE ? now : null,
        trialExpiresAt:
          license === LicenseStatus.TRIAL_ACTIVE
            ? new Date(now.getTime() + trialDays * 86_400_000)
            : null,
        paidAt: license === LicenseStatus.PAID_LIFETIME ? now : null,
      },
    });

    if (license === LicenseStatus.PAID_LIFETIME) {
      await this.prisma.payment.create({
        data: {
          userId: user.id,
          amount: user.countryCode === 'KE' ? settings.feeKes : settings.feeUsd,
          currency: user.countryCode === 'KE' ? 'KES' : 'USD',
          method: PaymentMethod.ADMIN_GRANTED,
          status: PaymentStatus.COMPLETED,
          payerPhone: user.phoneNumber,
          transactionRef: `ADMIN-${Date.now().toString(36).toUpperCase()}`,
          notes: `Created as Paid Lifetime by ${admin.email}`,
          approvedById: admin.id,
          approvedAt: now,
        },
      });
    }

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'ADMIN_CREATE_USER',
        outcome: 'SUCCESS',
        clientIp,
        details: { createdUserId: user.id, email: user.email, license },
      },
    });

    return { user: serializeUser(user) };
  }

  async grantOrRevokeTrial(
    admin: User,
    userId: string,
    dto: GrantTrialDto,
    clientIp?: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');

    if (dto.revoke) {
      const updated = await this.prisma.user.update({
        where: { id: userId },
        data: {
          licenseStatus: LicenseStatus.UNPAID,
          trialExpiresAt: new Date(),
        },
      });
      return { message: 'Trial revoked.', user: serializeUser(updated) };
    }

    const settings = await this.billingService.getOrCreateBillingSettings();
    const days = dto.days ?? settings.defaultTrialDays;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + days * 86_400_000);

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        licenseStatus: LicenseStatus.TRIAL_ACTIVE,
        trialStartsAt: now,
        trialExpiresAt: expiresAt,
        disabled: false,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'ADMIN_GRANT_TRIAL',
        outcome: 'TRIAL_ACTIVE',
        clientIp,
        details: { targetUserId: userId, days, expiresAt },
      },
    });

    return {
      message: `Granted ${days}-day trial until ${expiresAt.toISOString().slice(0, 10)}.`,
      user: serializeUser(updated),
    };
  }

  async updateUserLicense(
    admin: User,
    userId: string,
    dto: UpdateLicenseDto,
    clientIp?: string,
  ) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new NotFoundException('User not found.');

    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: {
        licenseStatus: dto.licenseStatus as LicenseStatus,
        paidAt:
          dto.licenseStatus === 'PAID_LIFETIME' ? user.paidAt ?? new Date() : user.paidAt,
        disabled:
          dto.disabled !== undefined
            ? dto.disabled
            : dto.licenseStatus === 'SUSPENDED',
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'ADMIN_UPDATE_LICENSE',
        outcome: dto.licenseStatus,
        clientIp,
        details: { targetUserId: userId, note: dto.note },
      },
    });

    return { user: serializeUser(updated) };
  }

  async listPayments(statusFilter?: string) {
    const where: Record<string, unknown> = {};
    if (statusFilter && statusFilter !== 'ALL') {
      where.status = statusFilter;
    }

    const payments = await this.prisma.payment.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: 250,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            phoneNumber: true,
            countryCode: true,
            licenseStatus: true,
          },
        },
      },
    });

    return { payments };
  }

  async approvePayment(admin: User, paymentId: string, clientIp?: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });
    if (!payment) throw new NotFoundException('Payment not found.');

    const now = new Date();
    const [updatedPayment, updatedUser] = await this.prisma.$transaction([
      this.prisma.payment.update({
        where: { id: paymentId },
        data: {
          status: PaymentStatus.COMPLETED,
          approvedById: admin.id,
          approvedAt: now,
        },
      }),
      this.prisma.user.update({
        where: { id: payment.userId },
        data: {
          licenseStatus: LicenseStatus.PAID_LIFETIME,
          paidAt: now,
          disabled: false,
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorType: ActorType.ADMIN,
          actorId: admin.id,
          action: 'ADMIN_APPROVE_PAYMENT',
          outcome: 'PAID_LIFETIME',
          clientIp,
          details: {
            paymentId,
            userId: payment.userId,
            amount: payment.amount,
            currency: payment.currency,
            transactionRef: payment.transactionRef,
          },
        },
      }),
    ]);

    return {
      message: 'Payment approved and lifetime license activated.',
      payment: updatedPayment,
      user: serializeUser(updatedUser),
    };
  }

  async rejectPayment(
    admin: User,
    paymentId: string,
    dto: RejectPaymentDto,
    clientIp?: string,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });
    if (!payment) throw new NotFoundException('Payment not found.');

    const updatedPayment = await this.prisma.payment.update({
      where: { id: paymentId },
      data: {
        status: PaymentStatus.REJECTED,
        notes: dto.reason?.trim() || 'Rejected by administrator',
        approvedById: admin.id,
        approvedAt: new Date(),
      },
    });

    await this.prisma.user.updateMany({
      where: {
        id: payment.userId,
        licenseStatus: LicenseStatus.PENDING_PAYMENT,
      },
      data: { licenseStatus: LicenseStatus.UNPAID },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'ADMIN_REJECT_PAYMENT',
        outcome: 'REJECTED',
        clientIp,
        details: { paymentId, reason: dto.reason },
      },
    });

    return { message: 'Payment rejected.', payment: updatedPayment };
  }

  async listAlerts() {
    const incidents = await this.prisma.recoveryIncident.findMany({
      orderBy: { activatedAt: 'desc' },
      take: 200,
      include: {
        device: {
          include: {
            accountAssociations: {
              where: { unlinkedAt: null },
              include: {
                user: {
                  select: {
                    id: true,
                    fullName: true,
                    email: true,
                    phoneNumber: true,
                    countryCode: true,
                  },
                },
              },
            },
          },
        },
        locations: {
          orderBy: { recordedAt: 'desc' },
          take: 1,
        },
      },
    });

    return {
      alerts: incidents.map((inc) => {
        const owner = inc.device.accountAssociations[0]?.user ?? null;
        const latestLoc = inc.locations[0] ?? null;
        return {
          id: inc.id,
          clientIncidentId: inc.clientIncidentId,
          status: inc.status,
          triggerSource: inc.triggerSource,
          activatedAt: inc.activatedAt,
          recoveredAt: inc.recoveredAt,
          recoveryMethod: inc.recoveryMethod,
          device: {
            id: inc.device.id,
            appDeviceId: inc.device.appDeviceId,
            nickname: inc.device.nickname,
            manufacturer: inc.device.manufacturer,
            model: inc.device.model,
          },
          owner,
          latestLocation: latestLoc
            ? {
                latitude: latestLoc.latitude,
                longitude: latestLoc.longitude,
                accuracyMeters: latestLoc.accuracyMeters,
                batteryPercent: latestLoc.batteryPercent,
                recordedAt: latestLoc.recordedAt,
              }
            : null,
        };
      }),
    };
  }

  async getBillingSettings(admin?: User) {
    const includeSecrets = !admin || admin.staffRole === StaffRole.SUPER_ADMIN;
    return this.billingService.getAdminBillingSettings(includeSecrets);
  }

  async updateBillingSettings(
    admin: User,
    dto: UpdateBillingSettingsDto,
    clientIp?: string,
  ) {
    await this.billingService.getOrCreateBillingSettings();

    const data: Record<string, unknown> = {
      feeKes: dto.feeKes ?? undefined,
      feeUsd: dto.feeUsd ?? undefined,
      defaultTrialDays: dto.defaultTrialDays ?? undefined,
      mpesaEnv: dto.mpesaEnv ?? undefined,
      mpesaShortcode: dto.mpesaShortcode !== undefined ? dto.mpesaShortcode.trim() : undefined,
      mpesaPartyB: dto.mpesaPartyB !== undefined ? dto.mpesaPartyB.trim() : undefined,
      mpesaTransactionType: dto.mpesaTransactionType ?? undefined,
      mpesaCallbackUrl: dto.mpesaCallbackUrl !== undefined ? dto.mpesaCallbackUrl.trim() : undefined,
      mpesaPaybill:
        dto.mpesaPaybill !== undefined
          ? dto.mpesaPaybill.trim()
          : dto.mpesaShortcode !== undefined
            ? dto.mpesaShortcode.trim()
            : undefined,
      mpesaAccountName: dto.mpesaAccountName !== undefined ? dto.mpesaAccountName.trim() : undefined,
      mpesaInstructions: dto.mpesaInstructions ?? undefined,
      bankTransferInstructions: dto.bankTransferInstructions ?? undefined,
      usdPaymentLink: dto.usdPaymentLink ?? undefined,
    };

    if (dto.mpesaConsumerKey && dto.mpesaConsumerKey.replace(/\s+/g, '').length > 0) {
      data.mpesaConsumerKeyEnc = encryptSensitiveField(dto.mpesaConsumerKey.replace(/\s+/g, ''));
    }
    if (dto.mpesaConsumerSecret && dto.mpesaConsumerSecret.replace(/\s+/g, '').length > 0) {
      data.mpesaConsumerSecretEnc = encryptSensitiveField(dto.mpesaConsumerSecret.replace(/\s+/g, ''));
    }
    if (dto.mpesaPasskey && dto.mpesaPasskey.replace(/\s+/g, '').length > 0) {
      data.mpesaPasskeyEnc = encryptSensitiveField(dto.mpesaPasskey.replace(/\s+/g, ''));
    }

    const updated = await this.prisma.billingSettings.update({
      where: { id: 'default' },
      data,
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'ADMIN_UPDATE_BILLING_SETTINGS',
        outcome: 'SUCCESS',
        clientIp,
        details: {
          feeKes: updated.feeKes,
          feeUsd: updated.feeUsd,
          defaultTrialDays: updated.defaultTrialDays,
          mpesaEnv: updated.mpesaEnv,
          mpesaShortcode: updated.mpesaShortcode,
          mpesaTransactionType: updated.mpesaTransactionType,
          updatedSecrets: {
            consumerKey: Boolean(dto.mpesaConsumerKey?.trim()),
            consumerSecret: Boolean(dto.mpesaConsumerSecret?.trim()),
            passkey: Boolean(dto.mpesaPasskey?.trim()),
          },
        },
      },
    });

    return this.billingService.getAdminBillingSettings(true);
  }

  async testMpesaConnection() {
    return this.billingService.testMpesaOAuthConnection();
  }

  async testMpesaStkPush(admin: User, dto: TestMpesaStkDto, clientIp?: string) {
    const res = await this.billingService.adminTestMpesaStkPush(
      dto.phoneNumber,
      dto.amount ?? 1,
    );
    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'ADMIN_TEST_MPESA_STK',
        outcome: res.ok ? 'STK_SENT' : 'FAILED',
        clientIp,
        details: {
          phoneNumber: dto.phoneNumber,
          amount: dto.amount ?? 1,
          environment: res.environment,
          checkoutRequestId: 'checkoutRequestId' in res ? res.checkoutRequestId : null,
          message: res.message,
        },
      },
    });
    return res;
  }

  async queryTestMpesaStkStatus(checkoutRequestId: string) {
    return this.billingService.adminQueryMpesaStkStatus(checkoutRequestId);
  }

  async grantLifetimeBulk(
    admin: User,
    dto: BulkGrantLifetimeDto,
    clientIp?: string,
  ) {
    const rawIds = (dto.userIds ?? []).map((v) => v.trim()).filter(Boolean);
    const rawIdentifiers = (dto.identifiers ?? [])
      .map((v) => v.trim())
      .filter(Boolean);

    if (rawIds.length === 0 && rawIdentifiers.length === 0) {
      throw new BadRequestException('Select at least one user or provide email/phone identifiers.');
    }

    const matchedUsers = new Map<string, User>();
    const notFound: string[] = [];

    if (rawIds.length > 0) {
      const byIds = await this.prisma.user.findMany({
        where: { id: { in: rawIds } },
      });
      for (const u of byIds) matchedUsers.set(u.id, u);
    }

    for (const ident of rawIdentifiers) {
      const lower = ident.toLowerCase();
      const normPhone = normalizePhone(ident);
      const found = await this.prisma.user.findFirst({
        where: {
          OR: [
            { email: lower },
            { phoneNumber: normPhone },
            { phoneNumber: ident },
          ],
        },
      });
      if (found) {
        matchedUsers.set(found.id, found);
      } else {
        notFound.push(ident);
      }
    }

    const now = new Date();
    const note = dto.note?.trim() || `Free lifetime access granted by ${admin.email}`;
    const grantedUsers: ReturnType<typeof serializeUser>[] = [];

    for (const user of matchedUsers.values()) {
      const updated = await this.prisma.user.update({
        where: { id: user.id },
        data: {
          licenseStatus: LicenseStatus.PAID_LIFETIME,
          paidAt: user.paidAt ?? now,
          disabled: false,
        },
      });
      await this.prisma.payment.create({
        data: {
          userId: user.id,
          amount: 0,
          currency: user.countryCode === 'KE' ? 'KES' : 'USD',
          method: PaymentMethod.ADMIN_GRANTED,
          status: PaymentStatus.COMPLETED,
          payerPhone: user.phoneNumber,
          transactionRef: `FREE-LIFE-${randomBytes(3).toString('hex').toUpperCase()}`,
          notes: note,
          approvedById: admin.id,
          approvedAt: now,
        },
      });
      grantedUsers.push(serializeUser(updated));
    }

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'ADMIN_BULK_GRANT_LIFETIME',
        outcome: 'SUCCESS',
        clientIp,
        details: {
          grantedCount: grantedUsers.length,
          notFound,
          note,
        },
      },
    });

    return {
      message: `Granted free lifetime access to ${grantedUsers.length} user(s).${
        notFound.length > 0 ? ` Not found: ${notFound.join(', ')}` : ''
      }`,
      grantedCount: grantedUsers.length,
      notFound,
      users: grantedUsers,
    };
  }

  async listCoupons() {
    const coupons = await this.prisma.couponCode.findMany({
      orderBy: { createdAt: 'desc' },
      include: {
        redemptions: {
          orderBy: { redeemedAt: 'desc' },
          take: 10,
          include: {
            user: {
              select: { id: true, fullName: true, email: true, phoneNumber: true },
            },
          },
        },
      },
    });
    return { coupons };
  }

  async createCoupon(admin: User, dto: CreateCouponDto, clientIp?: string) {
    const rawCode = dto.code?.trim();
    const code = rawCode
      ? rawCode.toUpperCase().replace(/[^A-Z0-9\-_]/g, '')
      : `MULIKA-${randomBytes(3).toString('hex').toUpperCase()}`;

    if (code.length < 3) {
      throw new BadRequestException('Coupon code must contain at least 3 alphanumeric characters.');
    }

    const exists = await this.prisma.couponCode.findUnique({ where: { code } });
    if (exists) {
      throw new ConflictException(`Coupon code "${code}" already exists.`);
    }

    const benefitType =
      dto.benefitType === 'TRIAL_DAYS'
        ? CouponBenefitType.TRIAL_DAYS
        : CouponBenefitType.LIFETIME;
    const durationDays =
      benefitType === CouponBenefitType.TRIAL_DAYS ? dto.durationDays ?? 30 : null;

    const coupon = await this.prisma.couponCode.create({
      data: {
        code,
        benefitType,
        durationDays,
        maxUses: dto.maxUses ?? null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        note: dto.note?.trim() || null,
        createdById: admin.id,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'ADMIN_CREATE_COUPON',
        outcome: 'SUCCESS',
        clientIp,
        details: {
          couponId: coupon.id,
          code: coupon.code,
          benefitType: coupon.benefitType,
          maxUses: coupon.maxUses,
        },
      },
    });

    return { message: `Coupon ${coupon.code} created.`, coupon };
  }

  async toggleCoupon(admin: User, couponId: string, clientIp?: string) {
    const existing = await this.prisma.couponCode.findUnique({ where: { id: couponId } });
    if (!existing) throw new NotFoundException('Coupon not found.');

    const updated = await this.prisma.couponCode.update({
      where: { id: couponId },
      data: { isActive: !existing.isActive },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'ADMIN_TOGGLE_COUPON',
        outcome: updated.isActive ? 'ACTIVE' : 'DISABLED',
        clientIp,
        details: { couponId, code: updated.code },
      },
    });

    return {
      message: `Coupon ${updated.code} is now ${updated.isActive ? 'active' : 'disabled'}.`,
      coupon: updated,
    };
  }

  async deleteCoupon(admin: User, couponId: string, clientIp?: string) {
    const existing = await this.prisma.couponCode.findUnique({ where: { id: couponId } });
    if (!existing) throw new NotFoundException('Coupon not found.');

    await this.prisma.couponCode.delete({ where: { id: couponId } });
    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'ADMIN_DELETE_COUPON',
        outcome: 'DELETED',
        clientIp,
        details: { couponId, code: existing.code },
      },
    });

    return { message: `Coupon ${existing.code} deleted.` };
  }

  async listDevicePhotos(deviceIdOrAppId: string) {
    const device = await this.prisma.device.findFirst({
      where: {
        OR: [{ id: deviceIdOrAppId }, { appDeviceId: deviceIdOrAppId }],
      },
    });
    if (!device) {
      throw new NotFoundException('Device not found.');
    }

    const photos = await this.prisma.recoveryPhoto.findMany({
      where: { deviceId: device.id },
      orderBy: { recordedAt: 'desc' },
      take: 40,
    });

    return {
      deviceId: device.id,
      appDeviceId: device.appDeviceId,
      photos: photos.map((p) => ({
        id: p.id,
        clientPhotoId: p.clientPhotoId,
        incidentId: p.incidentId,
        triggerReason: p.triggerReason,
        mimeType: p.mimeType,
        imageDataUrl: `data:${p.mimeType};base64,${p.imageBase64}`,
        byteSize: p.byteSize,
        batteryPercent: p.batteryPercent,
        recordedAt: p.recordedAt.toISOString(),
        uploadedAt: p.uploadedAt.toISOString(),
      })),
    };
  }

  async listDeviceRecordings(deviceIdOrAppId: string) {
    const device = await this.prisma.device.findFirst({
      where: {
        OR: [{ id: deviceIdOrAppId }, { appDeviceId: deviceIdOrAppId }],
      },
    });
    if (!device) {
      throw new NotFoundException('Device not found.');
    }

    const recordings = await this.prisma.recoveryRecording.findMany({
      where: { deviceId: device.id },
      orderBy: { recordedAt: 'desc' },
      take: 40,
    });

    return {
      deviceId: device.id,
      appDeviceId: device.appDeviceId,
      recordings: recordings.map((r) => ({
        id: r.id,
        clientRecordingId: r.clientRecordingId,
        incidentId: r.incidentId,
        triggerReason: r.triggerReason,
        mimeType: r.mimeType,
        audioDataUrl: `data:${r.mimeType};base64,${r.audioBase64}`,
        durationSeconds: r.durationSeconds,
        byteSize: r.byteSize,
        batteryPercent: r.batteryPercent,
        recordedAt: r.recordedAt.toISOString(),
        uploadedAt: r.uploadedAt.toISOString(),
      })),
    };
  }

  /**
   * Unified Evidence Hub feed: returns ALL recovery photos, ALL ambient audio recordings,
   * and ALL triggered alarm GPS locations across all triggered devices.
   */
  async listAllEvidence(deviceId?: string, search?: string) {
    const q = search?.trim();
    const deviceFilter =
      deviceId && deviceId !== 'ALL'
        ? { id: deviceId }
        : q
          ? {
              OR: [
                { appDeviceId: { contains: q, mode: 'insensitive' as const } },
                { model: { contains: q, mode: 'insensitive' as const } },
                { nickname: { contains: q, mode: 'insensitive' as const } },
              ],
            }
          : undefined;

    const deviceInclude = {
      select: {
        id: true,
        appDeviceId: true,
        nickname: true,
        manufacturer: true,
        model: true,
        accountAssociations: {
          where: { unlinkedAt: null },
          take: 1,
          include: {
            user: {
              select: { fullName: true, phoneNumber: true, email: true },
            },
          },
        },
      },
    };

    const [photos, recordings, locations, triggeredDevices] = await Promise.all([
      this.prisma.recoveryPhoto.findMany({
        where: deviceFilter ? { device: deviceFilter } : {},
        orderBy: { recordedAt: 'desc' },
        take: 100,
        include: {
          device: deviceInclude,
          incident: { select: { id: true, clientIncidentId: true, status: true, triggerSource: true } },
        },
      }),
      this.prisma.recoveryRecording.findMany({
        where: deviceFilter ? { device: deviceFilter } : {},
        orderBy: { recordedAt: 'desc' },
        take: 100,
        include: {
          device: deviceInclude,
          incident: { select: { id: true, clientIncidentId: true, status: true, triggerSource: true } },
        },
      }),
      this.prisma.locationRecord.findMany({
        where: {
          ...(deviceFilter ? { device: deviceFilter } : {}),
          OR: [
            { incidentId: { not: null } },
            { device: { incidents: { some: {} } } },
          ],
        },
        orderBy: { recordedAt: 'desc' },
        take: 250,
        include: {
          device: deviceInclude,
          incident: { select: { id: true, clientIncidentId: true, status: true, triggerSource: true, activatedAt: true } },
        },
      }),
      this.prisma.device.findMany({
        where: {
          OR: [
            { incidents: { some: {} } },
            { photos: { some: {} } },
            { recordings: { some: {} } },
          ],
        },
        select: {
          id: true,
          appDeviceId: true,
          nickname: true,
          manufacturer: true,
          model: true,
        },
        orderBy: { lastSyncAt: 'desc' },
        take: 100,
      }),
    ]);

    const mapOwner = (d: {
      accountAssociations: Array<{ user: { fullName: string; phoneNumber: string | null; email: string } }>;
    }) => d.accountAssociations[0]?.user ?? null;

    return {
      summary: {
        totalPhotos: photos.length,
        totalRecordings: recordings.length,
        totalLocations: locations.length,
        triggeredDevicesCount: triggeredDevices.length,
      },
      devices: triggeredDevices,
      photos: photos.map((p) => ({
        id: p.id,
        deviceId: p.deviceId,
        appDeviceId: p.device.appDeviceId,
        deviceLabel: `${p.device.manufacturer ?? 'Android'} ${p.device.model ?? ''}`.trim(),
        owner: mapOwner(p.device),
        incident: p.incident,
        clientPhotoId: p.clientPhotoId,
        triggerReason: p.triggerReason,
        mimeType: p.mimeType,
        imageDataUrl: `data:${p.mimeType};base64,${p.imageBase64}`,
        byteSize: p.byteSize,
        batteryPercent: p.batteryPercent,
        recordedAt: p.recordedAt.toISOString(),
        uploadedAt: p.uploadedAt.toISOString(),
      })),
      recordings: recordings.map((r) => ({
        id: r.id,
        deviceId: r.deviceId,
        appDeviceId: r.device.appDeviceId,
        deviceLabel: `${r.device.manufacturer ?? 'Android'} ${r.device.model ?? ''}`.trim(),
        owner: mapOwner(r.device),
        incident: r.incident,
        clientRecordingId: r.clientRecordingId,
        triggerReason: r.triggerReason,
        mimeType: r.mimeType,
        audioDataUrl: `data:${r.mimeType};base64,${r.audioBase64}`,
        durationSeconds: r.durationSeconds,
        byteSize: r.byteSize,
        batteryPercent: r.batteryPercent,
        recordedAt: r.recordedAt.toISOString(),
        uploadedAt: r.uploadedAt.toISOString(),
      })),
      locations: locations.map((l) => ({
        id: l.id,
        deviceId: l.deviceId,
        appDeviceId: l.device.appDeviceId,
        deviceLabel: `${l.device.manufacturer ?? 'Android'} ${l.device.model ?? ''}`.trim(),
        owner: mapOwner(l.device),
        incident: l.incident,
        latitude: l.latitude,
        longitude: l.longitude,
        accuracyMeters: l.accuracyMeters,
        provider: l.provider,
        batteryPercent: l.batteryPercent,
        connectivityStatus: l.connectivityStatus,
        recordedAt: l.recordedAt.toISOString(),
        uploadedAt: l.uploadedAt.toISOString(),
      })),
    };
  }
}

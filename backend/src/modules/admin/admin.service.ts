import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  ActorType,
  IncidentStatus,
  LicenseStatus,
  PaymentMethod,
  PaymentStatus,
  StaffRole,
  User,
  UserRole,
} from '@prisma/client';
import { generateSalt, hashSecret } from '../../common/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizePhone, serializeUser } from '../auth/auth.service';
import { BillingService } from '../billing/billing.service';
import {
  AdminCreateUserDto,
  GrantTrialDto,
  RejectPaymentDto,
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

  async getBillingSettings() {
    return this.billingService.getOrCreateBillingSettings();
  }

  async updateBillingSettings(
    admin: User,
    dto: UpdateBillingSettingsDto,
    clientIp?: string,
  ) {
    await this.billingService.getOrCreateBillingSettings();
    const updated = await this.prisma.billingSettings.update({
      where: { id: 'default' },
      data: {
        feeKes: dto.feeKes ?? undefined,
        feeUsd: dto.feeUsd ?? undefined,
        defaultTrialDays: dto.defaultTrialDays ?? undefined,
        mpesaPaybill: dto.mpesaPaybill ?? undefined,
        mpesaAccountName: dto.mpesaAccountName ?? undefined,
        mpesaInstructions: dto.mpesaInstructions ?? undefined,
        bankTransferInstructions: dto.bankTransferInstructions ?? undefined,
        usdPaymentLink: dto.usdPaymentLink ?? undefined,
      },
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
        },
      },
    });

    return updated;
  }
}

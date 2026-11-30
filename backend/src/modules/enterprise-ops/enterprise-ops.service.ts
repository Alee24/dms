import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  OnModuleInit,
} from '@nestjs/common';
import {
  ActorType,
  IncidentStatus,
  LicenseStatus,
  Prisma,
  StaffRole,
  User,
  UserRole,
} from '@prisma/client';
import {
  generateRecoveryCredential,
  generateSalt,
  generateSecureToken,
  hashSecret,
} from '../../common/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import { normalizePhone, serializeUser } from '../auth/auth.service';
import {
  AdminEnrollDeviceDto,
  CreateLocationAuthDto,
  CreateStaffDto,
  UpdateIncidentCaseDto,
  UpdateStaffRoleDto,
  UpdateSystemSettingsDto,
} from './enterprise-ops.dto';

const RECENT_LOCATION_THRESHOLD_MS = 15 * 60 * 1000; // 15 minutes

@Injectable()
export class EnterpriseOpsService implements OnModuleInit {
  private readonly logger = new Logger(EnterpriseOpsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.seedRolesPermissionsAndSettings();
  }

  private async seedRolesPermissionsAndSettings() {
    try {
      await this.getOrCreateSystemSettings();

      const roleDefs = [
        {
          code: 'SUPER_ADMIN',
          name: 'Super Administrator',
          description:
            'Full platform administration, RBAC management, case-based location authorization, billing, and system settings.',
          perms: [
            'dashboard:read',
            'devices:read',
            'devices:enroll',
            'incidents:read',
            'incidents:manage',
            'locations:read_authorized',
            'locations:authorize_staff',
            'security_events:read',
            'sync:read',
            'reports:export',
            'users:manage',
            'billing:manage',
            'staff:manage',
            'audit:read',
            'system:health',
            'settings:manage',
          ],
        },
        {
          code: 'SUPPORT_OFFICER',
          name: 'Support Officer',
          description:
            'Operational support: devices, incidents, trials, payment verification, and case-authorized location lookup.',
          perms: [
            'dashboard:read',
            'devices:read',
            'devices:enroll',
            'incidents:read',
            'incidents:manage',
            'locations:read_authorized',
            'security_events:read',
            'sync:read',
            'reports:export',
            'users:manage',
            'system:health',
          ],
        },
        {
          code: 'AUDITOR',
          name: 'Auditor',
          description:
            'Read-only compliance oversight across devices, incidents, security events, synchronization logs, audit logs, and compliance reports.',
          perms: [
            'dashboard:read',
            'devices:read',
            'incidents:read',
            'locations:read_authorized',
            'security_events:read',
            'sync:read',
            'reports:export',
            'audit:read',
            'system:health',
          ],
        },
      ];

      const allPermCodes = Array.from(new Set(roleDefs.flatMap((r) => r.perms)));
      for (const code of allPermCodes) {
        await this.prisma.permission.upsert({
          where: { code },
          update: {},
          create: { code, description: `Permission ${code}` },
        });
      }

      const permRecords = await this.prisma.permission.findMany();
      const permByCode = new Map(permRecords.map((p) => [p.code, p.id]));

      for (const def of roleDefs) {
        const role = await this.prisma.role.upsert({
          where: { code: def.code },
          update: { name: def.name, description: def.description },
          create: {
            code: def.code,
            name: def.name,
            description: def.description,
          },
        });
        for (const pCode of def.perms) {
          const permissionId = permByCode.get(pCode);
          if (permissionId) {
            await this.prisma.rolePermission.upsert({
              where: { roleId_permissionId: { roleId: role.id, permissionId } },
              update: {},
              create: { roleId: role.id, permissionId },
            });
          }
        }
      }
    } catch (err) {
      this.logger.warn(`Enterprise bootstrap deferred: ${(err as Error).message}`);
    }
  }

  async getOrCreateSystemSettings() {
    return this.prisma.systemSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: { id: 'default' },
    });
  }

  private async getAuthorizedDeviceIdsForStaff(staff: User): Promise<{
    requireCaseAuth: boolean;
    authorizedDeviceIds: Set<string>;
  }> {
    const settings = await this.getOrCreateSystemSettings();
    const now = new Date();
    const auths = await this.prisma.locationAccessAuthorization.findMany({
      where: {
        staffUserId: staff.id,
        revokedAt: null,
        expiresAt: { gt: now },
      },
      select: { deviceId: true },
    });
    return {
      requireCaseAuth: settings.requireCaseAuthForStaff,
      authorizedDeviceIds: new Set(auths.map((a) => a.deviceId)),
    };
  }

  private formatLocationWithAuth(
    loc: {
      id: string;
      deviceId: string;
      incidentId: string | null;
      clientRecordId: string;
      latitude: number;
      longitude: number;
      accuracyMeters: number;
      altitudeMeters: number | null;
      speedMps: number | null;
      provider: string;
      batteryPercent: number | null;
      connectivityStatus: string | null;
      recordedAt: Date;
      uploadedAt: Date;
    },
    allowedPrecise: boolean,
  ) {
    const ageMs = Date.now() - loc.recordedAt.getTime();
    const isRecent = ageMs <= RECENT_LOCATION_THRESHOLD_MS;
    return {
      id: loc.id,
      deviceId: loc.deviceId,
      incidentId: loc.incidentId,
      clientRecordId: loc.clientRecordId,
      preciseAuthorized: allowedPrecise,
      latitude: allowedPrecise ? loc.latitude : null,
      longitude: allowedPrecise ? loc.longitude : null,
      approximateLabel: allowedPrecise
        ? `${loc.latitude.toFixed(5)}, ${loc.longitude.toFixed(5)}`
        : 'Protected — Case Authorization Required',
      accuracyMeters: loc.accuracyMeters,
      altitudeMeters: allowedPrecise ? loc.altitudeMeters : null,
      speedMps: allowedPrecise ? loc.speedMps : null,
      provider: loc.provider,
      batteryPercent: loc.batteryPercent,
      connectivityStatus: loc.connectivityStatus,
      recordedAt: loc.recordedAt,
      uploadedAt: loc.uploadedAt,
      freshness: isRecent ? 'RECENT' : 'HISTORICAL',
      ageMinutes: Math.max(0, Math.round(ageMs / 60_000)),
    };
  }

  // ============================================================================
  // DASHBOARD (100% Real DB Records)
  // ============================================================================

  async getDashboard(staff: User, days = 7) {
    const safeDays = Math.min(90, Math.max(1, Number(days) || 7));
    const now = new Date();
    const since = new Date(now.getTime() - safeDays * 86_400_000);
    const inactiveCutoff = new Date(now.getTime() - 7 * 86_400_000);

    const t0 = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const dbPingMs = Math.max(1, Date.now() - t0);

    const [
      totalDevices,
      devicesAddedPeriod,
      activeIncidentsCount,
      incidentsAddedPeriod,
      recoveredDevicesCount,
      recoveredAddedPeriod,
      totalLocations,
      locationsAddedPeriod,
      devicesWithLatest,
      activeIncidents,
      recentLocations,
      recentEvents,
      recentAudits,
      incidentsForTrend,
      pendingTrials,
      pendingPayments,
      syncFailures24h,
      settings,
      authCtx,
    ] = await Promise.all([
      this.prisma.device.count(),
      this.prisma.device.count({ where: { createdAt: { gte: since } } }),
      this.prisma.recoveryIncident.count({
        where: { status: { in: [IncidentStatus.ACTIVE, IncidentStatus.RECOVERY_PENDING] } },
      }),
      this.prisma.recoveryIncident.count({ where: { activatedAt: { gte: since } } }),
      this.prisma.recoveryIncident.count({
        where: { status: { in: [IncidentStatus.RECOVERED, IncidentStatus.CLOSED] } },
      }),
      this.prisma.recoveryIncident.count({
        where: {
          status: { in: [IncidentStatus.RECOVERED, IncidentStatus.CLOSED] },
          recoveredAt: { gte: since },
        },
      }),
      this.prisma.locationRecord.count(),
      this.prisma.locationRecord.count({ where: { uploadedAt: { gte: since } } }),
      this.prisma.device.findMany({
        select: {
          id: true,
          lastSyncAt: true,
          enrollmentStatus: true,
          statusRecords: {
            orderBy: { recordedAt: 'desc' },
            take: 1,
            select: { protectionState: true, batteryPercent: true },
          },
          incidents: {
            orderBy: { activatedAt: 'desc' },
            take: 1,
            select: { status: true },
          },
        },
      }),
      this.prisma.recoveryIncident.findMany({
        where: { status: { in: [IncidentStatus.ACTIVE, IncidentStatus.RECOVERY_PENDING] } },
        orderBy: { activatedAt: 'desc' },
        take: 10,
        include: {
          device: {
            select: {
              id: true,
              appDeviceId: true,
              nickname: true,
              manufacturer: true,
              model: true,
              statusRecords: {
                orderBy: { recordedAt: 'desc' },
                take: 1,
                select: { batteryPercent: true, protectionState: true },
              },
            },
          },
          locations: {
            orderBy: { recordedAt: 'desc' },
            take: 1,
          },
        },
      }),
      this.prisma.locationRecord.findMany({
        orderBy: { recordedAt: 'desc' },
        take: 12,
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
          incident: { select: { id: true, status: true, clientIncidentId: true } },
        },
      }),
      this.prisma.deviceSecurityEvent.findMany({
        orderBy: { recordedAt: 'desc' },
        take: 8,
        include: { device: { select: { appDeviceId: true, model: true } } },
      }),
      this.prisma.auditLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 8,
      }),
      this.prisma.recoveryIncident.findMany({
        where: { activatedAt: { gte: since } },
        select: { activatedAt: true, status: true },
      }),
      this.prisma.user.count({
        where: { role: UserRole.USER, licenseStatus: LicenseStatus.TRIAL_REQUESTED },
      }),
      this.prisma.payment.count({ where: { status: 'PENDING' } }),
      this.prisma.synchronizationLog.count({
        where: {
          createdAt: { gte: new Date(now.getTime() - 86_400_000) },
          status: 'REJECTED',
        },
      }),
      this.getOrCreateSystemSettings(),
      this.getAuthorizedDeviceIdsForStaff(staff),
    ]);

    // Calculate Device Health Breakdown from actual device records
    let normal = 0;
    let lostMode = 0;
    let recovered = 0;
    let inactive = 0;
    for (const d of devicesWithLatest) {
      const latestStatus = d.statusRecords[0]?.protectionState;
      const latestInc = d.incidents[0]?.status;
      if (latestStatus === 'LOST_MODE' || latestInc === IncidentStatus.ACTIVE || latestInc === IncidentStatus.RECOVERY_PENDING) {
        lostMode++;
      } else if (latestStatus === 'RECOVERED' || latestInc === IncidentStatus.RECOVERED) {
        recovered++;
      } else if (!d.lastSyncAt || d.lastSyncAt < inactiveCutoff || d.enrollmentStatus !== 'ENROLLED') {
        inactive++;
      } else {
        normal++;
      }
    }

    // Build daily incident trend series
    const trendDays = Math.min(safeDays, 14);
    const trendMap = new Map<string, { date: string; incidents: number; recovered: number }>();
    for (let i = trendDays - 1; i >= 0; i--) {
      const dayStr = new Date(now.getTime() - i * 86_400_000).toISOString().slice(0, 10);
      trendMap.set(dayStr, { date: dayStr, incidents: 0, recovered: 0 });
    }
    for (const inc of incidentsForTrend) {
      const k = inc.activatedAt.toISOString().slice(0, 10);
      const bucket = trendMap.get(k);
      if (bucket) {
        bucket.incidents++;
        if (inc.status === IncidentStatus.RECOVERED || inc.status === IncidentStatus.CLOSED) {
          bucket.recovered++;
        }
      }
    }

    const canSeePrecise = (deviceId: string) =>
      staff.staffRole === StaffRole.SUPER_ADMIN ||
      !authCtx.requireCaseAuth ||
      authCtx.authorizedDeviceIds.has(deviceId);

    return {
      periodDays: safeDays,
      kpis: {
        totalDevices,
        devicesAddedPeriod,
        activeIncidents: activeIncidentsCount,
        incidentsAddedPeriod,
        recoveredDevices: recoveredDevicesCount,
        recoveredAddedPeriod,
        locationUpdates: totalLocations,
        locationsAddedPeriod,
        pendingTrials,
        pendingPayments,
      },
      deviceHealth: {
        total: totalDevices,
        normal,
        lostMode,
        recovered,
        inactive,
      },
      incidentTrends: Array.from(trendMap.values()),
      activeIncidents: activeIncidents.map((inc) => {
        const latestLoc = inc.locations[0] ?? null;
        const allowed = canSeePrecise(inc.device.id);
        return {
          id: inc.id,
          clientIncidentId: inc.clientIncidentId,
          status: inc.status,
          triggerSource: inc.triggerSource,
          activatedAt: inc.activatedAt,
          device: {
            id: inc.device.id,
            appDeviceId: inc.device.appDeviceId,
            nickname: inc.device.nickname,
            manufacturer: inc.device.manufacturer,
            model: inc.device.model,
            batteryPercent: inc.device.statusRecords[0]?.batteryPercent ?? latestLoc?.batteryPercent ?? null,
          },
          latestLocation: latestLoc ? this.formatLocationWithAuth(latestLoc, allowed) : null,
        };
      }),
      recentLocations: recentLocations.map((loc) => ({
        ...this.formatLocationWithAuth(loc, canSeePrecise(loc.deviceId)),
        device: loc.device,
        incidentStatus: loc.incident?.status ?? 'NORMAL',
      })),
      recentActivity: [
        ...recentEvents.map((e) => ({
          id: e.id,
          type: 'SECURITY_EVENT',
          title: `${e.category} (${e.outcome})`,
          subtitle: `${e.device.appDeviceId} — ${e.details}`,
          timestamp: e.recordedAt,
        })),
        ...recentAudits.map((a) => ({
          id: a.id,
          type: 'AUDIT_LOG',
          title: `${a.action} (${a.outcome})`,
          subtitle: `${a.actorType} ${a.actorId ?? ''}`.trim(),
          timestamp: a.createdAt,
        })),
      ]
        .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
        .slice(0, 10),
      systemHealth: {
        apiStatus: 'OPERATIONAL',
        databaseStatus: 'CONNECTED',
        dbPingMs,
        uptimeSeconds: Math.round(process.uptime()),
        syncFailures24h,
        requireCaseAuthForStaff: settings.requireCaseAuthForStaff,
      },
      branding: {
        appName: settings.appName,
        tagline: settings.tagline,
        logoUrl: settings.logoUrl,
        defaultTheme: settings.defaultTheme,
        mapTileUrl: settings.mapTileUrl,
        mapLightTileUrl: settings.mapLightTileUrl,
        mapAttribution: settings.mapAttribution,
        defaultCenterLat: settings.defaultCenterLat,
        defaultCenterLng: settings.defaultCenterLng,
      },
    };
  }

  // ============================================================================
  // DEVICE REGISTRY (Search, Sort, Filter, 10-Row Pagination) & DEVICE DETAILS
  // ============================================================================

  async listDevices(params: {
    search?: string;
    status?: string;
    androidVersion?: string;
    sortBy?: string;
    sortDir?: string;
    page?: number;
    pageSize?: number;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(params.pageSize) || 10));

    const where: Prisma.DeviceWhereInput = {};
    if (params.status && params.status !== 'ALL') {
      where.enrollmentStatus = params.status as 'ENROLLED' | 'SUSPENDED' | 'UNENROLLED';
    }
    if (params.androidVersion && params.androidVersion !== 'ALL') {
      where.androidVersion = { contains: params.androidVersion, mode: 'insensitive' };
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.OR = [
        { appDeviceId: { contains: q, mode: 'insensitive' } },
        { nickname: { contains: q, mode: 'insensitive' } },
        { manufacturer: { contains: q, mode: 'insensitive' } },
        { model: { contains: q, mode: 'insensitive' } },
      ];
    }

    const allowedSort = new Set(['enrolledAt', 'lastSyncAt', 'model', 'appDeviceId', 'createdAt']);
    const sortField = allowedSort.has(params.sortBy ?? '') ? params.sortBy! : 'enrolledAt';
    const sortDirection: Prisma.SortOrder = params.sortDir === 'asc' ? 'asc' : 'desc';

    const [total, devices] = await Promise.all([
      this.prisma.device.count({ where }),
      this.prisma.device.findMany({
        where,
        orderBy: { [sortField]: sortDirection },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          statusRecords: { orderBy: { recordedAt: 'desc' }, take: 1 },
          incidents: { orderBy: { activatedAt: 'desc' }, take: 1 },
          accountAssociations: {
            where: { unlinkedAt: null },
            take: 1,
            include: {
              user: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
            },
          },
          _count: { select: { incidents: true, locations: true, securityEvents: true } },
        },
      }),
    ]);

    return {
      items: devices.map((d) => ({
        id: d.id,
        appDeviceId: d.appDeviceId,
        nickname: d.nickname,
        manufacturer: d.manufacturer,
        model: d.model,
        androidVersion: d.androidVersion,
        appVersion: d.appVersion,
        enrollmentStatus: d.enrollmentStatus,
        enrolledAt: d.enrolledAt,
        lastSyncAt: d.lastSyncAt,
        lastProtectionState:
          d.statusRecords[0]?.protectionState ??
          (d.incidents[0]?.status === 'ACTIVE' ? 'LOST_MODE' : 'UNKNOWN'),
        lastBatteryPercent: d.statusRecords[0]?.batteryPercent ?? null,
        lastConnectivity: d.statusRecords[0]?.connectivityStatus ?? null,
        incidentsCount: d._count.incidents,
        locationsCount: d._count.locations,
        securityEventsCount: d._count.securityEvents,
        owner: d.accountAssociations[0]?.user ?? null,
      })),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  }

  async enrollDeviceByAdmin(admin: User, dto: AdminEnrollDeviceDto, clientIp?: string) {
    if (!dto.ownerAuthorized) {
      throw new BadRequestException(
        'Explicit legitimate-owner authorization is mandatory before enrolling any device.',
      );
    }

    const appDeviceId = dto.appDeviceId.trim();
    const existing = await this.prisma.device.findUnique({ where: { appDeviceId } });
    if (existing && existing.enrollmentStatus === 'ENROLLED') {
      throw new ConflictException(`Device ${appDeviceId} is already enrolled.`);
    }

    const keyId = `dk_${generateSecureToken(12)}`;
    const deviceSecret = generateSecureToken(32);
    const devSalt = generateSalt();
    const recoveryCredential = generateRecoveryCredential();
    const recSalt = generateSalt();

    const device = await this.prisma.$transaction(async (tx) => {
      const dev = await tx.device.upsert({
        where: { appDeviceId },
        update: {
          nickname: dto.nickname?.trim() || null,
          manufacturer: dto.manufacturer?.trim() || null,
          model: dto.model?.trim() || null,
          androidVersion: dto.androidVersion?.trim() || null,
          appVersion: dto.appVersion?.trim() || null,
          enrollmentStatus: 'ENROLLED',
          unenrolledAt: null,
        },
        create: {
          appDeviceId,
          nickname: dto.nickname?.trim() || null,
          manufacturer: dto.manufacturer?.trim() || null,
          model: dto.model?.trim() || null,
          androidVersion: dto.androidVersion?.trim() || null,
          appVersion: dto.appVersion?.trim() || null,
          enrollmentStatus: 'ENROLLED',
        },
      });

      await tx.deviceCredential.updateMany({
        where: { deviceId: dev.id, active: true },
        data: { active: false, revokedAt: new Date() },
      });
      await tx.deviceCredential.create({
        data: {
          deviceId: dev.id,
          keyId,
          salt: devSalt,
          secretHash: hashSecret(deviceSecret, devSalt),
          active: true,
        },
      });

      await tx.recoveryPortalCredential.updateMany({
        where: { deviceId: dev.id, active: true },
        data: { active: false, revokedAt: new Date() },
      });
      await tx.recoveryPortalCredential.create({
        data: {
          deviceId: dev.id,
          salt: recSalt,
          credentialHash: hashSecret(recoveryCredential, recSalt),
          label: 'Primary Recovery Credential',
          active: true,
        },
      });

      await tx.consentRecord.create({
        data: {
          deviceId: dev.id,
          consentType: 'LEGITIMATE_OWNER_ENROLLMENT',
          policyVer: '2026.1-KDPA',
          granted: true,
        },
      });

      if (dto.ownerUserId) {
        await tx.deviceAccountAssociation.upsert({
          where: { deviceId_userId: { deviceId: dev.id, userId: dto.ownerUserId } },
          update: { unlinkedAt: null },
          create: { deviceId: dev.id, userId: dto.ownerUserId, role: 'OWNER' },
        });
      }

      await tx.auditLog.create({
        data: {
          deviceId: dev.id,
          actorType: ActorType.ADMIN,
          actorId: admin.id,
          action: 'ADMIN_DEVICE_ENROLLED',
          outcome: 'SUCCESS',
          clientIp,
          details: { appDeviceId, ownerAuthorized: true },
        },
      });

      return dev;
    });

    return {
      device,
      deviceCredential: { keyId, secret: deviceSecret },
      recoveryPortalCredential: recoveryCredential,
      warning:
        'Store the Recovery Portal Credential securely now. It is hashed in the database and cannot be displayed again.',
    };
  }

  async getDeviceDetails(staff: User, deviceId: string, clientIp?: string) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceId },
      include: {
        statusRecords: { orderBy: { recordedAt: 'desc' }, take: 15 },
        incidents: { orderBy: { activatedAt: 'desc' }, take: 25 },
        syncLogs: { orderBy: { createdAt: 'desc' }, take: 30 },
        securityEvents: { orderBy: { recordedAt: 'desc' }, take: 50 },
        locations: { orderBy: { recordedAt: 'desc' }, take: 100 },
        consentRecords: { orderBy: { grantedAt: 'desc' }, take: 10 },
        accountAssociations: {
          where: { unlinkedAt: null },
          include: {
            user: {
              select: {
                id: true,
                fullName: true,
                email: true,
                phoneNumber: true,
                licenseStatus: true,
              },
            },
          },
        },
        locationAuthorizations: {
          where: { revokedAt: null, expiresAt: { gt: new Date() } },
          include: {
            staffUser: { select: { id: true, fullName: true, email: true, staffRole: true } },
          },
        },
      },
    });

    if (!device) throw new NotFoundException('Device not found.');

    const authCtx = await this.getAuthorizedDeviceIdsForStaff(staff);
    const preciseAuthorized =
      staff.staffRole === StaffRole.SUPER_ADMIN ||
      device.incidents.length > 0 ||
      !authCtx.requireCaseAuth ||
      authCtx.authorizedDeviceIds.has(device.id);

    if (preciseAuthorized && device.locations.length > 0) {
      await this.prisma.auditLog.create({
        data: {
          deviceId: device.id,
          actorType: ActorType.ADMIN,
          actorId: staff.id,
          action: 'STAFF_VIEW_PRECISE_LOCATIONS',
          outcome: 'AUTHORIZED',
          clientIp,
          details: { recordCount: device.locations.length },
        },
      });
    }

    return {
      device: {
        id: device.id,
        appDeviceId: device.appDeviceId,
        nickname: device.nickname,
        manufacturer: device.manufacturer,
        model: device.model,
        androidVersion: device.androidVersion,
        appVersion: device.appVersion,
        enrollmentStatus: device.enrollmentStatus,
        enrolledAt: device.enrolledAt,
        lastSyncAt: device.lastSyncAt,
        retentionDays: device.retentionDays,
        capabilityReport: device.capabilityReport,
      },
      owner: device.accountAssociations[0]?.user ?? null,
      latestStatus: device.statusRecords[0] ?? null,
      statusHistory: device.statusRecords,
      incidents: device.incidents.map((inc) => ({
        ...inc,
        durationMinutes: inc.recoveredAt
          ? Math.max(0, Math.round((inc.recoveredAt.getTime() - inc.activatedAt.getTime()) / 60_000))
          : Math.max(0, Math.round((Date.now() - inc.activatedAt.getTime()) / 60_000)),
      })),
      preciseLocationAuthorized: preciseAuthorized,
      locations: device.locations.map((loc) =>
        this.formatLocationWithAuth(loc, preciseAuthorized),
      ),
      syncLogs: device.syncLogs,
      securityEvents: device.securityEvents,
      consentRecords: device.consentRecords,
      activeAuthorizations: device.locationAuthorizations,
    };
  }

  // ============================================================================
  // INCIDENT MANAGEMENT (Administrative Only — Never Remotely Controls Device)
  // ============================================================================

  async listIncidents(status?: string, search?: string) {
    const where: Prisma.RecoveryIncidentWhereInput = {};
    if (status && status !== 'ALL') {
      where.status = status as IncidentStatus;
    }
    if (search && search.trim()) {
      const q = search.trim();
      where.OR = [
        { clientIncidentId: { contains: q, mode: 'insensitive' } },
        { device: { appDeviceId: { contains: q, mode: 'insensitive' } } },
        { device: { model: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const incidents = await this.prisma.recoveryIncident.findMany({
      where,
      orderBy: { activatedAt: 'desc' },
      take: 200,
      include: {
        device: {
          include: {
            accountAssociations: {
              where: { unlinkedAt: null },
              take: 1,
              include: {
                user: { select: { id: true, fullName: true, phoneNumber: true, email: true } },
              },
            },
          },
        },
        _count: { select: { locations: true } },
      },
    });

    return {
      incidents: incidents.map((inc) => ({
        id: inc.id,
        clientIncidentId: inc.clientIncidentId,
        status: inc.status,
        triggerSource: inc.triggerSource,
        activatedAt: inc.activatedAt,
        recoveredAt: inc.recoveredAt,
        recoveryMethod: inc.recoveryMethod,
        notes: inc.notes,
        durationMinutes: inc.recoveredAt
          ? Math.max(0, Math.round((inc.recoveredAt.getTime() - inc.activatedAt.getTime()) / 60_000))
          : Math.max(0, Math.round((Date.now() - inc.activatedAt.getTime()) / 60_000)),
        locationsCount: inc._count.locations,
        device: {
          id: inc.device.id,
          appDeviceId: inc.device.appDeviceId,
          nickname: inc.device.nickname,
          manufacturer: inc.device.manufacturer,
          model: inc.device.model,
        },
        owner: inc.device.accountAssociations[0]?.user ?? null,
      })),
    };
  }

  async updateIncidentCase(
    staff: User,
    incidentId: string,
    dto: UpdateIncidentCaseDto,
    clientIp?: string,
  ) {
    const inc = await this.prisma.recoveryIncident.findUnique({ where: { id: incidentId } });
    if (!inc) throw new NotFoundException('Incident not found.');

    const updated = await this.prisma.recoveryIncident.update({
      where: { id: incidentId },
      data: {
        status: dto.status ? (dto.status as IncidentStatus) : undefined,
        notes: dto.notes !== undefined ? dto.notes : undefined,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        deviceId: inc.deviceId,
        actorType: ActorType.ADMIN,
        actorId: staff.id,
        action: 'ADMIN_INCIDENT_CASE_UPDATE',
        outcome: updated.status,
        clientIp,
        details: {
          incidentId,
          previousStatus: inc.status,
          newStatus: updated.status,
          remoteDeviceControlSent: false,
        },
      },
    });

    return {
      incident: updated,
      deviceRemotelyControlled: false,
      notice:
        'Administrative case record updated. No remote activation or deactivation signal is ever sent to the Android device; SMS remains the exclusive remote channel.',
    };
  }

  // ============================================================================
  // LOCATIONS & CASE-BASED LOCATION AUTHORIZATION
  // ============================================================================

  async listLocations(
    staff: User,
    params: { deviceId?: string; incidentId?: string; from?: string; to?: string; search?: string },
    clientIp?: string,
  ) {
    const where: Prisma.LocationRecordWhereInput = {
      // Only expose locations belonging to triggered phones (devices with a recovery incident)
      OR: [
        { incidentId: { not: null } },
        { device: { incidents: { some: {} } } },
      ],
    };
    if (params.deviceId && params.deviceId !== 'ALL') where.deviceId = params.deviceId;
    if (params.incidentId && params.incidentId !== 'ALL') where.incidentId = params.incidentId;
    if (params.from || params.to) {
      where.recordedAt = {
        ...(params.from ? { gte: new Date(params.from) } : {}),
        ...(params.to ? { lte: new Date(params.to) } : {}),
      };
    }
    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.AND = [
        {
          OR: [
            { device: { appDeviceId: { contains: q, mode: 'insensitive' } } },
            { device: { model: { contains: q, mode: 'insensitive' } } },
            { provider: { contains: q, mode: 'insensitive' } },
          ],
        },
      ];
    }

    const [locations, authCtx] = await Promise.all([
      this.prisma.locationRecord.findMany({
        where,
        orderBy: { recordedAt: 'desc' },
        take: 300,
        include: {
          device: {
            select: { id: true, appDeviceId: true, nickname: true, manufacturer: true, model: true },
          },
          incident: {
            select: { id: true, clientIncidentId: true, status: true },
          },
        },
      }),
      this.getAuthorizedDeviceIdsForStaff(staff),
    ]);

    let disclosedCount = 0;
    const mapped = locations.map((loc) => {
      // Super Admins and active triggered alarm incidents are always plottable on the Recovery Map
      const isTriggeredAlarm = Boolean(loc.incident);
      const allowed =
        staff.staffRole === StaffRole.SUPER_ADMIN ||
        isTriggeredAlarm ||
        !authCtx.requireCaseAuth ||
        authCtx.authorizedDeviceIds.has(loc.deviceId);
      if (allowed) disclosedCount++;
      return {
        ...this.formatLocationWithAuth(loc, allowed),
        device: loc.device,
        incident: loc.incident,
      };
    });

    if (disclosedCount > 0) {
      await this.prisma.auditLog.create({
        data: {
          actorType: ActorType.ADMIN,
          actorId: staff.id,
          action: 'STAFF_LOCATION_QUERY',
          outcome: 'AUTHORIZED',
          clientIp,
          details: { disclosedCount, totalReturned: mapped.length },
        },
      });
    }

    return {
      requireCaseAuthForStaff: authCtx.requireCaseAuth,
      authorizedDeviceIds: Array.from(authCtx.authorizedDeviceIds),
      locations: mapped,
    };
  }

  async listLocationAuthorizations() {
    const items = await this.prisma.locationAccessAuthorization.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        device: { select: { id: true, appDeviceId: true, model: true, manufacturer: true } },
        staffUser: { select: { id: true, fullName: true, email: true, staffRole: true } },
        grantedBy: { select: { id: true, fullName: true, email: true } },
      },
    });
    return { authorizations: items };
  }

  async createLocationAuthorization(
    admin: User,
    dto: CreateLocationAuthDto,
    clientIp?: string,
  ) {
    const targetStaffId = dto.staffUserId || admin.id;
    const [device, staff] = await Promise.all([
      this.prisma.device.findUnique({ where: { id: dto.deviceId } }),
      this.prisma.user.findUnique({ where: { id: targetStaffId } }),
    ]);
    if (!device) throw new NotFoundException('Device not found.');
    if (!staff || staff.role !== UserRole.ADMIN) {
      throw new BadRequestException('Target user must be an active staff administrator.');
    }

    const hours = dto.durationHours ?? 24;
    const expiresAt = new Date(Date.now() + hours * 3_600_000);

    const auth = await this.prisma.locationAccessAuthorization.create({
      data: {
        deviceId: device.id,
        staffUserId: staff.id,
        grantedById: admin.id,
        caseReference: dto.caseReference.trim(),
        justification: dto.justification.trim(),
        expiresAt,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        deviceId: device.id,
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'LOCATION_ACCESS_AUTHORIZED',
        outcome: 'GRANTED',
        clientIp,
        details: {
          authorizationId: auth.id,
          staffUserId: staff.id,
          caseReference: auth.caseReference,
          expiresAt,
        },
      },
    });

    return { authorization: auth };
  }

  async revokeLocationAuthorization(admin: User, authId: string, clientIp?: string) {
    const existing = await this.prisma.locationAccessAuthorization.findUnique({
      where: { id: authId },
    });
    if (!existing) throw new NotFoundException('Authorization not found.');

    const updated = await this.prisma.locationAccessAuthorization.update({
      where: { id: authId },
      data: { revokedAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        deviceId: existing.deviceId,
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'LOCATION_ACCESS_REVOKED',
        outcome: 'REVOKED',
        clientIp,
        details: { authorizationId: authId },
      },
    });

    return { authorization: updated };
  }

  // ============================================================================
  // SECURITY EVENTS & SYNCHRONIZATION MONITORING
  // ============================================================================

  async listSecurityEvents(params: { category?: string; search?: string; deviceId?: string }) {
    const where: Prisma.DeviceSecurityEventWhereInput = {};
    if (params.category && params.category !== 'ALL') where.category = params.category;
    if (params.deviceId && params.deviceId !== 'ALL') where.deviceId = params.deviceId;
    if (params.search && params.search.trim()) {
      const q = params.search.trim();
      where.OR = [
        { category: { contains: q, mode: 'insensitive' } },
        { outcome: { contains: q, mode: 'insensitive' } },
        { details: { contains: q, mode: 'insensitive' } },
        { device: { appDeviceId: { contains: q, mode: 'insensitive' } } },
      ];
    }

    const events = await this.prisma.deviceSecurityEvent.findMany({
      where,
      orderBy: { recordedAt: 'desc' },
      take: 250,
      include: {
        device: { select: { id: true, appDeviceId: true, model: true, manufacturer: true } },
      },
    });
    return { events };
  }

  async getSyncMonitoring() {
    const [logs, totals, devices] = await Promise.all([
      this.prisma.synchronizationLog.findMany({
        orderBy: { createdAt: 'desc' },
        take: 150,
        include: {
          device: { select: { id: true, appDeviceId: true, model: true, lastSyncAt: true } },
        },
      }),
      this.prisma.synchronizationLog.aggregate({
        _count: { id: true },
        _sum: { acceptedCount: true, duplicateCount: true, rejectedCount: true },
        _avg: { latencyMs: true },
      }),
      this.prisma.device.findMany({
        orderBy: { lastSyncAt: 'desc' },
        take: 50,
        select: { id: true, appDeviceId: true, model: true, lastSyncAt: true, enrollmentStatus: true },
      }),
    ]);

    const acceptedBatches = logs.filter((l) => l.status === 'ACCEPTED').length;
    const failedBatches = logs.filter((l) => l.status === 'REJECTED').length;

    return {
      summary: {
        totalBatches: totals._count.id,
        acceptedBatches,
        failedBatches,
        acceptedRecords: totals._sum.acceptedCount ?? 0,
        duplicateRecords: totals._sum.duplicateCount ?? 0,
        rejectedRecords: totals._sum.rejectedCount ?? 0,
        averageLatencyMs: Math.round(totals._avg.latencyMs ?? 0),
        offlineNotice:
          'Offline devices may hold unuploaded records locally. The backend only reports synchronized records actually received over HTTPS.',
      },
      logs,
      deviceCommunication: devices,
    };
  }

  // ============================================================================
  // STAFF RBAC, ROLES & AUDIT LOGS
  // ============================================================================

  async listStaff() {
    const staff = await this.prisma.user.findMany({
      where: { role: UserRole.ADMIN },
      orderBy: { createdAt: 'asc' },
      include: {
        _count: {
          select: {
            sessions: { where: { revokedAt: null, expiresAt: { gt: new Date() } } },
          },
        },
      },
    });
    return {
      staff: staff.map((u) => ({
        ...serializeUser(u),
        activeSessionsCount: u._count.sessions,
      })),
    };
  }

  async createStaff(admin: User, dto: CreateStaffDto, clientIp?: string) {
    const email = dto.email.trim().toLowerCase();
    const phone = dto.phoneNumber ? normalizePhone(dto.phoneNumber) : null;
    const exists = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, ...(phone ? [{ phoneNumber: phone }] : [])],
      },
    });
    if (exists) throw new ConflictException('A staff or user account already uses this email/phone.');

    const salt = generateSalt();
    const created = await this.prisma.user.create({
      data: {
        fullName: dto.fullName.trim(),
        email,
        phoneNumber: phone,
        countryCode: 'KE',
        role: UserRole.ADMIN,
        staffRole: dto.staffRole as StaffRole,
        passwordHash: hashSecret(dto.password, salt),
        salt,
        licenseStatus: LicenseStatus.PAID_LIFETIME,
        paidAt: new Date(),
        emailVerified: true,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'STAFF_CREATED',
        outcome: dto.staffRole,
        clientIp,
        details: { createdStaffId: created.id, email: created.email, staffRole: dto.staffRole },
      },
    });

    return { staff: serializeUser(created) };
  }

  async updateStaffRole(
    admin: User,
    staffId: string,
    dto: UpdateStaffRoleDto,
    clientIp?: string,
  ) {
    if (staffId === admin.id && dto.disabled) {
      throw new ForbiddenException('You cannot disable your own Super Administrator account.');
    }
    const updated = await this.prisma.user.update({
      where: { id: staffId },
      data: {
        staffRole: dto.staffRole as StaffRole,
        ...(dto.disabled !== undefined ? { disabled: dto.disabled } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'STAFF_ROLE_UPDATED',
        outcome: dto.staffRole,
        clientIp,
        details: { staffId, staffRole: dto.staffRole, disabled: updated.disabled },
      },
    });

    return { staff: serializeUser(updated) };
  }

  async listRoles() {
    const roles = await this.prisma.role.findMany({
      include: { permissions: { include: { permission: true } } },
    });
    return {
      roles: roles.map((r) => ({
        id: r.id,
        code: r.code,
        name: r.name,
        description: r.description,
        permissions: r.permissions.map((p) => p.permission.code),
      })),
    };
  }

  async listAuditLogs(action?: string) {
    const logs = await this.prisma.auditLog.findMany({
      where: action && action !== 'ALL' ? { action: { contains: action, mode: 'insensitive' } } : {},
      orderBy: { createdAt: 'desc' },
      take: 250,
    });
    return { auditLogs: logs };
  }

  // ============================================================================
  // AUTHORIZED REPORTS & EXPORTS
  // ============================================================================

  async generateReportData(staff: User, reportType: string, clientIp?: string) {
    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: staff.id,
        action: `REPORT_EXPORT_${reportType.toUpperCase()}`,
        outcome: 'AUTHORIZED',
        clientIp,
        details: { reportType, staffRole: staff.staffRole ?? 'SUPER_ADMIN' },
      },
    });

    switch (reportType) {
      case 'incidents': {
        const { incidents } = await this.listIncidents();
        return {
          title: 'Mulika Mwizi — Recovery Incidents Report',
          generatedAt: new Date().toISOString(),
          columns: [
            'Incident ID',
            'Device ID',
            'Model',
            'Owner',
            'Status',
            'Trigger',
            'Activated At',
            'Recovered At',
            'Duration (min)',
          ],
          rows: incidents.map((i) => [
            i.clientIncidentId,
            i.device.appDeviceId,
            `${i.device.manufacturer ?? ''} ${i.device.model ?? ''}`.trim(),
            i.owner?.fullName ?? 'Account-Free Device',
            i.status,
            i.triggerSource,
            i.activatedAt.toISOString(),
            i.recoveredAt ? i.recoveredAt.toISOString() : 'Active',
            i.durationMinutes,
          ]),
        };
      }

      case 'device_inventory': {
        const devices = await this.prisma.device.findMany({
          orderBy: { enrolledAt: 'desc' },
          include: {
            statusRecords: { orderBy: { recordedAt: 'desc' }, take: 1 },
            _count: { select: { incidents: true, locations: true } },
          },
        });
        return {
          title: 'Mulika Mwizi — Enrolled Device Inventory',
          generatedAt: new Date().toISOString(),
          columns: [
            'App Device ID',
            'Nickname',
            'Manufacturer',
            'Model',
            'Android Version',
            'App Version',
            'Status',
            'Last Sync',
            'Incidents',
            'Locations',
          ],
          rows: devices.map((d) => [
            d.appDeviceId,
            d.nickname ?? '',
            d.manufacturer ?? '',
            d.model ?? '',
            d.androidVersion ?? '',
            d.appVersion ?? '',
            d.enrollmentStatus,
            d.lastSyncAt ? d.lastSyncAt.toISOString() : 'Never',
            d._count.incidents,
            d._count.locations,
          ]),
        };
      }

      case 'location_history': {
        const res = await this.listLocations(staff, {}, clientIp);
        return {
          title: 'Mulika Mwizi — Authorized Location History Report',
          generatedAt: new Date().toISOString(),
          columns: [
            'Recorded At',
            'Device ID',
            'Model',
            'Coordinates',
            'Accuracy (m)',
            'Battery (%)',
            'Freshness',
            'Incident Status',
          ],
          rows: res.locations.map((l) => [
            l.recordedAt.toISOString(),
            l.device.appDeviceId,
            l.device.model ?? '',
            l.approximateLabel,
            Math.round(l.accuracyMeters),
            l.batteryPercent ?? 'N/A',
            l.freshness,
            l.incident?.status ?? 'NORMAL',
          ]),
        };
      }

      case 'sync_report': {
        const sync = await this.getSyncMonitoring();
        return {
          title: 'Mulika Mwizi — Synchronization Telemetry Report',
          generatedAt: new Date().toISOString(),
          columns: [
            'Timestamp',
            'Device ID',
            'Batch ID',
            'Type',
            'Accepted',
            'Duplicates',
            'Rejected',
            'Latency (ms)',
            'Status',
          ],
          rows: sync.logs.map((l) => [
            l.createdAt.toISOString(),
            l.device.appDeviceId,
            l.batchId,
            l.recordType,
            l.acceptedCount,
            l.duplicateCount,
            l.rejectedCount,
            l.latencyMs ?? 0,
            l.status,
          ]),
        };
      }

      case 'compatibility': {
        const devices = await this.prisma.device.findMany({
          orderBy: { manufacturer: 'asc' },
          select: {
            appDeviceId: true,
            manufacturer: true,
            model: true,
            androidVersion: true,
            appVersion: true,
            capabilityReport: true,
          },
        });
        return {
          title: 'Mulika Mwizi — Android Device Compatibility Report',
          generatedAt: new Date().toISOString(),
          columns: ['Device ID', 'Manufacturer', 'Model', 'Android', 'App Version', 'Capability Snapshot'],
          rows: devices.map((d) => [
            d.appDeviceId,
            d.manufacturer ?? 'Unknown',
            d.model ?? 'Unknown',
            d.androidVersion ?? 'Unknown',
            d.appVersion ?? 'Unknown',
            d.capabilityReport ? JSON.stringify(d.capabilityReport) : 'Not reported yet',
          ]),
        };
      }

      case 'recovery_stats': {
        const dash = await this.getDashboard(staff, 30);
        return {
          title: 'Mulika Mwizi — 30-Day Recovery Statistics',
          generatedAt: new Date().toISOString(),
          columns: ['Metric', 'Value'],
          rows: [
            ['Total Enrolled Devices', dash.kpis.totalDevices],
            ['Active Recovery Incidents', dash.kpis.activeIncidents],
            ['Recovered / Closed Incidents', dash.kpis.recoveredDevices],
            ['Total Synchronized Location Updates', dash.kpis.locationUpdates],
            ['Devices in Normal State', dash.deviceHealth.normal],
            ['Devices in Lost Mode', dash.deviceHealth.lostMode],
            ['Inactive Devices (>7d)', dash.deviceHealth.inactive],
            ['Pending Trial Requests', dash.kpis.pendingTrials],
            ['Pending Payment Verifications', dash.kpis.pendingPayments],
          ],
        };
      }

      case 'security_audit': {
        const audits = await this.prisma.auditLog.findMany({
          orderBy: { createdAt: 'desc' },
          take: 500,
        });
        return {
          title: 'Mulika Mwizi — Security & Compliance Audit Register',
          generatedAt: new Date().toISOString(),
          columns: ['Timestamp', 'Actor Type', 'Actor ID', 'Action', 'Outcome', 'Client IP'],
          rows: audits.map((a) => [
            a.createdAt.toISOString(),
            a.actorType,
            a.actorId ?? '',
            a.action,
            a.outcome,
            a.clientIp ?? '',
          ]),
        };
      }

      default:
        throw new BadRequestException(`Unsupported report type: ${reportType}`);
    }
  }

  // ============================================================================
  // SYSTEM HEALTH & SYSTEM SETTINGS
  // ============================================================================

  async getSystemHealth() {
    const t0 = Date.now();
    await this.prisma.$queryRaw`SELECT 1`;
    const dbLatencyMs = Math.max(1, Date.now() - t0);

    const dbSizeRows = await this.prisma.$queryRaw<Array<{ bytes: bigint }>>`
      SELECT pg_database_size(current_database()) AS bytes
    `;
    const dbSizeBytes = Number(dbSizeRows[0]?.bytes ?? 0n);

    const [
      devices,
      incidents,
      locations,
      securityEvents,
      syncLogs,
      syncFailures,
      auditLogs,
      users,
      avgLatency,
      settings,
    ] = await Promise.all([
      this.prisma.device.count(),
      this.prisma.recoveryIncident.count(),
      this.prisma.locationRecord.count(),
      this.prisma.deviceSecurityEvent.count(),
      this.prisma.synchronizationLog.count(),
      this.prisma.synchronizationLog.count({ where: { status: 'REJECTED' } }),
      this.prisma.auditLog.count(),
      this.prisma.user.count(),
      this.prisma.synchronizationLog.aggregate({ _avg: { latencyMs: true } }),
      this.getOrCreateSystemSettings(),
    ]);

    const mem = process.memoryUsage();
    return {
      status: 'HEALTHY',
      timestamp: new Date().toISOString(),
      api: {
        uptimeSeconds: Math.round(process.uptime()),
        nodeVersion: process.version,
        rssMb: Math.round(mem.rss / 1024 / 1024),
        heapUsedMb: Math.round(mem.heapUsed / 1024 / 1024),
        heapTotalMb: Math.round(mem.heapTotal / 1024 / 1024),
      },
      database: {
        connected: true,
        pingLatencyMs: dbLatencyMs,
        storageBytes: dbSizeBytes,
        storageMb: Number((dbSizeBytes / (1024 * 1024)).toFixed(2)),
        counts: {
          devices,
          users,
          incidents,
          locations,
          securityEvents,
          syncLogs,
          auditLogs,
        },
      },
      synchronization: {
        totalBatches: syncLogs,
        failedBatches: syncFailures,
        averageBatchLatencyMs: Math.round(avgLatency._avg.latencyMs ?? 0),
      },
      backup: {
        status: settings.backupStatus,
        lastBackupAt: settings.lastBackupAt,
      },
    };
  }

  async updateSystemSettings(
    admin: User,
    dto: UpdateSystemSettingsDto,
    clientIp?: string,
  ) {
    await this.getOrCreateSystemSettings();
    const updated = await this.prisma.systemSettings.update({
      where: { id: 'default' },
      data: {
        appName: dto.appName ?? undefined,
        tagline: dto.tagline ?? undefined,
        logoUrl: dto.logoUrl ?? undefined,
        defaultTheme: dto.defaultTheme ?? undefined,
        locationRetentionDays: dto.locationRetentionDays ?? undefined,
        eventRetentionDays: dto.eventRetentionDays ?? undefined,
        auditRetentionDays: dto.auditRetentionDays ?? undefined,
        mapTileUrl: dto.mapTileUrl ?? undefined,
        mapLightTileUrl: dto.mapLightTileUrl ?? undefined,
        mapAttribution: dto.mapAttribution ?? undefined,
        defaultCenterLat: dto.defaultCenterLat ?? undefined,
        defaultCenterLng: dto.defaultCenterLng ?? undefined,
        requireCaseAuthForStaff: dto.requireCaseAuthForStaff ?? undefined,
        rateLimitPerMinute: dto.rateLimitPerMinute ?? undefined,
        backupStatus: dto.backupStatus ?? undefined,
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'SYSTEM_SETTINGS_UPDATED',
        outcome: 'SUCCESS',
        clientIp,
        details: {
          appName: updated.appName,
          locationRetentionDays: updated.locationRetentionDays,
          requireCaseAuthForStaff: updated.requireCaseAuthForStaff,
        },
      },
    });

    return updated;
  }

  async runRetentionPurge(admin: User, clientIp?: string) {
    const settings = await this.getOrCreateSystemSettings();
    const locCutoff = new Date(Date.now() - settings.locationRetentionDays * 86_400_000);
    const evCutoff = new Date(Date.now() - settings.eventRetentionDays * 86_400_000);

    const [delLocs, delEvents] = await this.prisma.$transaction([
      this.prisma.locationRecord.deleteMany({ where: { uploadedAt: { lt: locCutoff } } }),
      this.prisma.deviceSecurityEvent.deleteMany({ where: { uploadedAt: { lt: evCutoff } } }),
    ]);

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.ADMIN,
        actorId: admin.id,
        action: 'RETENTION_PURGE_EXECUTED',
        outcome: 'SUCCESS',
        clientIp,
        details: {
          deletedLocations: delLocs.count,
          deletedSecurityEvents: delEvents.count,
          locationRetentionDays: settings.locationRetentionDays,
          eventRetentionDays: settings.eventRetentionDays,
        },
      },
    });

    return {
      deletedLocations: delLocs.count,
      deletedSecurityEvents: delEvents.count,
      message: `Purged ${delLocs.count} expired location record(s) and ${delEvents.count} expired security event(s).`,
    };
  }
}

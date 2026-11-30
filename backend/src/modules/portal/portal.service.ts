import {
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  generateSecureToken,
  sha256Hex,
  verifySecret,
} from '../../common/crypto.util';
import { LocationQueryDto, PortalLoginDto } from './portal.dto';

const MAX_FAILED_ATTEMPTS = 5;
const LOCKOUT_MINUTES = 15;
const SESSION_TTL_HOURS = 4;
const RECENT_THRESHOLD_MS = 15 * 60 * 1000; // 15 minutes

/**
 * Strictly read-only recovery portal service.
 * Never triggers SMS, alarms, device locking, or any remote control actions.
 */
@Injectable()
export class PortalService {
  constructor(private readonly prisma: PrismaService) {}

  async authenticate(dto: PortalLoginDto, clientIp?: string, userAgent?: string) {
    const device = await this.prisma.device.findUnique({
      where: { appDeviceId: dto.appDeviceId },
      include: {
        portalCredentials: {
          where: { active: true, revokedAt: null },
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    });

    if (
      !device ||
      device.enrollmentStatus !== 'ENROLLED' ||
      device.portalCredentials.length === 0
    ) {
      throw new UnauthorizedException({
        code: 'INVALID_RECOVERY_CREDENTIALS',
        message: 'Invalid device identifier or recovery credential.',
      });
    }

    const cred = device.portalCredentials[0];
    if (cred.lockedUntil && cred.lockedUntil.getTime() > Date.now()) {
      throw new ForbiddenException({
        code: 'CREDENTIAL_TEMPORARILY_LOCKED',
        message:
          'Too many failed access attempts. Please wait before trying again.',
      });
    }

    const valid = verifySecret(
      dto.recoveryCredential.trim(),
      cred.salt,
      cred.credentialHash,
    );

    if (!valid) {
      const nextAttempts = cred.failedAttempts + 1;
      const lockedUntil =
        nextAttempts >= MAX_FAILED_ATTEMPTS
          ? new Date(Date.now() + LOCKOUT_MINUTES * 60_000)
          : null;

      await this.prisma.recoveryPortalCredential.update({
        where: { id: cred.id },
        data: { failedAttempts: nextAttempts, lockedUntil },
      });

      await this.prisma.auditLog.create({
        data: {
          deviceId: device.id,
          actorType: 'PORTAL_SESSION',
          actorId: dto.appDeviceId,
          action: 'PORTAL_LOGIN_FAILED',
          outcome: lockedUntil ? 'LOCKED' : 'DENIED',
          clientIp,
          details: { failedAttempts: nextAttempts },
        },
      });

      throw new UnauthorizedException({
        code: 'INVALID_RECOVERY_CREDENTIALS',
        message: 'Invalid device identifier or recovery credential.',
      });
    }

    const sessionToken = generateSecureToken(36);
    const tokenHash = sha256Hex(sessionToken);
    const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600_000);

    await this.prisma.$transaction(async (tx) => {
      await tx.recoveryPortalCredential.update({
        where: { id: cred.id },
        data: {
          failedAttempts: 0,
          lockedUntil: null,
          lastVerifiedAt: new Date(),
        },
      });

      await tx.recoveryPortalSession.create({
        data: {
          deviceId: device.id,
          tokenHash,
          expiresAt,
          clientIp,
          userAgent: userAgent?.slice(0, 250),
        },
      });

      await tx.auditLog.create({
        data: {
          deviceId: device.id,
          actorType: 'PORTAL_SESSION',
          actorId: dto.appDeviceId,
          action: 'PORTAL_LOGIN_SUCCESS',
          outcome: 'SUCCESS',
          clientIp,
        },
      });
    });

    return {
      sessionToken,
      expiresAt: expiresAt.toISOString(),
      accessMode: 'READ_ONLY',
      device: {
        appDeviceId: device.appDeviceId,
        nickname: device.nickname,
      },
    };
  }

  async logout(sessionId: string, deviceId: string, clientIp?: string) {
    await this.prisma.recoveryPortalSession.update({
      where: { id: sessionId },
      data: { revokedAt: new Date() },
    });

    await this.prisma.auditLog.create({
      data: {
        deviceId,
        actorType: 'PORTAL_SESSION',
        actorId: sessionId,
        action: 'PORTAL_LOGOUT',
        outcome: 'SUCCESS',
        clientIp,
      },
    });

    return { loggedOut: true };
  }

  async getDeviceOverview(deviceDbId: string) {
    const device = await this.prisma.device.findUnique({
      where: { id: deviceDbId },
    });
    if (!device) {
      throw new NotFoundException({
        code: 'DEVICE_NOT_FOUND',
        message: 'Device record not found.',
      });
    }

    const [lastLocation, lastStatus, activeIncident, recentIncidents] =
      await Promise.all([
        this.prisma.locationRecord.findFirst({
          where: { deviceId: deviceDbId },
          orderBy: { recordedAt: 'desc' },
        }),
        this.prisma.deviceStatusRecord.findFirst({
          where: { deviceId: deviceDbId },
          orderBy: { recordedAt: 'desc' },
        }),
        this.prisma.recoveryIncident.findFirst({
          where: { deviceId: deviceDbId, status: { in: ['ACTIVE', 'RECOVERY_PENDING'] } },
          orderBy: { activatedAt: 'desc' },
        }),
        this.prisma.recoveryIncident.findMany({
          where: { deviceId: deviceDbId },
          orderBy: { activatedAt: 'desc' },
          take: 10,
        }),
      ]);

    const nowMs = Date.now();
    const lastLocationAgeMs = lastLocation
      ? nowMs - lastLocation.recordedAt.getTime()
      : null;

    return {
      accessMode: 'READ_ONLY',
      remoteControlSupported: false,
      device: {
        appDeviceId: device.appDeviceId,
        nickname: device.nickname,
        manufacturer: device.manufacturer,
        model: device.model,
        androidVersion: device.androidVersion,
        appVersion: device.appVersion,
        enrolledAt: device.enrolledAt.toISOString(),
        lastSyncAt: device.lastSyncAt?.toISOString() ?? null,
      },
      latestStatus: lastStatus
        ? {
            protectionState: lastStatus.protectionState,
            batteryPercent: lastStatus.batteryPercent,
            isCharging: lastStatus.isCharging,
            connectivityStatus: lastStatus.connectivityStatus,
            recordedAt: lastStatus.recordedAt.toISOString(),
            freshness:
              nowMs - lastStatus.recordedAt.getTime() <= RECENT_THRESHOLD_MS
                ? 'RECENT'
                : 'HISTORICAL',
          }
        : null,
      lastKnownLocation: lastLocation
        ? {
            id: lastLocation.id,
            latitude: lastLocation.latitude,
            longitude: lastLocation.longitude,
            accuracyMeters: lastLocation.accuracyMeters,
            provider: lastLocation.provider,
            batteryPercent: lastLocation.batteryPercent,
            connectivityStatus: lastLocation.connectivityStatus,
            recordedAt: lastLocation.recordedAt.toISOString(),
            uploadedAt: lastLocation.uploadedAt.toISOString(),
            freshness:
              lastLocationAgeMs !== null && lastLocationAgeMs <= RECENT_THRESHOLD_MS
                ? 'RECENT'
                : 'HISTORICAL',
          }
        : null,
      activeIncident: activeIncident
        ? {
            id: activeIncident.id,
            clientIncidentId: activeIncident.clientIncidentId,
            status: activeIncident.status,
            activatedAt: activeIncident.activatedAt.toISOString(),
            recoveredAt: activeIncident.recoveredAt?.toISOString() ?? null,
          }
        : null,
      incidentCount: recentIncidents.length,
    };
  }

  async getLocations(deviceDbId: string, query: LocationQueryDto) {
    const where: Record<string, unknown> = { deviceId: deviceDbId };

    if (query.from || query.to) {
      where.recordedAt = {
        ...(query.from ? { gte: new Date(query.from) } : {}),
        ...(query.to ? { lte: new Date(query.to) } : {}),
      };
    }

    if (query.incidentId) {
      // Allow matching either UUID or clientIncidentId, scoped strictly to deviceDbId
      const incident = await this.prisma.recoveryIncident.findFirst({
        where: {
          deviceId: deviceDbId,
          OR: [{ id: query.incidentId }, { clientIncidentId: query.incidentId }],
        },
      });
      if (!incident) {
        return { total: 0, limit: query.limit ?? 200, offset: query.offset ?? 0, records: [] };
      }
      where.incidentId = incident.id;
    }

    const limit = query.limit ?? 200;
    const offset = query.offset ?? 0;

    const [total, records] = await Promise.all([
      this.prisma.locationRecord.count({ where }),
      this.prisma.locationRecord.findMany({
        where,
        orderBy: { recordedAt: 'desc' },
        take: limit,
        skip: offset,
      }),
    ]);

    const nowMs = Date.now();
    return {
      total,
      limit,
      offset,
      records: records.map((r) => ({
        id: r.id,
        clientRecordId: r.clientRecordId,
        incidentId: r.incidentId,
        latitude: r.latitude,
        longitude: r.longitude,
        accuracyMeters: r.accuracyMeters,
        altitudeMeters: r.altitudeMeters,
        speedMps: r.speedMps,
        provider: r.provider,
        batteryPercent: r.batteryPercent,
        connectivityStatus: r.connectivityStatus,
        recordedAt: r.recordedAt.toISOString(),
        uploadedAt: r.uploadedAt.toISOString(),
        freshness:
          nowMs - r.recordedAt.getTime() <= RECENT_THRESHOLD_MS
            ? 'RECENT'
            : 'HISTORICAL',
      })),
    };
  }

  async getIncidents(deviceDbId: string) {
    const incidents = await this.prisma.recoveryIncident.findMany({
      where: { deviceId: deviceDbId },
      orderBy: { activatedAt: 'desc' },
      include: {
        _count: { select: { locations: true } },
      },
    });

    return {
      incidents: incidents.map((i) => ({
        id: i.id,
        clientIncidentId: i.clientIncidentId,
        status: i.status,
        triggerSource: i.triggerSource,
        activatedAt: i.activatedAt.toISOString(),
        recoveredAt: i.recoveredAt?.toISOString() ?? null,
        recoveryMethod: i.recoveryMethod,
        locationCount: i._count.locations,
        notes: i.notes,
      })),
    };
  }

  async getPhotos(deviceDbId: string, limit = 24) {
    const photos = await this.prisma.recoveryPhoto.findMany({
      where: { deviceId: deviceDbId },
      orderBy: { recordedAt: 'desc' },
      take: limit,
    });

    return {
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

  async getRecordings(deviceDbId: string, limit = 24) {
    const recordings = await this.prisma.recoveryRecording.findMany({
      where: { deviceId: deviceDbId },
      orderBy: { recordedAt: 'desc' },
      take: limit,
    });

    return {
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

  async getIncidentReport(deviceDbId: string, incidentId: string) {
    const incident = await this.prisma.recoveryIncident.findFirst({
      where: {
        deviceId: deviceDbId,
        OR: [{ id: incidentId }, { clientIncidentId: incidentId }],
      },
      include: {
        device: true,
        locations: { orderBy: { recordedAt: 'asc' } },
      },
    });

    if (!incident) {
      throw new NotFoundException({
        code: 'INCIDENT_NOT_FOUND',
        message: 'Recovery incident not found for this device.',
      });
    }

    return {
      reportVersion: '1.0',
      generatedAt: new Date().toISOString(),
      product: 'DMS — Dead Man Switch',
      vendor: 'KK Dynamic Enterprise Solutions Ltd.',
      device: {
        appDeviceId: incident.device.appDeviceId,
        nickname: incident.device.nickname,
        manufacturer: incident.device.manufacturer,
        model: incident.device.model,
        androidVersion: incident.device.androidVersion,
      },
      incident: {
        id: incident.id,
        clientIncidentId: incident.clientIncidentId,
        status: incident.status,
        triggerSource: incident.triggerSource,
        activatedAt: incident.activatedAt.toISOString(),
        recoveredAt: incident.recoveredAt?.toISOString() ?? null,
        recoveryMethod: incident.recoveryMethod,
        notes: incident.notes,
      },
      locations: incident.locations.map((loc) => ({
        recordedAt: loc.recordedAt.toISOString(),
        uploadedAt: loc.uploadedAt.toISOString(),
        latitude: loc.latitude,
        longitude: loc.longitude,
        accuracyMeters: loc.accuracyMeters,
        provider: loc.provider,
        batteryPercent: loc.batteryPercent,
        connectivityStatus: loc.connectivityStatus,
      })),
    };
  }
}

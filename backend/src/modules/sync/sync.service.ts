import { Injectable } from '@nestjs/common';
import { IncidentStatus, Prisma } from '@prisma/client';
import { encryptSensitiveField } from '../../common/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import {
  SyncIncidentDto,
  SyncLocationsBatchDto,
  SyncPhotosBatchDto,
  SyncRecordingsBatchDto,
  SyncSecurityEventsBatchDto,
  SyncStatusDto,
} from './sync.dto';

/**
 * One-way recovery data ingestion service.
 * - NEVER returns remote device-control commands, activation flags, or alarm instructions.
 * - STRICT PRIVACY & STORAGE GUARDRAIL: Only persists GPS locations, photos, audio recordings,
 *   and status snapshots from devices that have been triggered (an active or recorded RecoveryIncident).
 */
@Injectable()
export class SyncService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolves triggered RecoveryIncidents for this device.
   * Returns a map of clientIncidentId -> incident.id plus the latest active incident ID (if any).
   * If a device has NOT been triggered (no matching incident and no ACTIVE/RECOVERY_PENDING incident),
   * recovery evidence (locations, photos, recordings) is NOT saved to the database.
   */
  private async resolveTriggeredIncidents(
    deviceDbId: string,
    clientIncidentIds: string[],
  ): Promise<{ incidentMap: Map<string, string>; activeIncidentId: string | null }> {
    const [matched, activeInc] = await Promise.all([
      clientIncidentIds.length > 0
        ? this.prisma.recoveryIncident.findMany({
            where: {
              deviceId: deviceDbId,
              clientIncidentId: { in: clientIncidentIds },
            },
            select: { id: true, clientIncidentId: true },
          })
        : Promise.resolve([]),
      this.prisma.recoveryIncident.findFirst({
        where: {
          deviceId: deviceDbId,
          status: { in: [IncidentStatus.ACTIVE, IncidentStatus.RECOVERY_PENDING] },
        },
        orderBy: { activatedAt: 'desc' },
        select: { id: true },
      }),
    ]);

    const incidentMap = new Map<string, string>();
    for (const inc of matched) {
      incidentMap.set(inc.clientIncidentId, inc.id);
    }
    return {
      incidentMap,
      activeIncidentId: activeInc?.id ?? null,
    };
  }

  async ingestLocationBatch(deviceDbId: string, dto: SyncLocationsBatchDto) {
    const existingBatch = await this.prisma.synchronizationLog.findUnique({
      where: {
        deviceId_batchId: { deviceId: deviceDbId, batchId: dto.batchId },
      },
    });
    if (existingBatch) {
      return {
        batchId: dto.batchId,
        idempotentReplay: true,
        acceptedRecordIds: [],
        duplicateRecordIds: dto.records.map((r) => r.clientRecordId),
        rejectedRecordIds: [],
        acknowledgedAt: existingBatch.createdAt.toISOString(),
      };
    }

    const clientIncidentIds = Array.from(
      new Set(
        dto.records
          .map((r) => r.clientIncidentId)
          .filter((v): v is string => Boolean(v)),
      ),
    );
    const { incidentMap, activeIncidentId } = await this.resolveTriggeredIncidents(
      deviceDbId,
      clientIncidentIds,
    );

    const existingRecords = await this.prisma.locationRecord.findMany({
      where: {
        deviceId: deviceDbId,
        clientRecordId: { in: dto.records.map((r) => r.clientRecordId) },
      },
      select: { clientRecordId: true },
    });
    const existingSet = new Set(existingRecords.map((e) => e.clientRecordId));

    const acceptedRecordIds: string[] = [];
    const duplicateRecordIds: string[] = [];
    const rejectedRecordIds: string[] = [];
    const toInsert: Prisma.LocationRecordCreateManyInput[] = [];

    for (const item of dto.records) {
      if (existingSet.has(item.clientRecordId)) {
        duplicateRecordIds.push(item.clientRecordId);
        continue;
      }

      // STRICT TRIGGERED-ONLY RULE: only save locations tied to a triggered incident
      const resolvedIncidentId =
        (item.clientIncidentId ? incidentMap.get(item.clientIncidentId) : null) ??
        activeIncidentId;
      if (!resolvedIncidentId) {
        rejectedRecordIds.push(item.clientRecordId);
        continue;
      }

      existingSet.add(item.clientRecordId);
      acceptedRecordIds.push(item.clientRecordId);
      toInsert.push({
        deviceId: deviceDbId,
        incidentId: resolvedIncidentId,
        clientRecordId: item.clientRecordId,
        latitude: item.latitude,
        longitude: item.longitude,
        accuracyMeters: item.accuracyMeters,
        altitudeMeters: item.altitudeMeters ?? null,
        speedMps: item.speedMps ?? null,
        provider: item.provider ?? 'gnss',
        batteryPercent: item.batteryPercent ?? null,
        connectivityStatus: item.connectivityStatus ?? null,
        encryptedCoords: encryptSensitiveField(
          JSON.stringify({ lat: item.latitude, lng: item.longitude }),
        ),
        recordedAt: new Date(item.recordedAt),
      });
    }

    const now = new Date();
    const t0 = Date.now();
    await this.prisma.$transaction(async (tx) => {
      if (toInsert.length > 0) {
        await tx.locationRecord.createMany({
          data: toInsert,
          skipDuplicates: true,
        });
      }

      await tx.synchronizationLog.create({
        data: {
          deviceId: deviceDbId,
          batchId: dto.batchId,
          recordType: 'LOCATIONS',
          acceptedCount: acceptedRecordIds.length,
          duplicateCount: duplicateRecordIds.length,
          rejectedCount: rejectedRecordIds.length,
          latencyMs: Math.max(1, Date.now() - t0),
          status:
            acceptedRecordIds.length === 0 && rejectedRecordIds.length > 0
              ? 'REJECTED'
              : rejectedRecordIds.length > 0
                ? 'PARTIAL'
                : 'ACCEPTED',
        },
      });

      await tx.device.update({
        where: { id: deviceDbId },
        data: { lastSyncAt: now },
      });
    });

    return {
      batchId: dto.batchId,
      idempotentReplay: false,
      acceptedRecordIds,
      duplicateRecordIds,
      rejectedRecordIds,
      acknowledgedAt: now.toISOString(),
    };
  }

  async ingestStatus(deviceDbId: string, dto: SyncStatusDto) {
    const now = new Date();

    // Only persist DeviceStatusRecord rows when triggered (LOST_MODE / active incident).
    // For idle/standby devices, simply refresh lastSyncAt and metadata without storing telemetry history.
    const activeInc = await this.prisma.recoveryIncident.findFirst({
      where: {
        deviceId: deviceDbId,
        status: { in: [IncidentStatus.ACTIVE, IncidentStatus.RECOVERY_PENDING] },
      },
      select: { id: true },
    });
    const isTriggered = dto.protectionState === 'LOST_MODE' || Boolean(activeInc);

    if (!isTriggered) {
      await this.prisma.device.update({
        where: { id: deviceDbId },
        data: {
          lastSyncAt: now,
          ...(dto.appVersion ? { appVersion: dto.appVersion } : {}),
          ...(dto.capabilityReport
            ? { capabilityReport: dto.capabilityReport as Prisma.InputJsonValue }
            : {}),
        },
      });
      return {
        statusId: null,
        duplicate: false,
        skippedUntriggered: true,
        acknowledgedAt: now.toISOString(),
      };
    }

    if (dto.clientStatusId) {
      const existing = await this.prisma.deviceStatusRecord.findUnique({
        where: {
          deviceId_clientStatusId: {
            deviceId: deviceDbId,
            clientStatusId: dto.clientStatusId,
          },
        },
      });
      if (existing) {
        return {
          statusId: existing.id,
          duplicate: true,
          acknowledgedAt: existing.uploadedAt.toISOString(),
        };
      }
    }

    const created = await this.prisma.$transaction(async (tx) => {
      const rec = await tx.deviceStatusRecord.create({
        data: {
          deviceId: deviceDbId,
          clientStatusId: dto.clientStatusId ?? null,
          protectionState: dto.protectionState,
          batteryPercent: dto.batteryPercent ?? null,
          isCharging: dto.isCharging ?? null,
          powerSaveMode: dto.powerSaveMode ?? null,
          connectivityStatus: dto.connectivityStatus ?? null,
          appVersion: dto.appVersion ?? null,
          recordedAt: new Date(dto.recordedAt),
        },
      });

      await tx.device.update({
        where: { id: deviceDbId },
        data: {
          lastSyncAt: now,
          ...(dto.appVersion ? { appVersion: dto.appVersion } : {}),
          ...(dto.capabilityReport
            ? { capabilityReport: dto.capabilityReport as Prisma.InputJsonValue }
            : {}),
        },
      });

      return rec;
    });

    return {
      statusId: created.id,
      duplicate: false,
      acknowledgedAt: now.toISOString(),
    };
  }

  async upsertIncident(deviceDbId: string, dto: SyncIncidentDto) {
    const now = new Date();
    const incident = await this.prisma.$transaction(async (tx) => {
      const upserted = await tx.recoveryIncident.upsert({
        where: {
          deviceId_clientIncidentId: {
            deviceId: deviceDbId,
            clientIncidentId: dto.clientIncidentId,
          },
        },
        create: {
          deviceId: deviceDbId,
          clientIncidentId: dto.clientIncidentId,
          status: dto.status,
          triggerSource: dto.triggerSource ?? 'AUTHENTICATED_SMS',
          activatedAt: new Date(dto.activatedAt),
          recoveredAt: dto.recoveredAt ? new Date(dto.recoveredAt) : null,
          recoveryMethod: dto.recoveryMethod ?? null,
          notes: dto.notes ?? null,
        },
        update: {
          status: dto.status,
          recoveredAt: dto.recoveredAt ? new Date(dto.recoveredAt) : undefined,
          recoveryMethod: dto.recoveryMethod ?? undefined,
          notes: dto.notes ?? undefined,
        },
      });

      await tx.device.update({
        where: { id: deviceDbId },
        data: { lastSyncAt: now },
      });

      return upserted;
    });

    return {
      incidentId: incident.id,
      clientIncidentId: incident.clientIncidentId,
      status: incident.status,
      acknowledgedAt: now.toISOString(),
    };
  }

  async ingestSecurityEventsBatch(
    deviceDbId: string,
    dto: SyncSecurityEventsBatchDto,
  ) {
    const t0 = Date.now();
    const existingBatch = await this.prisma.synchronizationLog.findUnique({
      where: {
        deviceId_batchId: { deviceId: deviceDbId, batchId: dto.batchId },
      },
    });
    if (existingBatch) {
      return {
        batchId: dto.batchId,
        idempotentReplay: true,
        acceptedEventIds: [],
        duplicateEventIds: dto.events.map((e) => e.clientEventId),
        acknowledgedAt: existingBatch.createdAt.toISOString(),
      };
    }

    const existing = await this.prisma.deviceSecurityEvent.findMany({
      where: {
        deviceId: deviceDbId,
        clientEventId: { in: dto.events.map((e) => e.clientEventId) },
      },
      select: { clientEventId: true },
    });
    const existingSet = new Set(existing.map((e) => e.clientEventId));
    const acceptedEventIds: string[] = [];
    const duplicateEventIds: string[] = [];
    const toInsert: Prisma.DeviceSecurityEventCreateManyInput[] = [];

    for (const ev of dto.events) {
      if (existingSet.has(ev.clientEventId)) {
        duplicateEventIds.push(ev.clientEventId);
        continue;
      }
      existingSet.add(ev.clientEventId);
      acceptedEventIds.push(ev.clientEventId);
      const sanitizedDetails = ev.details
        .replace(/DMS1\s+(ACTIVATE|DEACTIVATE)\s+\S+\s+\S+\s+\S+/gi, 'DMS1 $1 [REDACTED]')
        .replace(/(?:DMS|MULIKA)\s+(ACTIVATE|DEACTIVATE)\s+\S+/gi, 'DMS $1 [REDACTED]');
      toInsert.push({
        deviceId: deviceDbId,
        clientEventId: ev.clientEventId,
        category: ev.category,
        outcome: ev.outcome,
        details: sanitizedDetails.slice(0, 500),
        incidentRef: ev.incidentRef ?? null,
        recordedAt: new Date(ev.recordedAt),
      });
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (toInsert.length > 0) {
        await tx.deviceSecurityEvent.createMany({
          data: toInsert,
          skipDuplicates: true,
        });
      }
      await tx.synchronizationLog.create({
        data: {
          deviceId: deviceDbId,
          batchId: dto.batchId,
          recordType: 'SECURITY_EVENTS',
          acceptedCount: acceptedEventIds.length,
          duplicateCount: duplicateEventIds.length,
          rejectedCount: 0,
          latencyMs: Math.max(1, Date.now() - t0),
          status: 'ACCEPTED',
        },
      });
      await tx.device.update({
        where: { id: deviceDbId },
        data: { lastSyncAt: now },
      });
    });

    return {
      batchId: dto.batchId,
      idempotentReplay: false,
      acceptedEventIds,
      duplicateEventIds,
      acknowledgedAt: now.toISOString(),
    };
  }

  async ingestPhotosBatch(deviceDbId: string, dto: SyncPhotosBatchDto) {
    const t0 = Date.now();
    const existingBatch = await this.prisma.synchronizationLog.findUnique({
      where: {
        deviceId_batchId: { deviceId: deviceDbId, batchId: dto.batchId },
      },
    });
    if (existingBatch) {
      return {
        batchId: dto.batchId,
        idempotentReplay: true,
        acceptedPhotoIds: [],
        duplicatePhotoIds: dto.photos.map((p) => p.clientPhotoId),
        rejectedPhotoIds: [],
        acknowledgedAt: existingBatch.createdAt.toISOString(),
      };
    }

    const clientIncidentIds = Array.from(
      new Set(
        dto.photos
          .map((p) => p.clientIncidentId)
          .filter((v): v is string => Boolean(v)),
      ),
    );
    const { incidentMap, activeIncidentId } = await this.resolveTriggeredIncidents(
      deviceDbId,
      clientIncidentIds,
    );

    const existing = await this.prisma.recoveryPhoto.findMany({
      where: {
        deviceId: deviceDbId,
        clientPhotoId: { in: dto.photos.map((p) => p.clientPhotoId) },
      },
      select: { clientPhotoId: true },
    });
    const existingSet = new Set(existing.map((e) => e.clientPhotoId));
    const acceptedPhotoIds: string[] = [];
    const duplicatePhotoIds: string[] = [];
    const rejectedPhotoIds: string[] = [];
    const toInsert: Prisma.RecoveryPhotoCreateManyInput[] = [];

    for (const item of dto.photos) {
      if (existingSet.has(item.clientPhotoId)) {
        duplicatePhotoIds.push(item.clientPhotoId);
        continue;
      }

      // STRICT TRIGGERED-ONLY RULE: only save photos tied to a triggered incident
      const resolvedIncidentId =
        (item.clientIncidentId ? incidentMap.get(item.clientIncidentId) : null) ??
        activeIncidentId;
      if (!resolvedIncidentId) {
        rejectedPhotoIds.push(item.clientPhotoId);
        continue;
      }

      existingSet.add(item.clientPhotoId);
      acceptedPhotoIds.push(item.clientPhotoId);
      const cleanedBase64 = item.imageBase64.replace(/^data:image\/[a-z]+;base64,/i, '').trim();
      const approxBytes = Math.floor((cleanedBase64.length * 3) / 4);
      toInsert.push({
        deviceId: deviceDbId,
        incidentId: resolvedIncidentId,
        clientPhotoId: item.clientPhotoId,
        triggerReason: item.triggerReason ?? 'ALERT_ACTIVATED',
        mimeType: item.mimeType ?? 'image/jpeg',
        imageBase64: cleanedBase64,
        byteSize: approxBytes,
        batteryPercent: item.batteryPercent ?? null,
        recordedAt: new Date(item.recordedAt),
      });
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (toInsert.length > 0) {
        await tx.recoveryPhoto.createMany({
          data: toInsert,
          skipDuplicates: true,
        });
      }
      await tx.synchronizationLog.create({
        data: {
          deviceId: deviceDbId,
          batchId: dto.batchId,
          recordType: 'PHOTOS',
          acceptedCount: acceptedPhotoIds.length,
          duplicateCount: duplicatePhotoIds.length,
          rejectedCount: rejectedPhotoIds.length,
          latencyMs: Math.max(1, Date.now() - t0),
          status:
            acceptedPhotoIds.length === 0 && rejectedPhotoIds.length > 0
              ? 'REJECTED'
              : rejectedPhotoIds.length > 0
                ? 'PARTIAL'
                : 'ACCEPTED',
        },
      });
      await tx.device.update({
        where: { id: deviceDbId },
        data: { lastSyncAt: now },
      });
    });

    return {
      batchId: dto.batchId,
      idempotentReplay: false,
      acceptedPhotoIds,
      duplicatePhotoIds,
      rejectedPhotoIds,
      acknowledgedAt: now.toISOString(),
    };
  }

  async ingestRecordingsBatch(deviceDbId: string, dto: SyncRecordingsBatchDto) {
    const t0 = Date.now();
    const existingBatch = await this.prisma.synchronizationLog.findUnique({
      where: {
        deviceId_batchId: { deviceId: deviceDbId, batchId: dto.batchId },
      },
    });
    if (existingBatch) {
      return {
        batchId: dto.batchId,
        idempotentReplay: true,
        acceptedRecordingIds: [],
        duplicateRecordingIds: dto.recordings.map((r) => r.clientRecordingId),
        rejectedRecordingIds: [],
        acknowledgedAt: existingBatch.createdAt.toISOString(),
      };
    }

    const clientIncidentIds = Array.from(
      new Set(
        dto.recordings
          .map((r) => r.clientIncidentId)
          .filter((v): v is string => Boolean(v)),
      ),
    );
    const { incidentMap, activeIncidentId } = await this.resolveTriggeredIncidents(
      deviceDbId,
      clientIncidentIds,
    );

    const existing = await this.prisma.recoveryRecording.findMany({
      where: {
        deviceId: deviceDbId,
        clientRecordingId: { in: dto.recordings.map((r) => r.clientRecordingId) },
      },
      select: { clientRecordingId: true },
    });
    const existingSet = new Set(existing.map((e) => e.clientRecordingId));
    const acceptedRecordingIds: string[] = [];
    const duplicateRecordingIds: string[] = [];
    const rejectedRecordingIds: string[] = [];
    const toInsert: Prisma.RecoveryRecordingCreateManyInput[] = [];

    for (const item of dto.recordings) {
      if (existingSet.has(item.clientRecordingId)) {
        duplicateRecordingIds.push(item.clientRecordingId);
        continue;
      }

      // STRICT TRIGGERED-ONLY RULE: only save audio recordings tied to a triggered incident
      const resolvedIncidentId =
        (item.clientIncidentId ? incidentMap.get(item.clientIncidentId) : null) ??
        activeIncidentId;
      if (!resolvedIncidentId) {
        rejectedRecordingIds.push(item.clientRecordingId);
        continue;
      }

      existingSet.add(item.clientRecordingId);
      acceptedRecordingIds.push(item.clientRecordingId);
      const cleanedBase64 = item.audioBase64
        .replace(/^data:audio\/[a-z0-9.+-]+;base64,/i, '')
        .trim();
      const approxBytes = Math.floor((cleanedBase64.length * 3) / 4);
      toInsert.push({
        deviceId: deviceDbId,
        incidentId: resolvedIncidentId,
        clientRecordingId: item.clientRecordingId,
        triggerReason: item.triggerReason ?? 'ALERT_ACTIVATED',
        mimeType: item.mimeType ?? 'audio/mp4',
        audioBase64: cleanedBase64,
        durationSeconds: item.durationSeconds ?? 12,
        byteSize: approxBytes,
        batteryPercent: item.batteryPercent ?? null,
        recordedAt: new Date(item.recordedAt),
      });
    }

    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      if (toInsert.length > 0) {
        await tx.recoveryRecording.createMany({
          data: toInsert,
          skipDuplicates: true,
        });
      }
      await tx.synchronizationLog.create({
        data: {
          deviceId: deviceDbId,
          batchId: dto.batchId,
          recordType: 'RECORDINGS',
          acceptedCount: acceptedRecordingIds.length,
          duplicateCount: duplicateRecordingIds.length,
          rejectedCount: rejectedRecordingIds.length,
          latencyMs: Math.max(1, Date.now() - t0),
          status:
            acceptedRecordingIds.length === 0 && rejectedRecordingIds.length > 0
              ? 'REJECTED'
              : rejectedRecordingIds.length > 0
                ? 'PARTIAL'
                : 'ACCEPTED',
        },
      });
      await tx.device.update({
        where: { id: deviceDbId },
        data: { lastSyncAt: now },
      });
    });

    return {
      batchId: dto.batchId,
      idempotentReplay: false,
      acceptedRecordingIds,
      duplicateRecordingIds,
      rejectedRecordingIds,
      acknowledgedAt: now.toISOString(),
    };
  }
}

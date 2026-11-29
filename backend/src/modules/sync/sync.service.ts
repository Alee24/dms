import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { encryptSensitiveField } from '../../common/crypto.util';
import { PrismaService } from '../../prisma/prisma.service';
import {
  SyncIncidentDto,
  SyncLocationsBatchDto,
  SyncPhotosBatchDto,
  SyncSecurityEventsBatchDto,
  SyncStatusDto,
} from './sync.dto';

/**
 * One-way recovery data ingestion service.
 * NEVER returns remote device-control commands, activation flags, or alarm instructions.
 */
@Injectable()
export class SyncService {
  constructor(private readonly prisma: PrismaService) {}

  async ingestLocationBatch(deviceDbId: string, dto: SyncLocationsBatchDto) {
    // Check batch idempotency first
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
        acknowledgedAt: existingBatch.createdAt.toISOString(),
      };
    }

    // Resolve any referenced clientIncidentIds scoped strictly to this device
    const incidentIds = Array.from(
      new Set(
        dto.records
          .map((r) => r.clientIncidentId)
          .filter((v): v is string => Boolean(v)),
      ),
    );
    const incidentMap = new Map<string, string>();
    if (incidentIds.length > 0) {
      const incidents = await this.prisma.recoveryIncident.findMany({
        where: {
          deviceId: deviceDbId,
          clientIncidentId: { in: incidentIds },
        },
        select: { id: true, clientIncidentId: true },
      });
      for (const inc of incidents) {
        incidentMap.set(inc.clientIncidentId, inc.id);
      }
    }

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
    const toInsert: Prisma.LocationRecordCreateManyInput[] = [];

    for (const item of dto.records) {
      if (existingSet.has(item.clientRecordId)) {
        duplicateRecordIds.push(item.clientRecordId);
        continue;
      }
      existingSet.add(item.clientRecordId);
      acceptedRecordIds.push(item.clientRecordId);
      toInsert.push({
        deviceId: deviceDbId,
        incidentId: item.clientIncidentId
          ? incidentMap.get(item.clientIncidentId) ?? null
          : null,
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
      acceptedRecordIds,
      duplicateRecordIds,
      acknowledgedAt: now.toISOString(),
    };
  }

  async ingestStatus(deviceDbId: string, dto: SyncStatusDto) {
    const now = new Date();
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
      // Redact any accidental SMS command secret or DMS1 payload before storage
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
        acknowledgedAt: existingBatch.createdAt.toISOString(),
      };
    }

    const incidentIds = Array.from(
      new Set(
        dto.photos
          .map((p) => p.clientIncidentId)
          .filter((v): v is string => Boolean(v)),
      ),
    );
    const incidentMap = new Map<string, string>();
    if (incidentIds.length > 0) {
      const incidents = await this.prisma.recoveryIncident.findMany({
        where: {
          deviceId: deviceDbId,
          clientIncidentId: { in: incidentIds },
        },
        select: { id: true, clientIncidentId: true },
      });
      for (const inc of incidents) {
        incidentMap.set(inc.clientIncidentId, inc.id);
      }
    }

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
    const toInsert: Prisma.RecoveryPhotoCreateManyInput[] = [];

    for (const item of dto.photos) {
      if (existingSet.has(item.clientPhotoId)) {
        duplicatePhotoIds.push(item.clientPhotoId);
        continue;
      }
      existingSet.add(item.clientPhotoId);
      acceptedPhotoIds.push(item.clientPhotoId);
      const cleanedBase64 = item.imageBase64.replace(/^data:image\/[a-z]+;base64,/i, '').trim();
      const approxBytes = Math.floor((cleanedBase64.length * 3) / 4);
      toInsert.push({
        deviceId: deviceDbId,
        incidentId: item.clientIncidentId
          ? incidentMap.get(item.clientIncidentId) ?? null
          : null,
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
      acceptedPhotoIds,
      duplicatePhotoIds,
      acknowledgedAt: now.toISOString(),
    };
  }
}

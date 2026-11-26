import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  generateRecoveryCredential,
  generateSalt,
  generateSecureToken,
  hashSecret,
} from '../../common/crypto.util';
import {
  EnrollDeviceDto,
  RotateCredentialDto,
  UpdateConsentDto,
} from './enrollment.dto';

@Injectable()
export class EnrollmentService {
  constructor(private readonly prisma: PrismaService) {}

  async enrollDevice(dto: EnrollDeviceDto, clientIp?: string) {
    if (!dto.consentGranted) {
      throw new BadRequestException({
        code: 'CONSENT_REQUIRED',
        message:
          'Explicit device-owner consent is required for optional recovery portal enrollment.',
      });
    }

    const existing = await this.prisma.device.findUnique({
      where: { appDeviceId: dto.appDeviceId },
    });
    if (existing && existing.enrollmentStatus === 'ENROLLED') {
      throw new ConflictException({
        code: 'DEVICE_ALREADY_ENROLLED',
        message:
          'This device identifier is already enrolled. Use authenticated credential rotation or unenroll first.',
      });
    }

    const keyId = `dk_${generateSecureToken(12)}`;
    const deviceSecret = generateSecureToken(36);
    const deviceSalt = generateSalt();
    const deviceSecretHash = hashSecret(deviceSecret, deviceSalt);

    const recoveryCredential = generateRecoveryCredential();
    const portalSalt = generateSalt();
    const portalCredentialHash = hashSecret(recoveryCredential, portalSalt);

    const device = await this.prisma.$transaction(async (tx) => {
      const upserted = existing
        ? await tx.device.update({
            where: { id: existing.id },
            data: {
              nickname: dto.nickname,
              manufacturer: dto.manufacturer,
              model: dto.model,
              androidVersion: dto.androidVersion,
              appVersion: dto.appVersion,
              retentionDays: dto.retentionDays ?? 30,
              enrollmentStatus: 'ENROLLED',
              enrolledAt: new Date(),
              unenrolledAt: null,
            },
          })
        : await tx.device.create({
            data: {
              appDeviceId: dto.appDeviceId,
              nickname: dto.nickname,
              manufacturer: dto.manufacturer,
              model: dto.model,
              androidVersion: dto.androidVersion,
              appVersion: dto.appVersion,
              retentionDays: dto.retentionDays ?? 30,
              enrollmentStatus: 'ENROLLED',
            },
          });

      await tx.deviceCredential.updateMany({
        where: { deviceId: upserted.id, active: true },
        data: { active: false, revokedAt: new Date() },
      });

      await tx.deviceCredential.create({
        data: {
          deviceId: upserted.id,
          keyId,
          secretHash: deviceSecretHash,
          salt: deviceSalt,
          active: true,
        },
      });

      await tx.recoveryPortalCredential.updateMany({
        where: { deviceId: upserted.id, active: true },
        data: { active: false, revokedAt: new Date() },
      });

      await tx.recoveryPortalCredential.create({
        data: {
          deviceId: upserted.id,
          credentialHash: portalCredentialHash,
          salt: portalSalt,
          label: 'Primary Recovery Credential',
          active: true,
        },
      });

      await tx.consentRecord.create({
        data: {
          deviceId: upserted.id,
          consentType: 'RECOVERY_PORTAL_SYNC',
          policyVer: dto.policyVersion,
          granted: true,
        },
      });

      await tx.auditLog.create({
        data: {
          deviceId: upserted.id,
          actorType: 'DEVICE',
          actorId: dto.appDeviceId,
          action: 'DEVICE_ENROLLED',
          outcome: 'SUCCESS',
          clientIp,
          details: { policyVersion: dto.policyVersion },
        },
      });

      return upserted;
    });

    return {
      appDeviceId: device.appDeviceId,
      enrolledAt: device.enrolledAt.toISOString(),
      deviceCredential: {
        keyId,
        secret: deviceSecret,
      },
      recoveryPortalCredential: recoveryCredential,
      notice:
        'Store the recoveryPortalCredential securely outside the protected device. It cannot be retrieved again after this response.',
    };
  }

  async rotateCredentials(
    deviceDbId: string,
    appDeviceId: string,
    dto: RotateCredentialDto,
    clientIp?: string,
  ) {
    if (!dto.rotateDeviceSecret && !dto.rotatePortalCredential) {
      throw new BadRequestException({
        code: 'NO_ROTATION_REQUESTED',
        message: 'Select at least one credential to rotate.',
      });
    }

    const result: {
      appDeviceId: string;
      deviceCredential?: { keyId: string; secret: string };
      recoveryPortalCredential?: string;
      rotatedAt: string;
    } = {
      appDeviceId,
      rotatedAt: new Date().toISOString(),
    };

    await this.prisma.$transaction(async (tx) => {
      if (dto.rotateDeviceSecret) {
        const keyId = `dk_${generateSecureToken(12)}`;
        const secret = generateSecureToken(36);
        const salt = generateSalt();
        await tx.deviceCredential.updateMany({
          where: { deviceId: deviceDbId, active: true },
          data: { active: false, rotatedAt: new Date(), revokedAt: new Date() },
        });
        await tx.deviceCredential.create({
          data: {
            deviceId: deviceDbId,
            keyId,
            secretHash: hashSecret(secret, salt),
            salt,
            active: true,
          },
        });
        result.deviceCredential = { keyId, secret };
      }

      if (dto.rotatePortalCredential) {
        const recoveryCredential = generateRecoveryCredential();
        const salt = generateSalt();
        await tx.recoveryPortalCredential.updateMany({
          where: { deviceId: deviceDbId, active: true },
          data: { active: false, revokedAt: new Date() },
        });
        await tx.recoveryPortalSession.updateMany({
          where: { deviceId: deviceDbId, revokedAt: null },
          data: { revokedAt: new Date() },
        });
        await tx.recoveryPortalCredential.create({
          data: {
            deviceId: deviceDbId,
            credentialHash: hashSecret(recoveryCredential, salt),
            salt,
            label: 'Rotated Recovery Credential',
            active: true,
          },
        });
        result.recoveryPortalCredential = recoveryCredential;
      }

      await tx.auditLog.create({
        data: {
          deviceId: deviceDbId,
          actorType: 'DEVICE',
          actorId: appDeviceId,
          action: 'CREDENTIALS_ROTATED',
          outcome: 'SUCCESS',
          clientIp,
          details: {
            rotateDeviceSecret: dto.rotateDeviceSecret,
            rotatePortalCredential: dto.rotatePortalCredential,
          },
        },
      });
    });

    return result;
  }

  async recordConsent(
    deviceDbId: string,
    appDeviceId: string,
    dto: UpdateConsentDto,
    clientIp?: string,
  ) {
    const rec = await this.prisma.consentRecord.create({
      data: {
        deviceId: deviceDbId,
        consentType: dto.consentType,
        policyVer: dto.policyVersion,
        granted: dto.granted,
        revokedAt: dto.granted ? null : new Date(),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        deviceId: deviceDbId,
        actorType: 'DEVICE',
        actorId: appDeviceId,
        action: dto.granted ? 'CONSENT_GRANTED' : 'CONSENT_WITHDRAWN',
        outcome: 'SUCCESS',
        clientIp,
        details: { consentType: dto.consentType, policyVersion: dto.policyVersion },
      },
    });

    return {
      id: rec.id,
      consentType: rec.consentType,
      granted: rec.granted,
      recordedAt: rec.grantedAt.toISOString(),
    };
  }

  async unenrollDevice(
    deviceDbId: string,
    appDeviceId: string,
    purgeData: boolean,
    clientIp?: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      await tx.deviceCredential.updateMany({
        where: { deviceId: deviceDbId, active: true },
        data: { active: false, revokedAt: new Date() },
      });
      await tx.recoveryPortalCredential.updateMany({
        where: { deviceId: deviceDbId, active: true },
        data: { active: false, revokedAt: new Date() },
      });
      await tx.recoveryPortalSession.updateMany({
        where: { deviceId: deviceDbId, revokedAt: null },
        data: { revokedAt: new Date() },
      });

      if (purgeData) {
        await tx.locationRecord.deleteMany({ where: { deviceId: deviceDbId } });
        await tx.deviceStatusRecord.deleteMany({ where: { deviceId: deviceDbId } });
        await tx.recoveryIncident.deleteMany({ where: { deviceId: deviceDbId } });
        await tx.synchronizationLog.deleteMany({ where: { deviceId: deviceDbId } });
      }

      await tx.device.update({
        where: { id: deviceDbId },
        data: {
          enrollmentStatus: 'UNENROLLED',
          unenrolledAt: new Date(),
        },
      });

      await tx.auditLog.create({
        data: {
          deviceId: deviceDbId,
          actorType: 'DEVICE',
          actorId: appDeviceId,
          action: 'DEVICE_UNENROLLED',
          outcome: 'SUCCESS',
          clientIp,
          details: { purgeData },
        },
      });
    });

    return {
      appDeviceId,
      enrollmentStatus: 'UNENROLLED',
      dataPurged: purgeData,
      unenrolledAt: new Date().toISOString(),
    };
  }
}

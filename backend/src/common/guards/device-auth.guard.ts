import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { verifySecret } from '../crypto.util';

export interface AuthenticatedDeviceRequest extends Request {
  authenticatedDevice: {
    id: string;
    appDeviceId: string;
    keyId: string;
  };
}

/**
 * Authenticates device-to-backend synchronization calls using device-specific credentials:
 * Headers:
 *   X-DMS-Device-Id: <appDeviceId>
 *   X-DMS-Key-Id: <keyId>
 *   Authorization: Bearer <deviceSecret>
 *
 * Enforces strict device-level data isolation: a device can only ever act on its own records.
 */
@Injectable()
export class DeviceAuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedDeviceRequest>();
    const appDeviceId = req.headers['x-dms-device-id'] as string | undefined;
    const keyId = req.headers['x-dms-key-id'] as string | undefined;
    const authHeader = req.headers['authorization'] as string | undefined;

    if (!appDeviceId || !keyId || !authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'DEVICE_AUTH_REQUIRED',
        message: 'Missing required device authentication headers.',
      });
    }

    const secret = authHeader.slice('Bearer '.length).trim();
    if (!secret) {
      throw new UnauthorizedException({
        code: 'DEVICE_AUTH_INVALID',
        message: 'Invalid device authentication token.',
      });
    }

    const credential = await this.prisma.deviceCredential.findUnique({
      where: { keyId },
      include: { device: true },
    });

    if (
      !credential ||
      !credential.active ||
      credential.revokedAt !== null ||
      credential.device.enrollmentStatus !== 'ENROLLED' ||
      credential.device.appDeviceId !== appDeviceId
    ) {
      throw new UnauthorizedException({
        code: 'DEVICE_AUTH_REJECTED',
        message: 'Device credential is invalid or revoked.',
      });
    }

    const valid = verifySecret(secret, credential.salt, credential.secretHash);
    if (!valid) {
      throw new UnauthorizedException({
        code: 'DEVICE_AUTH_REJECTED',
        message: 'Device credential verification failed.',
      });
    }

    // Enforce route parameter isolation if :deviceId is present
    const paramDeviceId = req.params?.deviceId;
    if (
      paramDeviceId &&
      paramDeviceId !== credential.device.appDeviceId &&
      paramDeviceId !== credential.device.id
    ) {
      throw new UnauthorizedException({
        code: 'CROSS_DEVICE_ACCESS_DENIED',
        message: 'Device credentials do not authorize access to the requested device.',
      });
    }

    req.authenticatedDevice = {
      id: credential.device.id,
      appDeviceId: credential.device.appDeviceId,
      keyId: credential.keyId,
    };

    // Update lastUsedAt asynchronously without blocking request
    this.prisma.deviceCredential
      .update({
        where: { id: credential.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => undefined);

    return true;
  }
}

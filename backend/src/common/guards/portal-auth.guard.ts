import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { sha256Hex } from '../crypto.util';

export interface AuthenticatedPortalRequest extends Request {
  portalSession: {
    sessionId: string;
    deviceId: string;
    appDeviceId: string;
    expiresAt: Date;
  };
}

/**
 * Authenticates read-only Recovery Portal sessions.
 * Device scope is derived strictly from the server-verified session record, preventing cross-device access.
 */
@Injectable()
export class PortalAuthGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedPortalRequest>();
    const authHeader = req.headers['authorization'] as string | undefined;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'PORTAL_SESSION_REQUIRED',
        message: 'Recovery portal authentication required.',
      });
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      throw new UnauthorizedException({
        code: 'PORTAL_SESSION_INVALID',
        message: 'Invalid recovery portal session token.',
      });
    }

    const tokenHash = sha256Hex(token);
    const session = await this.prisma.recoveryPortalSession.findUnique({
      where: { tokenHash },
      include: { device: true },
    });

    if (
      !session ||
      session.revokedAt !== null ||
      session.expiresAt.getTime() <= Date.now() ||
      session.device.enrollmentStatus === 'UNENROLLED'
    ) {
      throw new UnauthorizedException({
        code: 'PORTAL_SESSION_EXPIRED',
        message: 'Recovery portal session is invalid or has expired.',
      });
    }

    req.portalSession = {
      sessionId: session.id,
      deviceId: session.device.id,
      appDeviceId: session.device.appDeviceId,
      expiresAt: session.expiresAt,
    };

    return true;
  }
}

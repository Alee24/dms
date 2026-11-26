import {
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  generateSalt,
  generateSecureToken,
  hashSecret,
  sha256Hex,
  verifySecret,
} from '../../common/crypto.util';
import { isFutureAuthEnabled } from '../../config/app-features';

/**
 * Future-ready account authentication module.
 * Implemented cleanly against Users / UserSessions / AccountRecoveryTokens / DeviceAccountAssociations,
 * but strictly disabled in the current release via centralized feature flags.
 */
@Injectable()
export class AuthFutureService {
  constructor(private readonly prisma: PrismaService) {}

  private assertEnabled() {
    if (!isFutureAuthEnabled()) {
      throw new ServiceUnavailableException({
        code: 'AUTHENTICATION_DISABLED',
        message:
          'User accounts and authentication are disabled in this DMS release. All protection operates locally without an account.',
      });
    }
  }

  async register(email: string, password: string) {
    this.assertEnabled();
    const salt = generateSalt();
    const passwordHash = hashSecret(password, salt);
    const user = await this.prisma.user.create({
      data: { email: email.toLowerCase().trim(), passwordHash, salt },
      select: { id: true, email: true, emailVerified: true, createdAt: true },
    });
    return user;
  }

  async login(email: string, password: string, clientIp?: string, userAgent?: string) {
    this.assertEnabled();
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
    if (!user || user.disabled || !verifySecret(password, user.salt, user.passwordHash)) {
      throw new UnauthorizedException({
        code: 'INVALID_CREDENTIALS',
        message: 'Invalid email or password.',
      });
    }
    const token = generateSecureToken(36);
    const expiresAt = new Date(Date.now() + 24 * 3600_000);
    await this.prisma.userSession.create({
      data: {
        userId: user.id,
        tokenHash: sha256Hex(token),
        expiresAt,
        clientIp,
        userAgent: userAgent?.slice(0, 250),
      },
    });
    return { sessionToken: token, expiresAt: expiresAt.toISOString() };
  }

  async requestPasswordRecovery(email: string) {
    this.assertEnabled();
    const user = await this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
    });
    if (user) {
      const token = generateSecureToken(24);
      await this.prisma.accountRecoveryToken.create({
        data: {
          userId: user.id,
          purpose: 'PASSWORD_RESET',
          tokenHash: sha256Hex(token),
          expiresAt: new Date(Date.now() + 30 * 60_000),
        },
      });
    }
    return { accepted: true };
  }

  async linkDeviceToAccount(userId: string, deviceId: string) {
    this.assertEnabled();
    return this.prisma.deviceAccountAssociation.upsert({
      where: { deviceId_userId: { deviceId, userId } },
      create: { deviceId, userId, role: 'OWNER' },
      update: { unlinkedAt: null },
    });
  }
}

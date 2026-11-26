import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { StaffRole, User, UserRole } from '@prisma/client';
import { Request } from 'express';
import { sha256Hex } from '../crypto.util';
import { PrismaService } from '../../prisma/prisma.service';

export interface AuthenticatedUserRequest extends Request {
  authUser?: User;
  authSessionId?: string;
}

export const STAFF_ROLES_KEY = 'mulika_staff_roles';
export const RequireStaffRoles = (...roles: StaffRole[]) =>
  SetMetadata(STAFF_ROLES_KEY, roles);

@Injectable()
export class UserAuthGuard implements CanActivate {
  constructor(protected readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<AuthenticatedUserRequest>();
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new UnauthorizedException('Missing Bearer session token.');
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException('Empty Bearer session token.');
    }

    const tokenHash = sha256Hex(token);
    const session = await this.prisma.userSession.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (
      !session ||
      session.revokedAt ||
      session.expiresAt.getTime() < Date.now()
    ) {
      throw new UnauthorizedException('Session expired or revoked.');
    }

    if (session.user.disabled) {
      throw new ForbiddenException('Account has been disabled by an administrator.');
    }

    req.authUser = session.user;
    req.authSessionId = session.id;
    return true;
  }
}

@Injectable()
export class AdminAuthGuard extends UserAuthGuard {
  constructor(
    prisma: PrismaService,
    private readonly reflector: Reflector,
  ) {
    super(prisma);
  }

  override async canActivate(context: ExecutionContext): Promise<boolean> {
    await super.canActivate(context);
    const req = context.switchToHttp().getRequest<AuthenticatedUserRequest>();
    const user = req.authUser;
    if (!user || user.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Administrator privileges required.');
    }

    const effectiveStaffRole: StaffRole = user.staffRole ?? StaffRole.SUPER_ADMIN;
    const requiredRoles = this.reflector.getAllAndOverride<StaffRole[]>(
      STAFF_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (requiredRoles && requiredRoles.length > 0) {
      if (!requiredRoles.includes(effectiveStaffRole)) {
        throw new ForbiddenException(
          `Role ${effectiveStaffRole} is not authorized for this action (requires: ${requiredRoles.join(', ')}).`,
        );
      }
    }
    return true;
  }
}

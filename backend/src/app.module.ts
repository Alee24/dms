import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter';
import { RateLimitGuard } from './common/guards/rate-limit.guard';
import { StructuredLoggerService } from './common/logger/structured-logger.service';
import { AdminModule } from './modules/admin/admin.module';
import { AuthModule } from './modules/auth/auth.module';
import { AuthFutureModule } from './modules/auth-future/auth-future.module';
import { BillingModule } from './modules/billing/billing.module';
import { EnrollmentModule } from './modules/enrollment/enrollment.module';
import { EnterpriseOpsModule } from './modules/enterprise-ops/enterprise-ops.module';
import { HealthModule } from './modules/health/health.module';
import { PortalModule } from './modules/portal/portal.module';
import { SyncModule } from './modules/sync/sync.module';
import { PrismaModule } from './prisma/prisma.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    PrismaModule,
    HealthModule,
    AuthModule,
    BillingModule,
    AdminModule,
    EnterpriseOpsModule,
    EnrollmentModule,
    SyncModule,
    PortalModule,
    AuthFutureModule,
  ],
  providers: [
    StructuredLoggerService,
    {
      provide: APP_FILTER,
      useClass: GlobalHttpExceptionFilter,
    },
    {
      provide: APP_GUARD,
      useClass: RateLimitGuard,
    },
  ],
})
export class AppModule {}

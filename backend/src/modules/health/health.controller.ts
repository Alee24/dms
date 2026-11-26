import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { PrismaService } from '../../prisma/prisma.service';
import { BackendFeatures } from '../../config/app-features';

@ApiTags('Health')
@Controller('api/v1/health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  @ApiOperation({ summary: 'Service and database health check' })
  async check() {
    let database = 'unavailable';
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      database = 'ok';
    } catch {
      database = 'error';
    }

    return {
      service: 'dms-backend',
      product: 'DMS — Dead Man Switch',
      vendor: 'KK Dynamic Enterprise Solutions Ltd.',
      status: database === 'ok' ? 'ok' : 'degraded',
      database,
      capabilities: {
        locationSyncEnabled: BackendFeatures.locationSyncEnabled,
        internetRemoteControl: BackendFeatures.internetRemoteControl,
        authenticationEnabled: BackendFeatures.authenticationEnabled,
      },
      timestamp: new Date().toISOString(),
    };
  }
}

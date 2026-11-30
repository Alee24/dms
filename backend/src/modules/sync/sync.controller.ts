import { Body, Controller, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import {
  AuthenticatedDeviceRequest,
  DeviceAuthGuard,
} from '../../common/guards/device-auth.guard';
import { RateLimit } from '../../common/guards/rate-limit.guard';
import {
  SyncIncidentDto,
  SyncLocationsBatchDto,
  SyncPhotosBatchDto,
  SyncRecordingsBatchDto,
  SyncSecurityEventsBatchDto,
  SyncStatusDto,
} from './sync.dto';
import { SyncService } from './sync.service';

@ApiTags('Recovery Synchronization')
@ApiBearerAuth()
@UseGuards(DeviceAuthGuard)
@Controller('api/v1/sync')
export class SyncController {
  constructor(private readonly syncService: SyncService) {}

  @Post('locations')
  @RateLimit(60, 60_000)
  @ApiOperation({
    summary:
      'Idempotent batch upload of authorized recovery GPS coordinates (one-way acknowledgement only)',
  })
  syncLocations(
    @Body() dto: SyncLocationsBatchDto,
    @Req() req: AuthenticatedDeviceRequest,
  ) {
    return this.syncService.ingestLocationBatch(req.authenticatedDevice.id, dto);
  }

  @Post('status')
  @RateLimit(60, 60_000)
  @ApiOperation({ summary: 'Upload device battery, connectivity, and protection status' })
  syncStatus(
    @Body() dto: SyncStatusDto,
    @Req() req: AuthenticatedDeviceRequest,
  ) {
    return this.syncService.ingestStatus(req.authenticatedDevice.id, dto);
  }

  @Post('incidents')
  @RateLimit(30, 60_000)
  @ApiOperation({ summary: 'Synchronize recovery incident lifecycle state' })
  syncIncident(
    @Body() dto: SyncIncidentDto,
    @Req() req: AuthenticatedDeviceRequest,
  ) {
    return this.syncService.upsertIncident(req.authenticatedDevice.id, dto);
  }

  @Post('security-events')
  @RateLimit(60, 60_000)
  @ApiOperation({
    summary:
      'Idempotent batch upload of sanitized device security events (never accepts SMS secrets or personal message text)',
  })
  syncSecurityEvents(
    @Body() dto: SyncSecurityEventsBatchDto,
    @Req() req: AuthenticatedDeviceRequest,
  ) {
    return this.syncService.ingestSecurityEventsBatch(req.authenticatedDevice.id, dto);
  }

  @Post('photos')
  @RateLimit(30, 60_000)
  @ApiOperation({
    summary:
      'Idempotent batch upload of front-camera recovery photos captured exclusively during active Alert Mode',
  })
  syncPhotos(
    @Body() dto: SyncPhotosBatchDto,
    @Req() req: AuthenticatedDeviceRequest,
  ) {
    return this.syncService.ingestPhotosBatch(req.authenticatedDevice.id, dto);
  }

  @Post('recordings')
  @RateLimit(20, 60_000)
  @ApiOperation({
    summary:
      'Idempotent batch upload of ambient audio recordings captured exclusively from triggered phones in active Alert Mode',
  })
  syncRecordings(
    @Body() dto: SyncRecordingsBatchDto,
    @Req() req: AuthenticatedDeviceRequest,
  ) {
    return this.syncService.ingestRecordingsBatch(req.authenticatedDevice.id, dto);
  }
}

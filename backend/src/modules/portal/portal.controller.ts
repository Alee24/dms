import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import {
  AuthenticatedPortalRequest,
  PortalAuthGuard,
} from '../../common/guards/portal-auth.guard';
import { RateLimit } from '../../common/guards/rate-limit.guard';
import { LocationQueryDto, PortalLoginDto } from './portal.dto';
import { PortalService } from './portal.service';

@ApiTags('Read-Only Recovery Portal')
@Controller('api/v1/portal')
export class PortalController {
  constructor(private readonly portalService: PortalService) {}

  @Post('auth/login')
  @RateLimit(10, 60_000)
  @ApiOperation({
    summary:
      'Authenticate into the read-only recovery portal using device ID + owner-held recovery credential',
  })
  login(@Body() dto: PortalLoginDto, @Req() req: Request) {
    return this.portalService.authenticate(
      dto,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Post('auth/logout')
  @UseGuards(PortalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Terminate active read-only recovery portal session' })
  logout(@Req() req: AuthenticatedPortalRequest) {
    return this.portalService.logout(
      req.portalSession.sessionId,
      req.portalSession.deviceId,
      req.ip,
    );
  }

  @Get('device')
  @UseGuards(PortalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Read device overview, last known location, and incident status' })
  getDevice(@Req() req: AuthenticatedPortalRequest) {
    return this.portalService.getDeviceOverview(req.portalSession.deviceId);
  }

  @Get('locations')
  @UseGuards(PortalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Read filtered location history for the authenticated device' })
  getLocations(
    @Query() query: LocationQueryDto,
    @Req() req: AuthenticatedPortalRequest,
  ) {
    return this.portalService.getLocations(req.portalSession.deviceId, query);
  }

  @Get('incidents')
  @UseGuards(PortalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List historical recovery incidents for the authenticated device' })
  getIncidents(@Req() req: AuthenticatedPortalRequest) {
    return this.portalService.getIncidents(req.portalSession.deviceId);
  }

  @Get('photos')
  @UseGuards(PortalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List front-camera recovery photos captured during active Alert Mode' })
  getPhotos(
    @Query('limit') limit: string | undefined,
    @Req() req: AuthenticatedPortalRequest,
  ) {
    const parsedLimit = Math.min(50, Math.max(1, Number(limit) || 24));
    return this.portalService.getPhotos(req.portalSession.deviceId, parsedLimit);
  }

  @Get('recordings')
  @UseGuards(PortalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List ambient audio recordings captured during active Alert Mode' })
  getRecordings(
    @Query('limit') limit: string | undefined,
    @Req() req: AuthenticatedPortalRequest,
  ) {
    const parsedLimit = Math.min(50, Math.max(1, Number(limit) || 24));
    return this.portalService.getRecordings(req.portalSession.deviceId, parsedLimit);
  }

  @Get('incidents/:incidentId/report')
  @UseGuards(PortalAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Download structured JSON or CSV recovery incident report' })
  async getIncidentReport(
    @Param('incidentId') incidentId: string,
    @Query('format') format: string | undefined,
    @Req() req: AuthenticatedPortalRequest,
    @Res() res: Response,
  ) {
    const report = await this.portalService.getIncidentReport(
      req.portalSession.deviceId,
      incidentId,
    );

    if (format === 'csv') {
      const header =
        'recorded_at,uploaded_at,latitude,longitude,accuracy_meters,provider,battery_percent,connectivity_status\n';
      const rows = report.locations
        .map((l) =>
          [
            l.recordedAt,
            l.uploadedAt,
            l.latitude,
            l.longitude,
            l.accuracyMeters,
            l.provider,
            l.batteryPercent ?? '',
            l.connectivityStatus ?? '',
          ].join(','),
        )
        .join('\n');
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="dms-incident-${incidentId}.csv"`,
      );
      res.send(header + rows + '\n');
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="dms-incident-${incidentId}.json"`,
    );
    res.json(report);
  }
}

import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { StaffRole } from '@prisma/client';
import {
  AdminAuthGuard,
  AuthenticatedUserRequest,
  RequireStaffRoles,
} from '../../common/guards/user-auth.guard';
import {
  AdminEnrollDeviceDto,
  CreateLocationAuthDto,
  CreateStaffDto,
  UpdateIncidentCaseDto,
  UpdateStaffRoleDto,
  UpdateSystemSettingsDto,
} from './enterprise-ops.dto';
import { EnterpriseOpsService } from './enterprise-ops.service';

@ApiTags('Enterprise Operations, Registry, Map, RBAC, Reports & Health')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('api/v1/admin')
export class EnterpriseOpsController {
  constructor(private readonly ops: EnterpriseOpsService) {}

  @Get('dashboard')
  @ApiOperation({ summary: 'Real database-computed dashboard metrics, trends, device health & system health.' })
  dashboard(@Req() req: AuthenticatedUserRequest, @Query('days') days?: string) {
    return this.ops.getDashboard(req.authUser!, Number(days) || 7);
  }

  @Get('devices')
  @ApiOperation({ summary: 'Paginated (10-row), searchable, sortable device registry.' })
  listDevices(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('androidVersion') androidVersion?: string,
    @Query('sortBy') sortBy?: string,
    @Query('sortDir') sortDir?: string,
    @Query('page') page?: string,
    @Query('pageSize') pageSize?: string,
  ) {
    return this.ops.listDevices({
      search,
      status,
      androidVersion,
      sortBy,
      sortDir,
      page: Number(page) || 1,
      pageSize: Number(pageSize) || 10,
    });
  }

  @Post('devices/enroll')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN, StaffRole.SUPPORT_OFFICER)
  @ApiOperation({ summary: 'Enroll a device with explicit legitimate-owner authorization.' })
  enrollDevice(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: AdminEnrollDeviceDto,
  ) {
    return this.ops.enrollDeviceByAdmin(req.authUser!, dto, req.ip);
  }

  @Get('devices/:id')
  @ApiOperation({ summary: 'Full device details, capability report, incidents, sync history & authorized locations.' })
  deviceDetails(@Req() req: AuthenticatedUserRequest, @Param('id') id: string) {
    return this.ops.getDeviceDetails(req.authUser!, id, req.ip);
  }

  @Get('incidents')
  @ApiOperation({ summary: 'List recovery incidents with timestamps, duration, and execution outcomes.' })
  listIncidents(
    @Query('status') status?: string,
    @Query('search') search?: string,
  ) {
    return this.ops.listIncidents(status, search);
  }

  @Patch('incidents/:id/case')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN, StaffRole.SUPPORT_OFFICER)
  @ApiOperation({ summary: 'Update administrative case notes/closure (never remotely deactivates a device).' })
  updateIncidentCase(
    @Req() req: AuthenticatedUserRequest,
    @Param('id') id: string,
    @Body() dto: UpdateIncidentCaseDto,
  ) {
    return this.ops.updateIncidentCase(req.authUser!, id, dto, req.ip);
  }

  @Get('locations')
  @ApiOperation({ summary: 'Searchable location history with strict case-based staff authorization.' })
  listLocations(
    @Req() req: AuthenticatedUserRequest,
    @Query('deviceId') deviceId?: string,
    @Query('incidentId') incidentId?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Query('search') search?: string,
  ) {
    return this.ops.listLocations(
      req.authUser!,
      { deviceId, incidentId, from, to, search },
      req.ip,
    );
  }

  @Get('location-authorizations')
  @ApiOperation({ summary: 'List explicit case-based staff location authorizations.' })
  listLocationAuthorizations() {
    return this.ops.listLocationAuthorizations();
  }

  @Post('location-authorizations')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Grant explicit case-based authorization for precise device location access.' })
  createLocationAuthorization(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: CreateLocationAuthDto,
  ) {
    return this.ops.createLocationAuthorization(req.authUser!, dto, req.ip);
  }

  @Delete('location-authorizations/:id')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Revoke a case-based location authorization.' })
  revokeLocationAuthorization(
    @Req() req: AuthenticatedUserRequest,
    @Param('id') id: string,
  ) {
    return this.ops.revokeLocationAuthorization(req.authUser!, id, req.ip);
  }

  @Get('security-events')
  @ApiOperation({ summary: 'List sanitized device security events (no SMS secrets or personal SMS contents).' })
  listSecurityEvents(
    @Query('category') category?: string,
    @Query('deviceId') deviceId?: string,
    @Query('search') search?: string,
  ) {
    return this.ops.listSecurityEvents({ category, deviceId, search });
  }

  @Get('sync-monitoring')
  @ApiOperation({ summary: 'Synchronization monitoring: accepted batches, duplicates, failures, latency.' })
  syncMonitoring() {
    return this.ops.getSyncMonitoring();
  }

  @Get('reports/:type')
  @ApiOperation({ summary: 'Generate authorized report payload for PDF/Excel/CSV export (audit logged).' })
  report(
    @Req() req: AuthenticatedUserRequest,
    @Param('type') type: string,
  ) {
    return this.ops.generateReportData(req.authUser!, type, req.ip);
  }

  @Get('staff')
  @ApiOperation({ summary: 'List platform administrators, support officers, and auditors.' })
  listStaff() {
    return this.ops.listStaff();
  }

  @Post('staff')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Create a staff account (Super Administrator, Support Officer, or Auditor).' })
  createStaff(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: CreateStaffDto,
  ) {
    return this.ops.createStaff(req.authUser!, dto, req.ip);
  }

  @Patch('staff/:id/role')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update a staff account role or active state.' })
  updateStaffRole(
    @Req() req: AuthenticatedUserRequest,
    @Param('id') id: string,
    @Body() dto: UpdateStaffRoleDto,
  ) {
    return this.ops.updateStaffRole(req.authUser!, id, dto, req.ip);
  }

  @Get('roles')
  @ApiOperation({ summary: 'List RBAC roles and normalized permissions.' })
  listRoles() {
    return this.ops.listRoles();
  }

  @Get('audit-logs')
  @ApiOperation({ summary: 'Read immutable security & administrative audit log.' })
  listAuditLogs(@Query('action') action?: string) {
    return this.ops.listAuditLogs(action);
  }

  @Get('system-health')
  @ApiOperation({ summary: 'Real API, PostgreSQL connectivity, storage, memory, sync & backup telemetry.' })
  systemHealth() {
    return this.ops.getSystemHealth();
  }

  @Get('settings/system')
  @ApiOperation({ summary: 'Read system branding, retention, map, and API security settings.' })
  getSystemSettings() {
    return this.ops.getOrCreateSystemSettings();
  }

  @Patch('settings/system')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update system branding, retention, map, and API security settings.' })
  updateSystemSettings(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: UpdateSystemSettingsDto,
  ) {
    return this.ops.updateSystemSettings(req.authUser!, dto, req.ip);
  }

  @Post('settings/purge-retention')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Execute data retention purge for expired locations and security events.' })
  purgeRetention(@Req() req: AuthenticatedUserRequest) {
    return this.ops.runRetentionPurge(req.authUser!, req.ip);
  }
}

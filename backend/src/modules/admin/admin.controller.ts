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
  AdminCreateUserDto,
  BulkGrantLifetimeDto,
  CreateCouponDto,
  GrantTrialDto,
  RejectPaymentDto,
  TestMpesaStkDto,
  UpdateBillingSettingsDto,
  UpdateLicenseDto,
} from './admin.dto';
import { AdminService } from './admin.service';

@ApiTags('Administrator Management Console')
@ApiBearerAuth()
@UseGuards(AdminAuthGuard)
@Controller('api/v1/admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Return dashboard KPIs: users, trials, payments, alerts, devices & revenue.' })
  overview() {
    return this.adminService.getOverview();
  }

  @Get('users')
  @ApiOperation({ summary: 'List enrolled users, phone numbers, licenses, devices, and alert counts.' })
  listUsers(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    return this.adminService.listUsers(search, status);
  }

  @Post('users')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN, StaffRole.SUPPORT_OFFICER)
  @ApiOperation({ summary: 'Create a user directly from the admin dashboard.' })
  createUser(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: AdminCreateUserDto,
  ) {
    return this.adminService.createUser(req.authUser!, dto, req.ip);
  }

  @Patch('users/:id/trial')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN, StaffRole.SUPPORT_OFFICER)
  @ApiOperation({ summary: 'Grant a trial (e.g. 30 days) or revoke a user trial.' })
  grantTrial(
    @Req() req: AuthenticatedUserRequest,
    @Param('id') id: string,
    @Body() dto: GrantTrialDto,
  ) {
    return this.adminService.grantOrRevokeTrial(req.authUser!, id, dto, req.ip);
  }

  @Patch('users/:id/license')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN, StaffRole.SUPPORT_OFFICER)
  @ApiOperation({ summary: 'Update a user license status (PAID_LIFETIME, UNPAID, SUSPENDED).' })
  updateLicense(
    @Req() req: AuthenticatedUserRequest,
    @Param('id') id: string,
    @Body() dto: UpdateLicenseDto,
  ) {
    return this.adminService.updateUserLicense(req.authUser!, id, dto, req.ip);
  }

  @Get('payments')
  @ApiOperation({ summary: 'List all M-Pesa and direct transfer payment submissions.' })
  listPayments(@Query('status') status?: string) {
    return this.adminService.listPayments(status);
  }

  @Post('payments/:id/approve')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN, StaffRole.SUPPORT_OFFICER)
  @ApiOperation({ summary: 'Approve a pending payment and activate lifetime license.' })
  approvePayment(
    @Req() req: AuthenticatedUserRequest,
    @Param('id') id: string,
  ) {
    return this.adminService.approvePayment(req.authUser!, id, req.ip);
  }

  @Post('payments/:id/reject')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN, StaffRole.SUPPORT_OFFICER)
  @ApiOperation({ summary: 'Reject a pending payment submission.' })
  rejectPayment(
    @Req() req: AuthenticatedUserRequest,
    @Param('id') id: string,
    @Body() dto: RejectPaymentDto,
  ) {
    return this.adminService.rejectPayment(req.authUser!, id, dto, req.ip);
  }

  @Get('alerts')
  @ApiOperation({ summary: 'List all recovery alerts triggered across enrolled users and devices.' })
  listAlerts() {
    return this.adminService.listAlerts();
  }

  @Get('settings/billing')
  @ApiOperation({ summary: 'Read current one-time fee, trial duration, M-Pesa & bank transfer settings.' })
  getBillingSettings(@Req() req: AuthenticatedUserRequest) {
    return this.adminService.getBillingSettings(req.authUser!);
  }

  @Patch('settings/billing')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Update one-time fee (KES/USD), trial duration, and Safaricom M-Pesa Daraja API settings.' })
  updateBillingSettings(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: UpdateBillingSettingsDto,
  ) {
    return this.adminService.updateBillingSettings(req.authUser!, dto, req.ip);
  }

  @Post('settings/mpesa/test')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Test live OAuth authentication against Safaricom M-Pesa Daraja API.' })
  testMpesaConnection() {
    return this.adminService.testMpesaConnection();
  }

  @Post('settings/mpesa/test-stk')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Send a live test M-Pesa STK Push prompt (default KES 1) to verify end-to-end payment delivery.' })
  testMpesaStkPush(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: TestMpesaStkDto,
  ) {
    return this.adminService.testMpesaStkPush(req.authUser!, dto, req.ip);
  }

  @Get('settings/mpesa/test-status/:checkoutRequestId')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Query live Safaricom Daraja STK Push status for an admin test prompt.' })
  queryTestMpesaStkStatus(@Param('checkoutRequestId') checkoutRequestId: string) {
    return this.adminService.queryTestMpesaStkStatus(checkoutRequestId);
  }

  @Post('users/grant-lifetime-bulk')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN, StaffRole.SUPPORT_OFFICER)
  @ApiOperation({ summary: 'Grant free lifetime access to one or any number of users by ID, email, or phone.' })
  grantLifetimeBulk(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: BulkGrantLifetimeDto,
  ) {
    return this.adminService.grantLifetimeBulk(req.authUser!, dto, req.ip);
  }

  @Get('coupons')
  @ApiOperation({ summary: 'List all coupon codes and redemption usage.' })
  listCoupons() {
    return this.adminService.listCoupons();
  }

  @Post('coupons')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN, StaffRole.SUPPORT_OFFICER)
  @ApiOperation({ summary: 'Create a free lifetime or trial coupon code for mobile app redemption.' })
  createCoupon(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: CreateCouponDto,
  ) {
    return this.adminService.createCoupon(req.authUser!, dto, req.ip);
  }

  @Patch('coupons/:id/toggle')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN, StaffRole.SUPPORT_OFFICER)
  @ApiOperation({ summary: 'Toggle a coupon code active or inactive.' })
  toggleCoupon(
    @Req() req: AuthenticatedUserRequest,
    @Param('id') id: string,
  ) {
    return this.adminService.toggleCoupon(req.authUser!, id, req.ip);
  }

  @Delete('coupons/:id')
  @RequireStaffRoles(StaffRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Delete a coupon code.' })
  deleteCoupon(
    @Req() req: AuthenticatedUserRequest,
    @Param('id') id: string,
  ) {
    return this.adminService.deleteCoupon(req.authUser!, id, req.ip);
  }

  @Get('devices/:deviceId/photos')
  @ApiOperation({ summary: 'List front-camera recovery photos captured during active Alert Mode for a device.' })
  listDevicePhotos(@Param('deviceId') deviceId: string) {
    return this.adminService.listDevicePhotos(deviceId);
  }

  @Get('devices/:deviceId/recordings')
  @ApiOperation({ summary: 'List ambient audio recordings captured during active Alert Mode for a device.' })
  listDeviceRecordings(@Param('deviceId') deviceId: string) {
    return this.adminService.listDeviceRecordings(deviceId);
  }

  @Get('evidence')
  @ApiOperation({ summary: 'Unified feed of all captured recovery photos, audio recordings, and triggered alarm locations.' })
  listAllEvidence(
    @Query('deviceId') deviceId?: string,
    @Query('search') search?: string,
  ) {
    return this.adminService.listAllEvidence(deviceId, search);
  }
}

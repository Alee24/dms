import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  AuthenticatedUserRequest,
  UserAuthGuard,
} from '../../common/guards/user-auth.guard';
import { RateLimit } from '../../common/guards/rate-limit.guard';
import {
  DeleteAccountDto,
  LinkDeviceDto,
  LoginUserDto,
  RegisterUserDto,
  RequestTrialDto,
  VerifyPasswordDto,
  VerifyTotpDto,
} from './auth.dto';
import { AuthService } from './auth.service';

@ApiTags('User Authentication & Licensing')
@Controller('api/v1/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  @ApiOperation({ summary: 'Register a new Mulika Mwizi user account (optionally requesting a trial).' })
  register(@Body() dto: RegisterUserDto, @Req() req: Request) {
    return this.authService.register(
      dto,
      req.ip,
      req.headers['user-agent']?.toString(),
    );
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Sign in with email or phone number and password.' })
  login(@Body() dto: LoginUserDto, @Req() req: Request) {
    return this.authService.login(
      dto,
      req.ip,
      req.headers['user-agent']?.toString(),
    );
  }

  @Post('logout')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke the active user session.' })
  logout(@Req() req: AuthenticatedUserRequest) {
    return this.authService.logout(req.authSessionId!);
  }

  @Get('me')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Return current user profile, license/trial status, linked devices, and payments.' })
  me(@Req() req: AuthenticatedUserRequest) {
    return this.authService.getMe(req.authUser!);
  }

  @Get('my-photos')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({
    summary:
      'Return all Alert Mode recovery photos captured across the signed-in user’s linked devices.',
  })
  myPhotos(
    @Req() req: AuthenticatedUserRequest,
    @Query('limit') limit?: string,
  ) {
    return this.authService.listMyPhotos(
      req.authUser!,
      limit ? Number(limit) : 40,
    );
  }

  @Post('request-trial')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request a free trial period for administrator approval.' })
  requestTrial(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: RequestTrialDto,
  ) {
    return this.authService.requestTrial(req.authUser!, dto, req.ip);
  }

  @Post('link-device')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Associate an Android device with the signed-in user account.' })
  linkDevice(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: LinkDeviceDto,
  ) {
    return this.authService.linkDevice(req.authUser!, dto);
  }

  @Post('mfa/setup')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Generate a TOTP MFA secret and otpauth URI for authenticator apps.' })
  setupMfa(@Req() req: AuthenticatedUserRequest) {
    return this.authService.setupMfa(req.authUser!);
  }

  @Post('mfa/enable')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify TOTP code and enable multifactor authentication.' })
  enableMfa(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: VerifyTotpDto,
  ) {
    return this.authService.enableMfa(req.authUser!, dto.code);
  }

  @Post('mfa/disable')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Disable multifactor authentication after verifying current TOTP code.' })
  disableMfa(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: VerifyTotpDto,
  ) {
    return this.authService.disableMfa(req.authUser!, dto.code);
  }

  @Get('sessions')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List active sessions for the current account.' })
  listSessions(@Req() req: AuthenticatedUserRequest) {
    return this.authService.listSessions(req.authUser!, req.authSessionId);
  }

  @Delete('sessions/:id')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Revoke a specific active session.' })
  revokeSession(
    @Req() req: AuthenticatedUserRequest,
    @Param('id') id: string,
  ) {
    return this.authService.revokeSession(req.authUser!, id);
  }

  @Post('verify-password')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify the signed-in user password before disarming Live Mode.' })
  verifyPassword(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: VerifyPasswordDto,
  ) {
    return this.authService.verifyCurrentPassword(req.authUser!, dto.password);
  }

  @Post('delete-account')
  @RateLimit(5, 60_000)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary:
      'Permanently delete a DMS Mulika Mwizi user account and associated device recovery data after verifying email and password.',
  })
  deleteAccount(@Body() dto: DeleteAccountDto, @Req() req: Request) {
    return this.authService.selfDeleteAccount(dto.email, dto.password, req.ip);
  }
}

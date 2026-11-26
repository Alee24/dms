import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  AuthenticatedUserRequest,
  UserAuthGuard,
} from '../../common/guards/user-auth.guard';
import {
  LinkDeviceDto,
  LoginUserDto,
  RegisterUserDto,
  RequestTrialDto,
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
}

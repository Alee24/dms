import {
  Body,
  Controller,
  Delete,
  Param,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import {
  AuthenticatedDeviceRequest,
  DeviceAuthGuard,
} from '../../common/guards/device-auth.guard';
import { RateLimit } from '../../common/guards/rate-limit.guard';
import {
  EnrollDeviceDto,
  RotateCredentialDto,
  UpdateConsentDto,
} from './enrollment.dto';
import { EnrollmentService } from './enrollment.service';

@ApiTags('Device Enrollment')
@Controller('api/v1/devices')
export class EnrollmentController {
  constructor(private readonly enrollmentService: EnrollmentService) {}

  @Post('enroll')
  @RateLimit(10, 60_000)
  @ApiOperation({
    summary: 'Enroll a DMS Android device without user account registration',
  })
  enroll(@Body() dto: EnrollDeviceDto, @Req() req: Request) {
    return this.enrollmentService.enrollDevice(dto, req.ip);
  }

  @Post(':deviceId/credentials/rotate')
  @UseGuards(DeviceAuthGuard)
  @RateLimit(10, 60_000)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Rotate device sync secret and/or portal credential' })
  rotate(
    @Param('deviceId') _deviceId: string,
    @Body() dto: RotateCredentialDto,
    @Req() req: AuthenticatedDeviceRequest,
  ) {
    return this.enrollmentService.rotateCredentials(
      req.authenticatedDevice.id,
      req.authenticatedDevice.appDeviceId,
      dto,
      req.ip,
    );
  }

  @Post(':deviceId/consent')
  @UseGuards(DeviceAuthGuard)
  @RateLimit(20, 60_000)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Record or withdraw device-owner privacy consent' })
  consent(
    @Param('deviceId') _deviceId: string,
    @Body() dto: UpdateConsentDto,
    @Req() req: AuthenticatedDeviceRequest,
  ) {
    return this.enrollmentService.recordConsent(
      req.authenticatedDevice.id,
      req.authenticatedDevice.appDeviceId,
      dto,
      req.ip,
    );
  }

  @Delete(':deviceId/unenroll')
  @UseGuards(DeviceAuthGuard)
  @RateLimit(10, 60_000)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Unenroll device and optionally purge synced records' })
  unenroll(
    @Param('deviceId') _deviceId: string,
    @Query('purge') purge: string | undefined,
    @Req() req: AuthenticatedDeviceRequest,
  ) {
    return this.enrollmentService.unenrollDevice(
      req.authenticatedDevice.id,
      req.authenticatedDevice.appDeviceId,
      purge !== 'false',
      req.ip,
    );
  }
}

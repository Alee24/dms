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
import {
  AuthenticatedUserRequest,
  UserAuthGuard,
} from '../../common/guards/user-auth.guard';
import { InitiateMpesaStkDto, SubmitManualPaymentDto } from './billing.dto';
import { BillingService } from './billing.service';

@ApiTags('Billing, One-Time Fee & M-Pesa')
@Controller('api/v1/billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('config')
  @ApiOperation({ summary: 'Return current one-time fee (KES & USD), trial days, and M-Pesa/transfer instructions.' })
  getConfig() {
    return this.billingService.getPublicBillingConfig();
  }

  @Post('mpesa/stk-push')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Initiate Safaricom M-Pesa STK Push for Kenyan users.' })
  initiateStk(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: InitiateMpesaStkDto,
  ) {
    return this.billingService.initiateMpesaStkPush(req.authUser!, dto);
  }

  @Post('mpesa/callback')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Safaricom Daraja STK Push webhook callback.' })
  mpesaCallback(@Body() body: Record<string, unknown>) {
    return this.billingService.handleMpesaCallback(body);
  }

  @Post('manual-payment')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit M-Pesa confirmation code or direct money transfer reference for verification.' })
  submitManual(
    @Req() req: AuthenticatedUserRequest,
    @Body() dto: SubmitManualPaymentDto,
  ) {
    return this.billingService.submitManualPayment(req.authUser!, dto, req.ip);
  }

  @Get('my-payments')
  @UseGuards(UserAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List current user payment submissions and confirmations.' })
  myPayments(@Req() req: AuthenticatedUserRequest) {
    return this.billingService.getMyPayments(req.authUser!);
  }
}

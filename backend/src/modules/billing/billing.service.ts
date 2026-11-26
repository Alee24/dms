import {
  BadRequestException,
  Injectable,
  Logger,
} from '@nestjs/common';
import {
  ActorType,
  LicenseStatus,
  PaymentMethod,
  PaymentStatus,
  User,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { serializeUser } from '../auth/auth.service';
import { InitiateMpesaStkDto, SubmitManualPaymentDto } from './billing.dto';

function formatKenyaMsisdn(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('0') && digits.length === 10) {
    return `254${digits.slice(1)}`;
  }
  if (digits.startsWith('7') && digits.length === 9) {
    return `254${digits}`;
  }
  if (digits.startsWith('1') && digits.length === 9) {
    return `254${digits}`;
  }
  if (digits.startsWith('254') && digits.length === 12) {
    return digits;
  }
  throw new BadRequestException(
    'Enter a valid Kenyan M-Pesa phone number (e.g. 0712345678 or 254712345678).',
  );
}

function mpesaTimestamp(): string {
  const d = new Date();
  const pad = (n: number) => n.toString().padStart(2, '0');
  return (
    d.getFullYear().toString() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}

@Injectable()
export class BillingService {
  private readonly logger = new Logger(BillingService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getOrCreateBillingSettings() {
    return this.prisma.billingSettings.upsert({
      where: { id: 'default' },
      update: {},
      create: {
        id: 'default',
        feeKes: Number(process.env.DEFAULT_FEE_KES ?? 100),
        feeUsd: Number(process.env.DEFAULT_FEE_USD ?? 1),
        defaultTrialDays: Number(process.env.DEFAULT_TRIAL_DAYS ?? 30),
        mpesaPaybill: process.env.MPESA_SHORTCODE ?? '',
        mpesaAccountName: 'MULIKA MWIZI',
      },
    });
  }

  async getPublicBillingConfig() {
    const cfg = await this.getOrCreateBillingSettings();
    const stkConfigured = Boolean(
      process.env.MPESA_CONSUMER_KEY &&
        process.env.MPESA_CONSUMER_SECRET &&
        process.env.MPESA_SHORTCODE &&
        process.env.MPESA_PASSKEY,
    );

    return {
      feeKes: cfg.feeKes,
      feeUsd: cfg.feeUsd,
      defaultTrialDays: cfg.defaultTrialDays,
      mpesaStkConfigured: stkConfigured,
      mpesaPaybill: cfg.mpesaPaybill || process.env.MPESA_SHORTCODE || '',
      mpesaAccountName: cfg.mpesaAccountName,
      mpesaInstructions: cfg.mpesaInstructions,
      bankTransferInstructions: cfg.bankTransferInstructions,
      usdPaymentLink: cfg.usdPaymentLink,
    };
  }

  async initiateMpesaStkPush(user: User, dto: InitiateMpesaStkDto) {
    const cfg = await this.getOrCreateBillingSettings();
    const amount = Math.max(1, Math.round(cfg.feeKes));
    const msisdn = formatKenyaMsisdn(dto.phoneNumber);

    const consumerKey = process.env.MPESA_CONSUMER_KEY?.trim();
    const consumerSecret = process.env.MPESA_CONSUMER_SECRET?.trim();
    const shortcode = (process.env.MPESA_SHORTCODE || cfg.mpesaPaybill).trim();
    const passkey = process.env.MPESA_PASSKEY?.trim();
    const callbackUrl =
      process.env.MPESA_CALLBACK_URL?.trim() ||
      `https://${process.env.APP_DOMAIN || 'mulika.kkdes.co.ke'}/api/v1/billing/mpesa/callback`;

    if (!consumerKey || !consumerSecret || !shortcode || !passkey) {
      return {
        stkSent: false,
        mode: 'MANUAL_FALLBACK',
        amount,
        currency: 'KES',
        mpesaPaybill: shortcode,
        mpesaAccountName: cfg.mpesaAccountName,
        message:
          'Automated M-Pesa STK Push credentials are not yet configured on this server. Please send KES ' +
          amount +
          ' using the M-Pesa details shown and submit your M-Pesa confirmation code below.',
      };
    }

    const baseUrl =
      (process.env.MPESA_ENV ?? 'production').toLowerCase() === 'sandbox'
        ? 'https://sandbox.safaricom.co.ke'
        : 'https://api.safaricom.co.ke';

    const authBasic = Buffer.from(`${consumerKey}:${consumerSecret}`).toString('base64');
    const tokenRes = await fetch(
      `${baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
      { headers: { Authorization: `Basic ${authBasic}` } },
    );
    if (!tokenRes.ok) {
      throw new BadRequestException(
        'Could not authenticate with Safaricom M-Pesa Daraja API. Check server M-Pesa credentials or use Manual M-Pesa submission.',
      );
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      throw new BadRequestException('Missing M-Pesa OAuth token.');
    }

    const timestamp = mpesaTimestamp();
    const password = Buffer.from(`${shortcode}${passkey}${timestamp}`).toString('base64');
    const txType =
      (process.env.MPESA_TRANSACTION_TYPE ?? 'CustomerPayBillOnline').trim();
    const partyB = (process.env.MPESA_PARTY_B || shortcode).trim();

    const stkBody = {
      BusinessShortCode: shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: txType,
      Amount: amount,
      PartyA: msisdn,
      PartyB: partyB,
      PhoneNumber: msisdn,
      CallBackURL: callbackUrl,
      AccountReference: (cfg.mpesaAccountName || 'MULIKA').slice(0, 12),
      TransactionDesc: 'Mulika Mwizi One-Time License',
    };

    const stkRes = await fetch(`${baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenJson.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(stkBody),
    });

    const stkData = (await stkRes.json()) as {
      MerchantRequestID?: string;
      CheckoutRequestID?: string;
      ResponseCode?: string;
      ResponseDescription?: string;
      CustomerMessage?: string;
      errorMessage?: string;
    };

    if (!stkRes.ok || stkData.ResponseCode !== '0' || !stkData.CheckoutRequestID) {
      throw new BadRequestException(
        stkData.errorMessage ||
          stkData.ResponseDescription ||
          'M-Pesa STK Push request was rejected by Safaricom.',
      );
    }

    const payment = await this.prisma.payment.create({
      data: {
        userId: user.id,
        amount,
        currency: 'KES',
        method: PaymentMethod.MPESA_STK,
        status: PaymentStatus.PENDING,
        payerPhone: `+${msisdn}`,
        checkoutRequestId: stkData.CheckoutRequestID,
        merchantRequestId: stkData.MerchantRequestID,
        notes: stkData.CustomerMessage ?? 'STK Push sent to phone',
      },
    });

    if (user.licenseStatus === LicenseStatus.UNPAID) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { licenseStatus: LicenseStatus.PENDING_PAYMENT },
      });
    }

    return {
      stkSent: true,
      mode: 'STK_PUSH',
      paymentId: payment.id,
      checkoutRequestId: payment.checkoutRequestId,
      amount,
      currency: 'KES',
      message:
        stkData.CustomerMessage ||
        `M-Pesa prompt sent to +${msisdn} for KES ${amount}. Enter your M-Pesa PIN to activate lifetime protection.`,
    };
  }

  async handleMpesaCallback(body: Record<string, unknown>) {
    const stkCallback = (body as { Body?: { stkCallback?: Record<string, unknown> } })
      ?.Body?.stkCallback;
    if (!stkCallback) {
      return { ResultCode: 0, ResultDesc: 'Ignored empty payload' };
    }

    const checkoutRequestId = String(stkCallback.CheckoutRequestID ?? '');
    const resultCode = Number(stkCallback.ResultCode ?? -1);
    const resultDesc = String(stkCallback.ResultDesc ?? '');

    if (!checkoutRequestId) {
      return { ResultCode: 0, ResultDesc: 'No CheckoutRequestID' };
    }

    const payment = await this.prisma.payment.findUnique({
      where: { checkoutRequestId },
    });
    if (!payment) {
      this.logger.warn(`M-Pesa callback for unknown CheckoutRequestID=${checkoutRequestId}`);
      return { ResultCode: 0, ResultDesc: 'Unknown transaction' };
    }

    if (resultCode === 0) {
      let receipt = '';
      const metadataItems = (
        stkCallback.CallbackMetadata as { Item?: Array<{ Name: string; Value?: unknown }> }
      )?.Item;
      if (Array.isArray(metadataItems)) {
        const receiptItem = metadataItems.find((i) => i.Name === 'MpesaReceiptNumber');
        if (receiptItem?.Value) receipt = String(receiptItem.Value);
      }

      await this.prisma.$transaction([
        this.prisma.payment.update({
          where: { id: payment.id },
          data: {
            status: PaymentStatus.COMPLETED,
            transactionRef: receipt || payment.transactionRef,
            notes: resultDesc || 'Confirmed via Safaricom M-Pesa STK callback',
            approvedAt: new Date(),
          },
        }),
        this.prisma.user.update({
          where: { id: payment.userId },
          data: {
            licenseStatus: LicenseStatus.PAID_LIFETIME,
            paidAt: new Date(),
          },
        }),
        this.prisma.auditLog.create({
          data: {
            actorType: ActorType.SYSTEM,
            actorId: payment.userId,
            action: 'MPESA_STK_COMPLETED',
            outcome: 'PAID_LIFETIME',
            details: { paymentId: payment.id, receipt, amount: payment.amount },
          },
        }),
      ]);
    } else {
      await this.prisma.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          notes: resultDesc || `M-Pesa failed (code ${resultCode})`,
        },
      });
    }

    return { ResultCode: 0, ResultDesc: 'Accepted' };
  }

  async submitManualPayment(user: User, dto: SubmitManualPaymentDto, clientIp?: string) {
    const cfg = await this.getOrCreateBillingSettings();
    const expectedAmount = dto.currency === 'USD' ? cfg.feeUsd : cfg.feeKes;
    const amount = dto.amount ?? expectedAmount;

    const payment = await this.prisma.payment.create({
      data: {
        userId: user.id,
        amount,
        currency: dto.currency,
        method: dto.method as PaymentMethod,
        status: PaymentStatus.PENDING,
        payerPhone: dto.payerPhone?.trim() || user.phoneNumber,
        transactionRef: dto.transactionRef.trim().toUpperCase(),
        notes: dto.notes?.trim() || null,
      },
    });

    const updatedUser =
      user.licenseStatus === LicenseStatus.PAID_LIFETIME
        ? user
        : await this.prisma.user.update({
            where: { id: user.id },
            data: { licenseStatus: LicenseStatus.PENDING_PAYMENT },
          });

    await this.prisma.auditLog.create({
      data: {
        actorType: ActorType.USER,
        actorId: user.id,
        action: 'MANUAL_PAYMENT_SUBMITTED',
        outcome: 'PENDING_ADMIN_REVIEW',
        clientIp,
        details: {
          paymentId: payment.id,
          method: dto.method,
          currency: dto.currency,
          amount,
          transactionRef: payment.transactionRef,
        },
      },
    });

    return {
      message:
        'Payment reference submitted! Once verified by an administrator, your lifetime Mulika Mwizi license activates immediately.',
      payment,
      user: serializeUser(updatedUser),
    };
  }

  async getMyPayments(user: User) {
    const payments = await this.prisma.payment.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      take: 25,
    });
    return { payments };
  }
}

import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import {
  ActorType,
  CouponBenefitType,
  LicenseStatus,
  PaymentMethod,
  PaymentStatus,
  User,
} from '@prisma/client';
import { decryptSensitiveField } from '../../common/crypto.util';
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
  // Safaricom Daraja expects East Africa Time (EAT, UTC+3) in YYYYMMDDHHmmss format
  const d = new Date(Date.now() + 3 * 60 * 60 * 1000);
  const pad = (n: number) => n.toString().padStart(2, '0');
  return (
    d.getUTCFullYear().toString() +
    pad(d.getUTCMonth() + 1) +
    pad(d.getUTCDate()) +
    pad(d.getUTCHours()) +
    pad(d.getUTCMinutes()) +
    pad(d.getUTCSeconds())
  );
}

function maskCredential(val: string): string {
  if (!val) return 'missing';
  if (val.length <= 8) return `${val.slice(0, 2)}… (${val.length} chars)`;
  return `${val.slice(0, 4)}…${val.slice(-4)} (${val.length} chars)`;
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

  private safeDecrypt(enc: string | null | undefined): string {
    if (!enc) return '';
    try {
      return decryptSensitiveField(enc).replace(/\s+/g, '');
    } catch {
      return '';
    }
  }

  private async getEffectiveMpesaConfig() {
    const cfg = await this.getOrCreateBillingSettings();
    const consumerKey =
      this.safeDecrypt(cfg.mpesaConsumerKeyEnc) ||
      (process.env.MPESA_CONSUMER_KEY ?? '').replace(/\s+/g, '');
    const consumerSecret =
      this.safeDecrypt(cfg.mpesaConsumerSecretEnc) ||
      (process.env.MPESA_CONSUMER_SECRET ?? '').replace(/\s+/g, '');
    const passkey =
      this.safeDecrypt(cfg.mpesaPasskeyEnc) ||
      (process.env.MPESA_PASSKEY ?? '').replace(/\s+/g, '');
    const shortcode = (
      cfg.mpesaShortcode ||
      cfg.mpesaPaybill ||
      process.env.MPESA_SHORTCODE ||
      ''
    ).replace(/\s+/g, '');
    const partyB = (
      cfg.mpesaPartyB ||
      process.env.MPESA_PARTY_B ||
      shortcode
    ).replace(/\s+/g, '');
    const env = (
      cfg.mpesaEnv ||
      process.env.MPESA_ENV ||
      'production'
    ).toLowerCase() === 'sandbox'
      ? 'sandbox'
      : 'production';
    const transactionType = (
      cfg.mpesaTransactionType ||
      process.env.MPESA_TRANSACTION_TYPE ||
      'CustomerPayBillOnline'
    ).trim();
    const callbackUrl = (
      cfg.mpesaCallbackUrl ||
      process.env.MPESA_CALLBACK_URL ||
      `https://${process.env.APP_DOMAIN || 'mulika.kkdes.co.ke'}/api/v1/billing/mpesa/callback`
    ).trim();
    const baseUrl =
      env === 'sandbox'
        ? 'https://sandbox.safaricom.co.ke'
        : 'https://api.safaricom.co.ke';

    return {
      cfg,
      env,
      baseUrl,
      consumerKey,
      consumerSecret,
      passkey,
      shortcode,
      partyB,
      transactionType,
      callbackUrl,
      configured: Boolean(consumerKey && consumerSecret && shortcode && passkey),
    };
  }

  async getAdminBillingSettings(includeSecrets = false) {
    const eff = await this.getEffectiveMpesaConfig();
    const { cfg } = eff;
    return {
      id: cfg.id,
      feeKes: cfg.feeKes,
      feeUsd: cfg.feeUsd,
      defaultTrialDays: cfg.defaultTrialDays,
      mpesaEnv: eff.env,
      mpesaShortcode: eff.shortcode,
      mpesaPartyB: eff.partyB,
      mpesaTransactionType: eff.transactionType,
      mpesaCallbackUrl: eff.callbackUrl,
      mpesaPaybill: eff.shortcode,
      mpesaAccountName: cfg.mpesaAccountName,
      mpesaInstructions: cfg.mpesaInstructions,
      bankTransferInstructions: cfg.bankTransferInstructions,
      usdPaymentLink: cfg.usdPaymentLink,
      hasConsumerKey: Boolean(eff.consumerKey),
      hasConsumerSecret: Boolean(eff.consumerSecret),
      hasPasskey: Boolean(eff.passkey),
      ...(includeSecrets
        ? {
            mpesaConsumerKey: eff.consumerKey,
            mpesaConsumerSecret: eff.consumerSecret,
            mpesaPasskey: eff.passkey,
          }
        : {}),
      mpesaStkConfigured: eff.configured,
      updatedAt: cfg.updatedAt,
    };
  }

  private async requestDarajaToken(baseUrl: string, key: string, secret: string) {
    const authBasic = Buffer.from(`${key}:${secret}`).toString('base64');
    const res = await fetch(`${baseUrl}/oauth/v1/generate?grant_type=client_credentials`, {
      method: 'GET',
      headers: {
        Authorization: `Basic ${authBasic}`,
        Accept: 'application/json',
        'User-Agent': 'DMS-MulikaMwizi/1.0',
      },
    });
    const bodyText = await res.text();
    let accessToken = '';
    if (res.ok && bodyText) {
      try {
        const parsed = JSON.parse(bodyText) as { access_token?: string };
        accessToken = parsed.access_token ?? '';
      } catch {
        accessToken = '';
      }
    }
    return {
      ok: res.ok && Boolean(accessToken),
      status: res.status,
      bodyText: bodyText.trim(),
      accessToken,
    };
  }

  async testMpesaOAuthConnection() {
    const eff = await this.getEffectiveMpesaConfig();
    if (!eff.consumerKey || !eff.consumerSecret) {
      return {
        ok: false,
        environment: eff.env,
        message: 'Consumer Key and Consumer Secret are required before testing Safaricom connection.',
      };
    }
    const fingerprint = `[Saved Key: ${maskCredential(eff.consumerKey)} | Secret: ${maskCredential(eff.consumerSecret)}]`;
    try {
      const primary = await this.requestDarajaToken(
        eff.baseUrl,
        eff.consumerKey,
        eff.consumerSecret,
      );
      if (primary.ok) {
        return {
          ok: true,
          environment: eff.env,
          shortcode: eff.shortcode,
          passkeyConfigured: Boolean(eff.passkey),
          message: `Connected successfully to Safaricom M-Pesa Daraja (${eff.env.toUpperCase()})! ${fingerprint}${
            eff.passkey && eff.shortcode
              ? ' Ready to send live payment prompts.'
              : ' Please also save Shortcode and Passkey to send payment prompts.'
          }`,
        };
      }

      // Smart diagnostics when Safaricom returns HTTP 400 (often with an empty body):
      // 1. Check if Consumer Key & Consumer Secret were accidentally swapped
      const swapped = await this.requestDarajaToken(
        eff.baseUrl,
        eff.consumerSecret,
        eff.consumerKey,
      ).catch(() => null);
      if (swapped?.ok) {
        return {
          ok: false,
          environment: eff.env,
          message: `Your Consumer Key and Consumer Secret are SWAPPED! Paste the Consumer Key into the Consumer Key box and the Consumer Secret into the Consumer Secret box, then click Save. ${fingerprint}`,
        };
      }

      // 2. Check if credentials belong to the OTHER Safaricom environment (Sandbox vs Production)
      const altEnv = eff.env === 'production' ? 'sandbox' : 'production';
      const altUrl =
        altEnv === 'sandbox'
          ? 'https://sandbox.safaricom.co.ke'
          : 'https://api.safaricom.co.ke';
      const altAttempt = await this.requestDarajaToken(
        altUrl,
        eff.consumerKey,
        eff.consumerSecret,
      ).catch(() => null);
      if (altAttempt?.ok) {
        return {
          ok: false,
          environment: eff.env,
          message: `Environment mismatch! These Consumer Key & Secret work on Safaricom ${altEnv.toUpperCase()}, NOT ${eff.env.toUpperCase()}. Either switch "Safaricom Environment" to ${altEnv === 'sandbox' ? 'Sandbox (Testing)' : 'Production (Live)'} and Save, or paste your approved ${eff.env.toUpperCase()} keys from developer.safaricom.co.ke. ${fingerprint}`,
        };
      }

      const detail = primary.bodyText ? `: ${primary.bodyText.slice(0, 180)}` : '';
      return {
        ok: false,
        environment: eff.env,
        message: `Safaricom Daraja (${eff.env.toUpperCase()}) rejected your Consumer Key / Consumer Secret (HTTP ${primary.status}${detail}). Verify on developer.safaricom.co.ke that you copied the exact ${eff.env.toUpperCase()} app Consumer Key & Secret (not the Passkey or Shortcode) and that your app is Approved/Active with Lipa Na M-Pesa Online enabled. ${fingerprint}`,
      };
    } catch (err) {
      return {
        ok: false,
        environment: eff.env,
        message: `Network error reaching Safaricom Daraja: ${(err as Error).message}`,
      };
    }
  }

  /**
   * Sends a real live Safaricom Daraja STK Push prompt (default KES 1) so the Super Admin
   * can verify end-to-end that credentials, Shortcode, PartyB, Passkey, and Callback URL
   * actually deliver an M-Pesa PIN prompt to a real Kenyan phone number.
   */
  async adminTestMpesaStkPush(phoneNumber: string, amountKes = 1) {
    const eff = await this.getEffectiveMpesaConfig();
    if (!eff.configured) {
      return {
        ok: false,
        environment: eff.env,
        message:
          'Incomplete M-Pesa configuration. Please save Consumer Key, Consumer Secret, Business Shortcode, and Online Passkey first.',
      };
    }

    const msisdn = formatKenyaMsisdn(phoneNumber);
    const amount = Math.max(1, Math.min(10000, Math.round(amountKes || 1)));

    try {
      const tokenRes = await this.requestDarajaToken(
        eff.baseUrl,
        eff.consumerKey,
        eff.consumerSecret,
      );
      if (!tokenRes.ok) {
        return {
          ok: false,
          environment: eff.env,
          stage: 'OAUTH',
          message: `OAuth failed (HTTP ${tokenRes.status}${tokenRes.bodyText ? `: ${tokenRes.bodyText.slice(0, 180)}` : ''}). Click "Test OAuth Connection" above for exact credential diagnosis.`,
        };
      }

      const timestamp = mpesaTimestamp();
      const password = Buffer.from(`${eff.shortcode}${eff.passkey}${timestamp}`).toString('base64');

      const stkBody = {
        BusinessShortCode: eff.shortcode,
        Password: password,
        Timestamp: timestamp,
        TransactionType: eff.transactionType,
        Amount: amount,
        PartyA: msisdn,
        PartyB: eff.partyB,
        PhoneNumber: msisdn,
        CallBackURL: eff.callbackUrl,
        AccountReference: (eff.cfg.mpesaAccountName || 'MULIKA').slice(0, 12),
        TransactionDesc: 'DMS Mulika API Test',
      };

      const stkRes = await fetch(`${eff.baseUrl}/mpesa/stkpush/v1/processrequest`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenRes.accessToken}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'User-Agent': 'DMS-MulikaMwizi/1.0',
        },
        body: JSON.stringify(stkBody),
      });

      const rawText = await stkRes.text();
      let stkData: {
        MerchantRequestID?: string;
        CheckoutRequestID?: string;
        ResponseCode?: string;
        ResponseDescription?: string;
        CustomerMessage?: string;
        errorCode?: string;
        errorMessage?: string;
      } = {};
      try {
        stkData = JSON.parse(rawText);
      } catch {
        stkData = { errorMessage: rawText.slice(0, 220) };
      }

      if (!stkRes.ok || stkData.ResponseCode !== '0' || !stkData.CheckoutRequestID) {
        return {
          ok: false,
          environment: eff.env,
          stage: 'STK_PUSH',
          shortcode: eff.shortcode,
          partyB: eff.partyB,
          transactionType: eff.transactionType,
          errorCode: stkData.errorCode ?? stkData.ResponseCode ?? String(stkRes.status),
          message:
            stkData.errorMessage ||
            stkData.ResponseDescription ||
            `Safaricom rejected STK Push (HTTP ${stkRes.status}). Check Shortcode, Party B, Transaction Type, and Passkey.`,
        };
      }

      return {
        ok: true,
        environment: eff.env,
        stage: 'STK_SENT',
        phoneNumber: `+${msisdn}`,
        amount,
        shortcode: eff.shortcode,
        partyB: eff.partyB,
        transactionType: eff.transactionType,
        checkoutRequestId: stkData.CheckoutRequestID,
        merchantRequestId: stkData.MerchantRequestID,
        customerMessage: stkData.CustomerMessage,
        message: `Test M-Pesa prompt for KES ${amount} sent to +${msisdn}! Check your phone now and enter your PIN (or cancel) to verify end-to-end delivery.`,
      };
    } catch (err) {
      return {
        ok: false,
        environment: eff.env,
        stage: 'NETWORK',
        message: `Network error calling Safaricom STK Push: ${(err as Error).message}`,
      };
    }
  }

  /**
   * Queries live Safaricom Daraja STK Push status for an admin test prompt.
   */
  async adminQueryMpesaStkStatus(checkoutRequestId: string) {
    const eff = await this.getEffectiveMpesaConfig();
    if (!eff.configured) {
      return { ok: false, status: 'ERROR', message: 'M-Pesa API is not configured.' };
    }
    try {
      const authBasic = Buffer.from(`${eff.consumerKey}:${eff.consumerSecret}`).toString('base64');
      const tokenRes = await fetch(
        `${eff.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
        { headers: { Authorization: `Basic ${authBasic}` } },
      );
      if (!tokenRes.ok) {
        return { ok: false, status: 'ERROR', message: `OAuth failed (HTTP ${tokenRes.status}).` };
      }
      const tokenJson = (await tokenRes.json()) as { access_token?: string };
      if (!tokenJson.access_token) {
        return { ok: false, status: 'ERROR', message: 'Missing OAuth access token.' };
      }

      const timestamp = mpesaTimestamp();
      const password = Buffer.from(`${eff.shortcode}${eff.passkey}${timestamp}`).toString('base64');
      const qRes = await fetch(`${eff.baseUrl}/mpesa/stkpushquery/v1/query`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${tokenJson.access_token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          BusinessShortCode: eff.shortcode,
          Password: password,
          Timestamp: timestamp,
          CheckoutRequestID: checkoutRequestId.trim(),
        }),
      });
      const qData = (await qRes.json()) as {
        ResultCode?: string | number;
        ResultDesc?: string;
        ResponseCode?: string;
        errorMessage?: string;
      };
      const rc = qData.ResultCode !== undefined ? String(qData.ResultCode) : '';
      if (rc === '0') {
        return {
          ok: true,
          status: 'COMPLETED',
          resultCode: rc,
          message: qData.ResultDesc || 'Payment confirmed by Safaricom! Users can pay seamlessly.',
        };
      }
      if (!rc || rc === '4999') {
        return {
          ok: true,
          status: 'PENDING',
          resultCode: rc || 'PENDING',
          message: qData.ResultDesc || 'Still waiting for PIN entry on the handset...',
        };
      }
      return {
        ok: false,
        status: 'FAILED',
        resultCode: rc,
        message:
          qData.ResultDesc ||
          qData.errorMessage ||
          `Safaricom returned ResultCode ${rc}.`,
      };
    } catch (err) {
      return {
        ok: false,
        status: 'ERROR',
        message: `Query error: ${(err as Error).message}`,
      };
    }
  }

  async getPublicBillingConfig() {
    const eff = await this.getEffectiveMpesaConfig();
    const { cfg } = eff;

    return {
      feeKes: cfg.feeKes,
      feeUsd: cfg.feeUsd,
      defaultTrialDays: cfg.defaultTrialDays,
      mpesaStkConfigured: eff.configured,
      mpesaPaybill: eff.shortcode,
      mpesaAccountName: cfg.mpesaAccountName,
      mpesaInstructions: cfg.mpesaInstructions,
      bankTransferInstructions: cfg.bankTransferInstructions,
      usdPaymentLink: cfg.usdPaymentLink,
    };
  }

  async initiateMpesaStkPush(user: User, dto: InitiateMpesaStkDto) {
    const eff = await this.getEffectiveMpesaConfig();
    const { cfg } = eff;
    const amount = Math.max(1, Math.round(cfg.feeKes));
    const msisdn = formatKenyaMsisdn(dto.phoneNumber);

    if (!eff.configured) {
      return {
        stkSent: false,
        mode: 'NOT_CONFIGURED',
        amount,
        currency: 'KES',
        mpesaPaybill: eff.shortcode,
        mpesaAccountName: cfg.mpesaAccountName,
        message:
          'M-Pesa payment API is not yet configured by the administrator. Please contact support or redeem a free coupon code.',
      };
    }

    const tokenRes = await this.requestDarajaToken(
      eff.baseUrl,
      eff.consumerKey,
      eff.consumerSecret,
    );
    if (!tokenRes.ok) {
      throw new BadRequestException(
        `Could not authenticate with Safaricom M-Pesa API (HTTP ${tokenRes.status}). Please verify M-Pesa API settings in the Admin Console.`,
      );
    }

    const timestamp = mpesaTimestamp();
    const password = Buffer.from(`${eff.shortcode}${eff.passkey}${timestamp}`).toString('base64');

    const stkBody = {
      BusinessShortCode: eff.shortcode,
      Password: password,
      Timestamp: timestamp,
      TransactionType: eff.transactionType,
      Amount: amount,
      PartyA: msisdn,
      PartyB: eff.partyB,
      PhoneNumber: msisdn,
      CallBackURL: eff.callbackUrl,
      AccountReference: (cfg.mpesaAccountName || 'MULIKA').slice(0, 12),
      TransactionDesc: 'DMS Mulika Mwizi Lifetime License',
    };

    const stkRes = await fetch(`${eff.baseUrl}/mpesa/stkpush/v1/processrequest`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenRes.accessToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'User-Agent': 'DMS-MulikaMwizi/1.0',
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
          'M-Pesa payment prompt was rejected by Safaricom.',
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
        notes: stkData.CustomerMessage ?? 'M-Pesa prompt sent to phone',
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

  /**
   * Checks local payment status (updated by Safaricom callback) and, if still PENDING,
   * actively queries Safaricom's Daraja STK Query endpoint so activation happens immediately
   * even if the webhook callback is delayed.
   */
  async checkMpesaPaymentStatus(user: User, checkoutRequestId: string) {
    const payment = await this.prisma.payment.findFirst({
      where: {
        checkoutRequestId: checkoutRequestId.trim(),
        userId: user.id,
      },
    });
    if (!payment) {
      throw new NotFoundException('M-Pesa transaction not found for this account.');
    }

    // Already finalized by callback
    if (payment.status === PaymentStatus.COMPLETED) {
      const freshUser = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
      return {
        status: 'COMPLETED',
        activated: true,
        receipt: payment.transactionRef,
        message: 'Payment confirmed! Lifetime protection is now active.',
        user: serializeUser(freshUser),
      };
    }

    if (payment.status === PaymentStatus.FAILED || payment.status === PaymentStatus.REJECTED) {
      return {
        status: payment.status,
        activated: false,
        message: payment.notes || 'M-Pesa payment was cancelled or failed.',
      };
    }

    // Still PENDING — actively query Safaricom Daraja STK Push Query API
    const eff = await this.getEffectiveMpesaConfig();
    if (eff.configured) {
      try {
        const authBasic = Buffer.from(`${eff.consumerKey}:${eff.consumerSecret}`).toString('base64');
        const tokenRes = await fetch(
          `${eff.baseUrl}/oauth/v1/generate?grant_type=client_credentials`,
          { headers: { Authorization: `Basic ${authBasic}` } },
        );
        if (tokenRes.ok) {
          const tokenJson = (await tokenRes.json()) as { access_token?: string };
          if (tokenJson.access_token) {
            const timestamp = mpesaTimestamp();
            const password = Buffer.from(`${eff.shortcode}${eff.passkey}${timestamp}`).toString('base64');
            const qRes = await fetch(`${eff.baseUrl}/mpesa/stkpushquery/v1/query`, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${tokenJson.access_token}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                BusinessShortCode: eff.shortcode,
                Password: password,
                Timestamp: timestamp,
                CheckoutRequestID: payment.checkoutRequestId,
              }),
            });
            if (qRes.ok) {
              const qData = (await qRes.json()) as {
                ResultCode?: string | number;
                ResultDesc?: string;
                ResponseCode?: string;
              };
              const rc = qData.ResultCode !== undefined ? String(qData.ResultCode) : '';
              if (rc === '0') {
                const [, freshUser] = await this.prisma.$transaction([
                  this.prisma.payment.update({
                    where: { id: payment.id },
                    data: {
                      status: PaymentStatus.COMPLETED,
                      notes: qData.ResultDesc || 'Confirmed via Safaricom M-Pesa live status query',
                      approvedAt: new Date(),
                    },
                  }),
                  this.prisma.user.update({
                    where: { id: user.id },
                    data: {
                      licenseStatus: LicenseStatus.PAID_LIFETIME,
                      paidAt: new Date(),
                      disabled: false,
                    },
                  }),
                  this.prisma.auditLog.create({
                    data: {
                      actorType: ActorType.SYSTEM,
                      actorId: user.id,
                      action: 'MPESA_QUERY_CONFIRMED',
                      outcome: 'PAID_LIFETIME',
                      details: { paymentId: payment.id, checkoutRequestId: payment.checkoutRequestId },
                    },
                  }),
                ]);
                return {
                  status: 'COMPLETED',
                  activated: true,
                  receipt: payment.transactionRef,
                  message: 'M-Pesa payment confirmed! Your lifetime license is now active.',
                  user: serializeUser(freshUser),
                };
              } else if (rc && rc !== '4999') {
                // Non-zero final error (e.g. 1032 cancelled by user, 1 insufficient balance, 1037 timeout)
                await this.prisma.payment.update({
                  where: { id: payment.id },
                  data: {
                    status: PaymentStatus.FAILED,
                    notes: qData.ResultDesc || `M-Pesa failed (code ${rc})`,
                  },
                });
                await this.prisma.user.updateMany({
                  where: { id: user.id, licenseStatus: LicenseStatus.PENDING_PAYMENT },
                  data: { licenseStatus: LicenseStatus.UNPAID },
                });
                return {
                  status: 'FAILED',
                  activated: false,
                  message: qData.ResultDesc || 'M-Pesa payment was cancelled or failed.',
                };
              }
            }
          }
        }
      } catch (err) {
        this.logger.warn(`Live M-Pesa query skipped: ${(err as Error).message}`);
      }
    }

    return {
      status: 'PENDING',
      activated: false,
      message: 'Waiting for you to enter your M-Pesa PIN on your phone...',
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
            disabled: false,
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
      await this.prisma.user.updateMany({
        where: { id: payment.userId, licenseStatus: LicenseStatus.PENDING_PAYMENT },
        data: { licenseStatus: LicenseStatus.UNPAID },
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

  async redeemCoupon(user: User, rawCode: string, clientIp?: string) {
    const code = rawCode.trim().toUpperCase();
    if (!code || code.length < 3) {
      throw new BadRequestException('Enter a valid coupon code.');
    }

    const coupon = await this.prisma.couponCode.findUnique({ where: { code } });
    if (!coupon || !coupon.isActive) {
      throw new BadRequestException('Invalid or inactive coupon code.');
    }
    if (coupon.expiresAt && coupon.expiresAt.getTime() <= Date.now()) {
      throw new BadRequestException('This coupon code has expired.');
    }
    if (coupon.maxUses !== null && coupon.usedCount >= coupon.maxUses) {
      throw new BadRequestException('This coupon code has reached its redemption limit.');
    }

    const alreadyRedeemed = await this.prisma.couponRedemption.findUnique({
      where: { couponId_userId: { couponId: coupon.id, userId: user.id } },
    });
    if (alreadyRedeemed) {
      throw new BadRequestException('You have already redeemed this coupon code.');
    }

    const now = new Date();
    const isLifetime = coupon.benefitType === CouponBenefitType.LIFETIME;
    const trialDays = coupon.durationDays ?? 30;
    const trialExpiresAt = new Date(now.getTime() + trialDays * 86_400_000);

    const updatedUser = await this.prisma.$transaction(async (tx) => {
      // Atomic conditional increment to prevent race over maxUses
      if (coupon.maxUses !== null) {
        const res = await tx.couponCode.updateMany({
          where: { id: coupon.id, usedCount: { lt: coupon.maxUses }, isActive: true },
          data: { usedCount: { increment: 1 } },
        });
        if (res.count === 0) {
          throw new BadRequestException('This coupon code has reached its redemption limit.');
        }
      } else {
        await tx.couponCode.update({
          where: { id: coupon.id },
          data: { usedCount: { increment: 1 } },
        });
      }

      await tx.couponRedemption.create({
        data: { couponId: coupon.id, userId: user.id },
      });

      const nextUser = await tx.user.update({
        where: { id: user.id },
        data: isLifetime
          ? {
              licenseStatus: LicenseStatus.PAID_LIFETIME,
              paidAt: user.paidAt ?? now,
              disabled: false,
            }
          : {
              licenseStatus:
                user.licenseStatus === LicenseStatus.PAID_LIFETIME
                  ? LicenseStatus.PAID_LIFETIME
                  : LicenseStatus.TRIAL_ACTIVE,
              trialStartsAt: now,
              trialExpiresAt,
              disabled: false,
            },
      });

      await tx.payment.create({
        data: {
          userId: user.id,
          amount: 0,
          currency: user.countryCode === 'KE' ? 'KES' : 'USD',
          method: PaymentMethod.COUPON_REDEEMED,
          status: PaymentStatus.COMPLETED,
          payerPhone: user.phoneNumber,
          transactionRef: `COUPON-${coupon.code}`,
          notes: isLifetime
            ? `Redeemed free lifetime coupon ${coupon.code}`
            : `Redeemed ${trialDays}-day free access coupon ${coupon.code}`,
          approvedAt: now,
        },
      });

      await tx.auditLog.create({
        data: {
          actorType: ActorType.USER,
          actorId: user.id,
          action: 'COUPON_REDEEMED',
          outcome: isLifetime ? 'PAID_LIFETIME' : 'TRIAL_ACTIVE',
          clientIp,
          details: {
            couponId: coupon.id,
            code: coupon.code,
            benefitType: coupon.benefitType,
            durationDays: coupon.durationDays,
          },
        },
      });

      return nextUser;
    });

    return {
      message: isLifetime
        ? `Coupon ${coupon.code} redeemed! Free lifetime access is now unlocked.`
        : `Coupon ${coupon.code} redeemed! ${trialDays}-day free access is now active.`,
      benefitType: coupon.benefitType,
      user: serializeUser(updatedUser),
    };
  }
}

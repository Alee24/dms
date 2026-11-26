-- Mulika Mwizi: User Accounts, Admin Roles, One-Time Licensing, Trials & M-Pesa / Direct Transfer Payments

ALTER TYPE "ActorType" ADD VALUE IF NOT EXISTS 'USER';
ALTER TYPE "ActorType" ADD VALUE IF NOT EXISTS 'ADMIN';

CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');
CREATE TYPE "LicenseStatus" AS ENUM (
  'UNPAID',
  'TRIAL_REQUESTED',
  'TRIAL_ACTIVE',
  'PENDING_PAYMENT',
  'PAID_LIFETIME',
  'SUSPENDED'
);
CREATE TYPE "PaymentMethod" AS ENUM (
  'MPESA_STK',
  'MPESA_MANUAL',
  'DIRECT_TRANSFER',
  'CARD_USD',
  'ADMIN_GRANTED'
);
CREATE TYPE "PaymentStatus" AS ENUM (
  'PENDING',
  'COMPLETED',
  'FAILED',
  'REJECTED'
);

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "full_name" VARCHAR(150) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "phone_number" VARCHAR(40),
  ADD COLUMN IF NOT EXISTS "country_code" VARCHAR(8) NOT NULL DEFAULT 'KE',
  ADD COLUMN IF NOT EXISTS "role" "UserRole" NOT NULL DEFAULT 'USER',
  ADD COLUMN IF NOT EXISTS "license_status" "LicenseStatus" NOT NULL DEFAULT 'UNPAID',
  ADD COLUMN IF NOT EXISTS "trial_requested_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "trial_request_note" TEXT,
  ADD COLUMN IF NOT EXISTS "trial_starts_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "trial_expires_at" TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS "paid_at" TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS "users_phone_number_key" ON "users"("phone_number");
CREATE INDEX IF NOT EXISTS "users_license_status_idx" ON "users"("license_status");
CREATE INDEX IF NOT EXISTS "users_role_idx" ON "users"("role");

CREATE TABLE IF NOT EXISTS "payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "amount" DOUBLE PRECISION NOT NULL,
  "currency" VARCHAR(8) NOT NULL DEFAULT 'KES',
  "method" "PaymentMethod" NOT NULL,
  "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
  "payer_phone" VARCHAR(40),
  "transaction_ref" VARCHAR(128),
  "checkout_request_id" VARCHAR(128),
  "merchant_request_id" VARCHAR(128),
  "notes" TEXT,
  "approved_by_id" UUID,
  "approved_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "payments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "payments_checkout_request_id_key" ON "payments"("checkout_request_id");
CREATE INDEX IF NOT EXISTS "payments_user_id_status_idx" ON "payments"("user_id", "status");
CREATE INDEX IF NOT EXISTS "payments_status_created_at_idx" ON "payments"("status", "created_at");

CREATE TABLE IF NOT EXISTS "billing_settings" (
  "id" VARCHAR(32) NOT NULL DEFAULT 'default',
  "fee_kes" DOUBLE PRECISION NOT NULL DEFAULT 100,
  "fee_usd" DOUBLE PRECISION NOT NULL DEFAULT 1,
  "default_trial_days" INTEGER NOT NULL DEFAULT 30,
  "mpesa_paybill" VARCHAR(64) NOT NULL DEFAULT '',
  "mpesa_account_name" VARCHAR(100) NOT NULL DEFAULT 'MULIKA MWIZI',
  "mpesa_instructions" TEXT NOT NULL DEFAULT 'Pay via M-Pesa STK Push or send the one-time fee to the Paybill/Till shown above, then enter your M-Pesa confirmation code.',
  "bank_transfer_instructions" TEXT NOT NULL DEFAULT 'International / Direct Transfer ($1 USD or KES 100): Transfer using the details configured by the administrator, then submit your transfer reference for approval.',
  "usd_payment_link" VARCHAR(512) NOT NULL DEFAULT '',
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "billing_settings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "billing_settings" ("id", "fee_kes", "fee_usd", "default_trial_days")
VALUES ('default', 100, 1, 30)
ON CONFLICT ("id") DO NOTHING;

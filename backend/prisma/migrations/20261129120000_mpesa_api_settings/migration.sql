-- Add encrypted Safaricom Daraja M-Pesa API configuration fields to billing_settings
ALTER TABLE "billing_settings"
  ADD COLUMN IF NOT EXISTS "mpesa_env" VARCHAR(16) NOT NULL DEFAULT 'production',
  ADD COLUMN IF NOT EXISTS "mpesa_shortcode" VARCHAR(32) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "mpesa_party_b" VARCHAR(32) NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS "mpesa_transaction_type" VARCHAR(40) NOT NULL DEFAULT 'CustomerPayBillOnline',
  ADD COLUMN IF NOT EXISTS "mpesa_callback_url" VARCHAR(512) NOT NULL DEFAULT 'https://mulika.kkdes.co.ke/api/v1/billing/mpesa/callback',
  ADD COLUMN IF NOT EXISTS "mpesa_consumer_key_enc" TEXT,
  ADD COLUMN IF NOT EXISTS "mpesa_consumer_secret_enc" TEXT,
  ADD COLUMN IF NOT EXISTS "mpesa_passkey_enc" TEXT;

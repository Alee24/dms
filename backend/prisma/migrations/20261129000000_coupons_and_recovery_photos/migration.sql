-- Add COUPON_REDEEMED to PaymentMethod enum
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'COUPON_REDEEMED';

-- Create CouponBenefitType enum
DO $$ BEGIN
  CREATE TYPE "CouponBenefitType" AS ENUM ('LIFETIME', 'TRIAL_DAYS');
EXCEPTION
  WHEN duplicate_object THEN null;
END $$;

-- Create coupon_codes table
CREATE TABLE IF NOT EXISTS "coupon_codes" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(64) NOT NULL,
  "benefit_type" "CouponBenefitType" NOT NULL DEFAULT 'LIFETIME',
  "duration_days" INTEGER,
  "max_uses" INTEGER,
  "used_count" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "expires_at" TIMESTAMPTZ,
  "note" TEXT,
  "created_by_id" UUID,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupon_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "coupon_codes_code_key" ON "coupon_codes"("code");
CREATE INDEX IF NOT EXISTS "coupon_codes_is_active_code_idx" ON "coupon_codes"("is_active", "code");

-- Create coupon_redemptions table
CREATE TABLE IF NOT EXISTS "coupon_redemptions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "coupon_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "redeemed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupon_redemptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "coupon_redemptions_coupon_id_fkey" FOREIGN KEY ("coupon_id") REFERENCES "coupon_codes"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "coupon_redemptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "coupon_redemptions_coupon_id_user_id_key" ON "coupon_redemptions"("coupon_id", "user_id");
CREATE INDEX IF NOT EXISTS "coupon_redemptions_user_id_idx" ON "coupon_redemptions"("user_id");

-- Create recovery_photos table (front-camera photos captured exclusively during active Alert Mode)
CREATE TABLE IF NOT EXISTS "recovery_photos" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "device_id" UUID NOT NULL,
  "incident_id" UUID,
  "client_photo_id" VARCHAR(64) NOT NULL,
  "trigger_reason" VARCHAR(40) NOT NULL DEFAULT 'ALERT_ACTIVATED',
  "mime_type" VARCHAR(40) NOT NULL DEFAULT 'image/jpeg',
  "image_base64" TEXT NOT NULL,
  "byte_size" INTEGER NOT NULL DEFAULT 0,
  "battery_percent" INTEGER,
  "recorded_at" TIMESTAMPTZ NOT NULL,
  "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "recovery_photos_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "recovery_photos_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "recovery_photos_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "recovery_incidents"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "recovery_photos_device_id_client_photo_id_key" ON "recovery_photos"("device_id", "client_photo_id");
CREATE INDEX IF NOT EXISTS "recovery_photos_device_id_recorded_at_idx" ON "recovery_photos"("device_id", "recorded_at");
CREATE INDEX IF NOT EXISTS "recovery_photos_incident_id_recorded_at_idx" ON "recovery_photos"("incident_id", "recorded_at");

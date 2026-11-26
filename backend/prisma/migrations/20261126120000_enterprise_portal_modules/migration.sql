-- Mulika Mwizi Enterprise Portal Modules:
-- RBAC (Roles & Permissions), Staff Roles, Device Security Events, Case-Based Location Authorization,
-- Field-Level Encrypted Coordinates, Sync Latency Tracking, and System Settings.

CREATE TYPE "StaffRole" AS ENUM ('SUPER_ADMIN', 'SUPPORT_OFFICER', 'AUDITOR');

ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "staff_role" "StaffRole";

UPDATE "users"
SET "staff_role" = 'SUPER_ADMIN'
WHERE "role" = 'ADMIN' AND "staff_role" IS NULL;

ALTER TABLE "devices"
  ADD COLUMN IF NOT EXISTS "capability_report" JSONB;

ALTER TABLE "location_records"
  ADD COLUMN IF NOT EXISTS "encrypted_coords" TEXT;

ALTER TABLE "synchronization_logs"
  ADD COLUMN IF NOT EXISTS "latency_ms" INTEGER,
  ADD COLUMN IF NOT EXISTS "error_message" TEXT;

CREATE TABLE IF NOT EXISTS "roles" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(40) NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "description" TEXT NOT NULL,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "roles_code_key" ON "roles"("code");

CREATE TABLE IF NOT EXISTS "permissions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(80) NOT NULL,
  "description" TEXT NOT NULL,
  CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "permissions_code_key" ON "permissions"("code");

CREATE TABLE IF NOT EXISTS "role_permissions" (
  "role_id" UUID NOT NULL,
  "permission_id" UUID NOT NULL,
  CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id", "permission_id"),
  CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "device_security_events" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "device_id" UUID NOT NULL,
  "client_event_id" VARCHAR(64) NOT NULL,
  "category" VARCHAR(64) NOT NULL,
  "outcome" VARCHAR(40) NOT NULL,
  "details" TEXT NOT NULL,
  "incident_ref" VARCHAR(64),
  "recorded_at" TIMESTAMPTZ NOT NULL,
  "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "device_security_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "device_security_events_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "device_security_events_device_id_client_event_id_key" ON "device_security_events"("device_id", "client_event_id");
CREATE INDEX IF NOT EXISTS "device_security_events_device_id_recorded_at_idx" ON "device_security_events"("device_id", "recorded_at");
CREATE INDEX IF NOT EXISTS "device_security_events_category_recorded_at_idx" ON "device_security_events"("category", "recorded_at");

CREATE TABLE IF NOT EXISTS "location_access_authorizations" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "device_id" UUID NOT NULL,
  "staff_user_id" UUID NOT NULL,
  "granted_by_id" UUID NOT NULL,
  "case_reference" VARCHAR(80) NOT NULL,
  "justification" TEXT NOT NULL,
  "expires_at" TIMESTAMPTZ NOT NULL,
  "revoked_at" TIMESTAMPTZ,
  "created_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "location_access_authorizations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "location_access_authorizations_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "location_access_authorizations_staff_user_id_fkey" FOREIGN KEY ("staff_user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "location_access_authorizations_granted_by_id_fkey" FOREIGN KEY ("granted_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "location_access_authorizations_device_id_staff_user_id_expires_at_idx"
  ON "location_access_authorizations"("device_id", "staff_user_id", "expires_at");

CREATE TABLE IF NOT EXISTS "system_settings" (
  "id" VARCHAR(32) NOT NULL DEFAULT 'default',
  "app_name" VARCHAR(120) NOT NULL DEFAULT 'Mulika Mwizi',
  "tagline" VARCHAR(200) NOT NULL DEFAULT 'Device Security Portal (DMS)',
  "logo_url" VARCHAR(512) NOT NULL DEFAULT '/logo.png',
  "default_theme" VARCHAR(16) NOT NULL DEFAULT 'dark',
  "location_retention_days" INTEGER NOT NULL DEFAULT 30,
  "event_retention_days" INTEGER NOT NULL DEFAULT 90,
  "audit_retention_days" INTEGER NOT NULL DEFAULT 365,
  "map_tile_url" VARCHAR(512) NOT NULL DEFAULT 'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
  "map_light_tile_url" VARCHAR(512) NOT NULL DEFAULT 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
  "map_attribution" VARCHAR(255) NOT NULL DEFAULT 'OpenStreetMap & CARTO',
  "default_center_lat" DOUBLE PRECISION NOT NULL DEFAULT -1.286389,
  "default_center_lng" DOUBLE PRECISION NOT NULL DEFAULT 36.817223,
  "require_case_auth_for_staff" BOOLEAN NOT NULL DEFAULT true,
  "rate_limit_per_minute" INTEGER NOT NULL DEFAULT 120,
  "last_backup_at" TIMESTAMPTZ,
  "backup_status" VARCHAR(40) NOT NULL DEFAULT 'SCHEDULED_DAILY',
  "updated_at" TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

INSERT INTO "system_settings" ("id") VALUES ('default') ON CONFLICT ("id") DO NOTHING;

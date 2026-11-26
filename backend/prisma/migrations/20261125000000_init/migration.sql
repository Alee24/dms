-- DMS — Dead Man Switch Initial PostgreSQL Migration
-- Generated for PostgreSQL 15+

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TYPE "DeviceEnrollmentStatus" AS ENUM ('ENROLLED', 'SUSPENDED', 'UNENROLLED');
CREATE TYPE "IncidentStatus" AS ENUM ('ACTIVE', 'RECOVERY_PENDING', 'RECOVERED', 'CLOSED');
CREATE TYPE "SyncBatchStatus" AS ENUM ('ACCEPTED', 'PARTIAL', 'REJECTED');
CREATE TYPE "ActorType" AS ENUM ('DEVICE', 'PORTAL_SESSION', 'SYSTEM', 'USER_FUTURE');

CREATE TABLE "devices" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "app_device_id" VARCHAR(64) NOT NULL,
    "nickname" VARCHAR(100),
    "manufacturer" VARCHAR(80),
    "model" VARCHAR(120),
    "android_version" VARCHAR(40),
    "app_version" VARCHAR(40),
    "enrollment_status" "DeviceEnrollmentStatus" NOT NULL DEFAULT 'ENROLLED',
    "enrolled_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unenrolled_at" TIMESTAMPTZ,
    "last_sync_at" TIMESTAMPTZ,
    "retention_days" INTEGER NOT NULL DEFAULT 30,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "devices_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "devices_app_device_id_key" ON "devices"("app_device_id");
CREATE INDEX "devices_enrollment_status_idx" ON "devices"("enrollment_status");

CREATE TABLE "device_credentials" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "device_id" UUID NOT NULL,
    "key_id" VARCHAR(64) NOT NULL,
    "secret_hash" VARCHAR(256) NOT NULL,
    "salt" VARCHAR(64) NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "rotated_at" TIMESTAMPTZ,
    "revoked_at" TIMESTAMPTZ,
    "last_used_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "device_credentials_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "device_credentials_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "device_credentials_key_id_key" ON "device_credentials"("key_id");
CREATE INDEX "device_credentials_device_id_active_idx" ON "device_credentials"("device_id", "active");

CREATE TABLE "recovery_portal_credentials" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "device_id" UUID NOT NULL,
    "credential_hash" VARCHAR(256) NOT NULL,
    "salt" VARCHAR(64) NOT NULL,
    "label" VARCHAR(80),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "failed_attempts" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ,
    "last_verified_at" TIMESTAMPTZ,
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "recovery_portal_credentials_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "recovery_portal_credentials_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "recovery_portal_credentials_device_id_active_idx" ON "recovery_portal_credentials"("device_id", "active");

CREATE TABLE "recovery_portal_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "device_id" UUID NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "client_ip" VARCHAR(64),
    "user_agent" VARCHAR(255),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "recovery_portal_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "recovery_portal_sessions_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "recovery_portal_sessions_token_hash_key" ON "recovery_portal_sessions"("token_hash");
CREATE INDEX "recovery_portal_sessions_device_id_expires_at_idx" ON "recovery_portal_sessions"("device_id", "expires_at");

CREATE TABLE "recovery_incidents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "device_id" UUID NOT NULL,
    "client_incident_id" VARCHAR(64) NOT NULL,
    "status" "IncidentStatus" NOT NULL DEFAULT 'ACTIVE',
    "trigger_source" VARCHAR(40) NOT NULL DEFAULT 'AUTHENTICATED_SMS',
    "activated_at" TIMESTAMPTZ NOT NULL,
    "recovered_at" TIMESTAMPTZ,
    "recovery_method" VARCHAR(40),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "recovery_incidents_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "recovery_incidents_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "recovery_incidents_device_id_client_incident_id_key" ON "recovery_incidents"("device_id", "client_incident_id");
CREATE INDEX "recovery_incidents_device_id_status_idx" ON "recovery_incidents"("device_id", "status");
CREATE INDEX "recovery_incidents_device_id_activated_at_idx" ON "recovery_incidents"("device_id", "activated_at");

CREATE TABLE "location_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "device_id" UUID NOT NULL,
    "incident_id" UUID,
    "client_record_id" VARCHAR(64) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "accuracy_meters" DOUBLE PRECISION NOT NULL,
    "altitude_meters" DOUBLE PRECISION,
    "speed_mps" DOUBLE PRECISION,
    "provider" VARCHAR(32) NOT NULL DEFAULT 'gnss',
    "battery_percent" INTEGER,
    "connectivity_status" VARCHAR(40),
    "recorded_at" TIMESTAMPTZ NOT NULL,
    "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "location_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "location_records_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "location_records_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "recovery_incidents"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "location_records_device_id_client_record_id_key" ON "location_records"("device_id", "client_record_id");
CREATE INDEX "location_records_device_id_recorded_at_idx" ON "location_records"("device_id", "recorded_at");
CREATE INDEX "location_records_incident_id_recorded_at_idx" ON "location_records"("incident_id", "recorded_at");

CREATE TABLE "device_status_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "device_id" UUID NOT NULL,
    "client_status_id" VARCHAR(64),
    "protection_state" VARCHAR(40) NOT NULL,
    "battery_percent" INTEGER,
    "is_charging" BOOLEAN,
    "power_save_mode" BOOLEAN,
    "connectivity_status" VARCHAR(40),
    "app_version" VARCHAR(40),
    "recorded_at" TIMESTAMPTZ NOT NULL,
    "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "device_status_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "device_status_records_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "device_status_records_device_id_client_status_id_key" ON "device_status_records"("device_id", "client_status_id");
CREATE INDEX "device_status_records_device_id_recorded_at_idx" ON "device_status_records"("device_id", "recorded_at");

CREATE TABLE "synchronization_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "device_id" UUID NOT NULL,
    "batch_id" VARCHAR(64) NOT NULL,
    "record_type" VARCHAR(32) NOT NULL,
    "accepted_count" INTEGER NOT NULL DEFAULT 0,
    "duplicate_count" INTEGER NOT NULL DEFAULT 0,
    "rejected_count" INTEGER NOT NULL DEFAULT 0,
    "status" "SyncBatchStatus" NOT NULL DEFAULT 'ACCEPTED',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "synchronization_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "synchronization_logs_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "synchronization_logs_device_id_batch_id_key" ON "synchronization_logs"("device_id", "batch_id");
CREATE INDEX "synchronization_logs_device_id_created_at_idx" ON "synchronization_logs"("device_id", "created_at");

CREATE TABLE "consent_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "device_id" UUID NOT NULL,
    "consent_type" VARCHAR(64) NOT NULL,
    "policy_version" VARCHAR(32) NOT NULL,
    "granted" BOOLEAN NOT NULL,
    "granted_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ,
    CONSTRAINT "consent_records_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "consent_records_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "consent_records_device_id_consent_type_idx" ON "consent_records"("device_id", "consent_type");

CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "device_id" UUID,
    "actor_type" "ActorType" NOT NULL,
    "actor_id" VARCHAR(128),
    "action" VARCHAR(80) NOT NULL,
    "outcome" VARCHAR(32) NOT NULL,
    "client_ip" VARCHAR(64),
    "details" JSONB,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "audit_logs_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "audit_logs_device_id_created_at_idx" ON "audit_logs"("device_id", "created_at");
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs"("action", "created_at");

CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(256) NOT NULL,
    "salt" VARCHAR(64) NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    "mfa_secret_enc" TEXT,
    "passkey_metadata" JSONB,
    "disabled" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

CREATE TABLE "user_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "client_ip" VARCHAR(64),
    "user_agent" VARCHAR(255),
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "user_sessions_token_hash_key" ON "user_sessions"("token_hash");
CREATE INDEX "user_sessions_user_id_expires_at_idx" ON "user_sessions"("user_id", "expires_at");

CREATE TABLE "account_recovery_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "purpose" VARCHAR(40) NOT NULL,
    "token_hash" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "used_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "account_recovery_tokens_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "account_recovery_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "account_recovery_tokens_token_hash_key" ON "account_recovery_tokens"("token_hash");
CREATE INDEX "account_recovery_tokens_user_id_purpose_idx" ON "account_recovery_tokens"("user_id", "purpose");

CREATE TABLE "device_account_associations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "device_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" VARCHAR(32) NOT NULL DEFAULT 'OWNER',
    "linked_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "unlinked_at" TIMESTAMPTZ,
    CONSTRAINT "device_account_associations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "device_account_associations_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "device_account_associations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "device_account_associations_device_id_user_id_key" ON "device_account_associations"("device_id", "user_id");
CREATE INDEX "device_account_associations_user_id_idx" ON "device_account_associations"("user_id");

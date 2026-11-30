-- CreateTable
CREATE TABLE IF NOT EXISTS "recovery_recordings" (
    "id" UUID NOT NULL,
    "device_id" UUID NOT NULL,
    "incident_id" UUID,
    "client_recording_id" VARCHAR(64) NOT NULL,
    "trigger_reason" VARCHAR(40) NOT NULL DEFAULT 'ALERT_ACTIVATED',
    "mime_type" VARCHAR(40) NOT NULL DEFAULT 'audio/mp4',
    "audio_base64" TEXT NOT NULL,
    "duration_seconds" INTEGER NOT NULL DEFAULT 12,
    "byte_size" INTEGER NOT NULL DEFAULT 0,
    "battery_percent" INTEGER,
    "recorded_at" TIMESTAMPTZ NOT NULL,
    "uploaded_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "recovery_recordings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "recovery_recordings_device_id_client_recording_id_key" ON "recovery_recordings"("device_id", "client_recording_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "recovery_recordings_device_id_recorded_at_idx" ON "recovery_recordings"("device_id", "recorded_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "recovery_recordings_incident_id_recorded_at_idx" ON "recovery_recordings"("incident_id", "recorded_at");

-- AddForeignKey
ALTER TABLE "recovery_recordings" ADD CONSTRAINT "recovery_recordings_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "recovery_recordings" ADD CONSTRAINT "recovery_recordings_incident_id_fkey" FOREIGN KEY ("incident_id") REFERENCES "recovery_incidents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

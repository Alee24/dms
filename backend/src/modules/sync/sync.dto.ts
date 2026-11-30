import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateNested,
} from 'class-validator';

export class LocationItemDto {
  @IsString()
  @Length(8, 64)
  clientRecordId!: string;

  @IsOptional()
  @IsString()
  @Length(4, 64)
  clientIncidentId?: string;

  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  @IsNumber()
  @Min(0)
  @Max(100000)
  accuracyMeters!: number;

  @IsOptional()
  @IsNumber()
  altitudeMeters?: number;

  @IsOptional()
  @IsNumber()
  @Min(0)
  speedMps?: number;

  @IsOptional()
  @IsString()
  @Length(1, 32)
  provider?: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  batteryPercent?: number;

  @IsOptional()
  @IsString()
  @Length(1, 40)
  connectivityStatus?: string;

  @IsDateString()
  recordedAt!: string;
}

export class SyncLocationsBatchDto {
  @IsString()
  @Length(8, 64)
  batchId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => LocationItemDto)
  records!: LocationItemDto[];
}

export class SyncStatusDto {
  @IsOptional()
  @IsString()
  @Length(8, 64)
  clientStatusId?: string;

  @IsString()
  @IsIn([
    'UNCONFIGURED',
    'NORMAL',
    'PROTECTION_READY',
    'LOST_MODE',
    'RECOVERY_PENDING',
    'RECOVERED',
    'PROTECTION_DEGRADED',
  ])
  protectionState!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  batteryPercent?: number;

  @IsOptional()
  @IsBoolean()
  isCharging?: boolean;

  @IsOptional()
  @IsBoolean()
  powerSaveMode?: boolean;

  @IsOptional()
  @IsString()
  @Length(1, 40)
  connectivityStatus?: string;

  @IsOptional()
  @IsString()
  @Length(1, 40)
  appVersion?: string;

  @IsOptional()
  capabilityReport?: Record<string, unknown>;

  @IsDateString()
  recordedAt!: string;
}

export class SecurityEventItemDto {
  @IsString()
  @Length(4, 64)
  clientEventId!: string;

  @IsString()
  @Length(2, 64)
  category!: string;

  @IsString()
  @Length(2, 40)
  outcome!: string;

  @IsString()
  @Length(1, 500)
  details!: string;

  @IsOptional()
  @IsString()
  @Length(4, 64)
  incidentRef?: string;

  @IsDateString()
  recordedAt!: string;
}

export class SyncSecurityEventsBatchDto {
  @IsString()
  @Length(6, 64)
  batchId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => SecurityEventItemDto)
  events!: SecurityEventItemDto[];
}

export class SyncIncidentDto {
  @IsString()
  @Length(4, 64)
  clientIncidentId!: string;

  @IsIn(['ACTIVE', 'RECOVERY_PENDING', 'RECOVERED', 'CLOSED'])
  status!: 'ACTIVE' | 'RECOVERY_PENDING' | 'RECOVERED' | 'CLOSED';

  @IsOptional()
  @IsString()
  @Length(2, 40)
  triggerSource?: string;

  @IsDateString()
  activatedAt!: string;

  @IsOptional()
  @IsDateString()
  recoveredAt?: string;

  @IsOptional()
  @IsString()
  @Length(2, 40)
  recoveryMethod?: string;

  @IsOptional()
  @IsString()
  @Length(0, 500)
  notes?: string;
}

export class RecoveryPhotoItemDto {
  @IsString()
  @Length(6, 64)
  clientPhotoId!: string;

  @IsOptional()
  @IsString()
  @Length(4, 64)
  clientIncidentId?: string;

  @IsOptional()
  @IsIn(['ALERT_ACTIVATED', 'MOVEMENT_DETECTED', 'SCREEN_INTERACTION'])
  triggerReason?: 'ALERT_ACTIVATED' | 'MOVEMENT_DETECTED' | 'SCREEN_INTERACTION';

  @IsOptional()
  @IsIn(['image/jpeg', 'image/png', 'image/webp'])
  mimeType?: 'image/jpeg' | 'image/png' | 'image/webp';

  @IsString()
  @Length(100, 900_000)
  imageBase64!: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  batteryPercent?: number;

  @IsDateString()
  recordedAt!: string;
}

export class SyncPhotosBatchDto {
  @IsString()
  @Length(6, 64)
  batchId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => RecoveryPhotoItemDto)
  photos!: RecoveryPhotoItemDto[];
}

export class RecoveryRecordingItemDto {
  @IsString()
  @Length(6, 64)
  clientRecordingId!: string;

  @IsOptional()
  @IsString()
  @Length(4, 64)
  clientIncidentId?: string;

  @IsOptional()
  @IsIn(['ALERT_ACTIVATED', 'MOVEMENT_DETECTED', 'SCREEN_INTERACTION', 'PERIODIC_ALERT'])
  triggerReason?: 'ALERT_ACTIVATED' | 'MOVEMENT_DETECTED' | 'SCREEN_INTERACTION' | 'PERIODIC_ALERT';

  @IsOptional()
  @IsIn(['audio/mp4', 'audio/aac', 'audio/mpeg', 'audio/webm', 'audio/3gpp'])
  mimeType?: 'audio/mp4' | 'audio/aac' | 'audio/mpeg' | 'audio/webm' | 'audio/3gpp';

  @IsString()
  @Length(100, 1_500_000)
  audioBase64!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(120)
  durationSeconds?: number;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(100)
  batteryPercent?: number;

  @IsDateString()
  recordedAt!: string;
}

export class SyncRecordingsBatchDto {
  @IsString()
  @Length(6, 64)
  batchId!: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @ValidateNested({ each: true })
  @Type(() => RecoveryRecordingItemDto)
  recordings!: RecoveryRecordingItemDto[];
}

import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class AdminEnrollDeviceDto {
  @IsString()
  @MinLength(4)
  @MaxLength(64)
  appDeviceId!: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  nickname?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  manufacturer?: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  model?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  androidVersion?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  appVersion?: string;

  @IsBoolean()
  ownerAuthorized!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  ownerUserId?: string;
}

export class UpdateIncidentCaseDto {
  @IsOptional()
  @IsIn(['ACTIVE', 'RECOVERY_PENDING', 'RECOVERED', 'CLOSED'])
  status?: 'ACTIVE' | 'RECOVERY_PENDING' | 'RECOVERED' | 'CLOSED';

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}

export class CreateLocationAuthDto {
  @IsString()
  deviceId!: string;

  @IsOptional()
  @IsString()
  staffUserId?: string;

  @IsString()
  @MinLength(3)
  @MaxLength(80)
  caseReference!: string;

  @IsString()
  @MinLength(8)
  @MaxLength(1000)
  justification!: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(168)
  durationHours?: number;
}

export class CreateStaffDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName!: string;

  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  phoneNumber?: string;

  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;

  @IsIn(['SUPER_ADMIN', 'SUPPORT_OFFICER', 'AUDITOR'])
  staffRole!: 'SUPER_ADMIN' | 'SUPPORT_OFFICER' | 'AUDITOR';
}

export class UpdateStaffRoleDto {
  @IsIn(['SUPER_ADMIN', 'SUPPORT_OFFICER', 'AUDITOR'])
  staffRole!: 'SUPER_ADMIN' | 'SUPPORT_OFFICER' | 'AUDITOR';

  @IsOptional()
  @IsBoolean()
  disabled?: boolean;
}

export class UpdateSystemSettingsDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  appName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  tagline?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  logoUrl?: string;

  @IsOptional()
  @IsIn(['dark', 'light', 'system'])
  defaultTheme?: 'dark' | 'light' | 'system';

  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(365)
  locationRetentionDays?: number;

  @IsOptional()
  @IsInt()
  @Min(7)
  @Max(730)
  eventRetentionDays?: number;

  @IsOptional()
  @IsInt()
  @Min(30)
  @Max(1825)
  auditRetentionDays?: number;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  mapTileUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  mapLightTileUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  mapAttribution?: string;

  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  defaultCenterLat?: number;

  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  defaultCenterLng?: number;

  @IsOptional()
  @IsBoolean()
  requireCaseAuthForStaff?: boolean;

  @IsOptional()
  @IsInt()
  @Min(20)
  @Max(2000)
  rateLimitPerMinute?: number;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  backupStatus?: string;
}

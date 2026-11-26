import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
} from 'class-validator';

export class EnrollDeviceDto {
  @IsString()
  @Length(12, 64)
  @Matches(/^[a-zA-Z0-9_-]+$/, {
    message: 'appDeviceId must contain only alphanumeric, underscore, or hyphen characters.',
  })
  appDeviceId!: string;

  @IsOptional()
  @IsString()
  @Length(1, 100)
  nickname?: string;

  @IsOptional()
  @IsString()
  @Length(1, 80)
  manufacturer?: string;

  @IsOptional()
  @IsString()
  @Length(1, 120)
  model?: string;

  @IsOptional()
  @IsString()
  @Length(1, 40)
  androidVersion?: string;

  @IsOptional()
  @IsString()
  @Length(1, 40)
  appVersion?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  retentionDays?: number;

  @IsBoolean()
  consentGranted!: boolean;

  @IsString()
  @Length(1, 32)
  policyVersion!: string;
}

export class RotateCredentialDto {
  @IsBoolean()
  rotateDeviceSecret!: boolean;

  @IsBoolean()
  rotatePortalCredential!: boolean;
}

export class UpdateConsentDto {
  @IsString()
  @Length(2, 64)
  consentType!: string;

  @IsString()
  @Length(1, 32)
  policyVersion!: string;

  @IsBoolean()
  granted!: boolean;
}

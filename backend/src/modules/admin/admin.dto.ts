import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class AdminCreateUserDto {
  @IsString()
  @MinLength(2)
  @MaxLength(150)
  fullName!: string;

  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(7)
  @MaxLength(32)
  phoneNumber!: string;

  @IsOptional()
  @IsString()
  @Length(2, 8)
  countryCode?: string;

  @IsString()
  @MinLength(6)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsIn(['USER', 'ADMIN'])
  role?: 'USER' | 'ADMIN';

  @IsOptional()
  @IsIn(['UNPAID', 'TRIAL_ACTIVE', 'PAID_LIFETIME'])
  initialLicense?: 'UNPAID' | 'TRIAL_ACTIVE' | 'PAID_LIFETIME';

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  trialDays?: number;
}

export class GrantTrialDto {
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number;

  @IsOptional()
  @IsBoolean()
  revoke?: boolean;
}

export class UpdateLicenseDto {
  @IsIn(['UNPAID', 'TRIAL_REQUESTED', 'TRIAL_ACTIVE', 'PENDING_PAYMENT', 'PAID_LIFETIME', 'SUSPENDED'])
  licenseStatus!:
    | 'UNPAID'
    | 'TRIAL_REQUESTED'
    | 'TRIAL_ACTIVE'
    | 'PENDING_PAYMENT'
    | 'PAID_LIFETIME'
    | 'SUSPENDED';

  @IsOptional()
  @IsBoolean()
  disabled?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class RejectPaymentDto {
  @IsOptional()
  @IsString()
  @MaxLength(300)
  reason?: string;
}

export class UpdateBillingSettingsDto {
  @IsOptional()
  @IsNumber()
  @Min(1)
  feeKes?: number;

  @IsOptional()
  @IsNumber()
  @Min(0.5)
  feeUsd?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(365)
  defaultTrialDays?: number;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  mpesaPaybill?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  mpesaAccountName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  mpesaInstructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  bankTransferInstructions?: string;

  @IsOptional()
  @IsString()
  @MaxLength(512)
  usdPaymentLink?: string;
}

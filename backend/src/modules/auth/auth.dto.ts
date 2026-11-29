import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class RegisterUserDto {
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
  @Matches(/^[+\d\s\-()]+$/, { message: 'Enter a valid phone number.' })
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
  @IsBoolean()
  requestTrial?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  trialRequestNote?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  appDeviceId?: string;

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
}

export class LoginUserDto {
  @IsString()
  @MinLength(3)
  @MaxLength(255)
  identifier!: string; // Email or phone number

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;

  @IsOptional()
  @IsString()
  @MaxLength(12)
  totpCode?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  appDeviceId?: string;
}

export class VerifyTotpDto {
  @IsString()
  @MinLength(6)
  @MaxLength(12)
  code!: string;
}

export class LinkDeviceDto {
  @IsString()
  @MinLength(6)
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
}

export class RequestTrialDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class VerifyPasswordDto {
  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}

export class DeleteAccountDto {
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(128)
  password!: string;
}

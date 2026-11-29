import {
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class InitiateMpesaStkDto {
  @IsString()
  @MinLength(9)
  @MaxLength(20)
  @Matches(/^[+\d\s\-]+$/, { message: 'Enter a valid Kenyan M-Pesa phone number.' })
  phoneNumber!: string;
}

export class SubmitManualPaymentDto {
  @IsIn(['MPESA_MANUAL', 'DIRECT_TRANSFER', 'CARD_USD'])
  method!: 'MPESA_MANUAL' | 'DIRECT_TRANSFER' | 'CARD_USD';

  @IsIn(['KES', 'USD'])
  currency!: 'KES' | 'USD';

  @IsOptional()
  @IsNumber()
  @Min(0.5)
  amount?: number;

  @IsString()
  @MinLength(4)
  @MaxLength(128)
  transactionRef!: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  payerPhone?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class RedeemCouponDto {
  @IsString()
  @MinLength(3)
  @MaxLength(64)
  code!: string;
}

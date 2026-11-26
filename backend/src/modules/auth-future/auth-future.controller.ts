import { Body, Controller, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsString, Length } from 'class-validator';
import { Request } from 'express';
import { AuthFutureService } from './auth-future.service';

class FutureCredentialsDto {
  @IsEmail()
  email!: string;

  @IsString()
  @Length(12, 128)
  password!: string;
}

class FutureEmailDto {
  @IsEmail()
  email!: string;
}

@ApiTags('Future Authentication (Disabled in Current Release)')
@Controller('api/v1/auth')
export class AuthFutureController {
  constructor(private readonly authService: AuthFutureService) {}

  @Post('register')
  @ApiOperation({ summary: 'Disabled in v1.0 release — future account registration' })
  register(@Body() dto: FutureCredentialsDto) {
    return this.authService.register(dto.email, dto.password);
  }

  @Post('login')
  @ApiOperation({ summary: 'Disabled in v1.0 release — future account login' })
  login(@Body() dto: FutureCredentialsDto, @Req() req: Request) {
    return this.authService.login(
      dto.email,
      dto.password,
      req.ip,
      req.headers['user-agent'],
    );
  }

  @Post('password-recovery')
  @ApiOperation({ summary: 'Disabled in v1.0 release — future password recovery' })
  recover(@Body() dto: FutureEmailDto) {
    return this.authService.requestPasswordRecovery(dto.email);
  }
}

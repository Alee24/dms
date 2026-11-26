import { Module } from '@nestjs/common';
import { AuthFutureController } from './auth-future.controller';
import { AuthFutureService } from './auth-future.service';

@Module({
  controllers: [AuthFutureController],
  providers: [AuthFutureService],
})
export class AuthFutureModule {}

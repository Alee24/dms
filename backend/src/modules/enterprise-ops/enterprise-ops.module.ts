import { Module } from '@nestjs/common';
import { EnterpriseOpsController } from './enterprise-ops.controller';
import { EnterpriseOpsService } from './enterprise-ops.service';

@Module({
  controllers: [EnterpriseOpsController],
  providers: [EnterpriseOpsService],
  exports: [EnterpriseOpsService],
})
export class EnterpriseOpsModule {}

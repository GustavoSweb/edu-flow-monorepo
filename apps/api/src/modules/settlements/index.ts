import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity";
import { SettlementController } from "./settlement.controller";
import { SettlementService } from "./settlement.service";

@Module({
  imports: [IdentityModule],
  controllers: [SettlementController],
  providers: [SettlementService],
  exports: [SettlementService],
})
export class SettlementModule {}
export { SettlementService };
export { schedulePayout } from "./infrastructure/schedule-payout";

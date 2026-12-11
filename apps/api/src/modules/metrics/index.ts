import { Controller, Get, Inject, Module, Query, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { MetricsQuerySchema, type SessionUser } from "@eduflow/contracts";
import { validated } from "../../http-validation";
import { CurrentUser, IdentityModule, RequireRoles, SessionGuard } from "../identity";
import { MetricsService } from "./metrics.service";

@ApiTags("Métricas")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@Controller()
class MetricsController {
  constructor(@Inject(MetricsService) private readonly metrics: MetricsService) {}

  @Get("admin/metrics")
  @RequireRoles("ADMIN")
  admin(@Query() query: unknown) {
    return this.metrics.dashboard(validated(MetricsQuerySchema, query));
  }

  @Get("instructor/metrics")
  @RequireRoles("INSTRUCTOR")
  instructor(@CurrentUser() user: SessionUser, @Query() query: unknown) {
    return this.metrics.dashboard(validated(MetricsQuerySchema, query), user.id);
  }
}

@Module({ imports: [IdentityModule], controllers: [MetricsController], providers: [MetricsService] })
export class MetricsModule {}

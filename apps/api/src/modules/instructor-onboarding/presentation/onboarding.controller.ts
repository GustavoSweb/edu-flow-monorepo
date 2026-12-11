import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { ApplicationStatusSchema, ApprovalSchema, InstructorApplicationSchema, RejectionSchema, SampleUploadSchema, type SessionUser } from "@eduflow/contracts";
import { openApiBody, validated } from "../../../http-validation";
import { CurrentUser, RequireRoles, SessionGuard } from "../../identity";
import { OnboardingService } from "../application/onboarding.service";

@ApiTags("Candidaturas de instrutores")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@Controller("me/instructor-application")
export class ApplicantController {
  constructor(@Inject(OnboardingService) private readonly onboarding: OnboardingService) {}

  @Get()
  @RequireRoles("STUDENT", "INSTRUCTOR")
  status(@CurrentUser() user: SessionUser) {
    return this.onboarding.status(user.id);
  }

  @Post("sample-upload")
  @RequireRoles("STUDENT")
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @openApiBody(SampleUploadSchema)
  prepare(@CurrentUser() user: SessionUser, @Body() input: unknown) {
    return this.onboarding.prepare(user.id, validated(SampleUploadSchema, input).contentType);
  }

  @Post()
  @RequireRoles("STUDENT")
  @Throttle({ default: { ttl: 60_000, limit: 5 } })
  @openApiBody(InstructorApplicationSchema)
  submit(@CurrentUser() user: SessionUser, @Body() input: unknown) {
    return this.onboarding.submit(user.id, validated(InstructorApplicationSchema, input));
  }
}

@ApiTags("Candidaturas de instrutores")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@RequireRoles("ADMIN")
@Controller("admin/instructor-applications")
export class ReviewApplicationController {
  constructor(@Inject(OnboardingService) private readonly onboarding: OnboardingService) {}

  @Get()
  list(@Query("status") status: unknown) {
    return this.onboarding.list(validated(ApplicationStatusSchema.optional(), status));
  }

  @Get(":id")
  detail(@Param("id", new ParseUUIDPipe()) id: string) {
    return this.onboarding.detail(id);
  }

  @Post(":id/approve")
  @HttpCode(200)
  @openApiBody(ApprovalSchema)
  approve(@CurrentUser() user: SessionUser, @Param("id", new ParseUUIDPipe()) id: string, @Body() input: unknown) {
    validated(ApprovalSchema, input);
    return this.onboarding.decide(user.id, id, { status: "APPROVED" });
  }

  @Post(":id/reject")
  @HttpCode(200)
  @openApiBody(RejectionSchema)
  reject(@CurrentUser() user: SessionUser, @Param("id", new ParseUUIDPipe()) id: string, @Body() input: unknown) {
    return this.onboarding.decide(user.id, id, { status: "REJECTED", reason: validated(RejectionSchema, input).reason });
  }
}

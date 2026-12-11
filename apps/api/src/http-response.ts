import {
  type ArgumentsHost, type CallHandler, Catch, type ExceptionFilter, HttpException,
  Logger, type NestInterceptor,
} from "@nestjs/common";
import type { Response } from "express";
import { map } from "rxjs";
import { IdentityError } from "./modules/identity/domain/identity";
import { OnboardingError } from "./modules/instructor-onboarding/domain/onboarding";
import { CatalogError } from "./modules/catalog/domain/course";
import { CommerceError } from "./modules/commerce/domain/commerce";
import { LearningError } from "./modules/learning/domain/enrollment";
import { CertificateNotFound } from "./modules/certificates/domain/certificate";
import { AssessmentError } from "./modules/assessment/domain/assessment";

const identityStatus = {
  INVALID_CREDENTIALS: 401,
  ACCOUNT_BLOCKED: 403,
  EMAIL_UNVERIFIED: 403,
  EMAIL_TAKEN: 409,
  INVALID_VERIFICATION: 400,
  MAIL_UNAVAILABLE: 503,
};

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);

  catch(error: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse<Response>();
    if (error instanceof IdentityError) {
      response.status(identityStatus[error.code]).json({ data: null, error: { code: error.code }, message: error.message });
      return;
    }
    if (error instanceof OnboardingError) {
      const status = { APPLICATION_CONFLICT: 409, APPLICATION_NOT_FOUND: 404, INVALID_SAMPLE: 422 }[error.code];
      response.status(status).json({ data: null, error: { code: error.code }, message: error.message });
      return;
    }
    if (error instanceof CatalogError) {
      const status = { COURSE_CONFLICT: 409, COURSE_NOT_FOUND: 404, COURSE_INCOMPLETE: 422, INVALID_COURSE_FILE: 422 }[error.code];
      response.status(status).json({ data: null, error: { code: error.code }, message: error.message });
      return;
    }
    if (error instanceof CommerceError) {
      const status = {
        ORDER_NOT_FOUND: 404, COURSE_UNAVAILABLE: 404, COUPON_INVALID: 422,
        CHECKOUT_CONFLICT: 409, PAYMENT_UNAVAILABLE: 503, PAYMENT_REJECTED: 422, INVALID_WEBHOOK: 400, AMOUNT_TOO_SMALL: 422,
      }[error.code];
      response.status(status).json({ data: null, error: { code: error.code }, message: error.message });
      return;
    }
    if (error instanceof LearningError) {
      response.status(404).json({ data: null, error: { code: "ENROLLMENT_NOT_FOUND" }, message: error.message });
      return;
    }
    if (error instanceof CertificateNotFound) {
      response.status(404).json({ data: null, error: { code: "CERTIFICATE_NOT_FOUND" }, message: error.message });
      return;
    }
    if (error instanceof AssessmentError) {
      const status = { ASSESSMENT_NOT_FOUND: 404, ASSESSMENT_CONFLICT: 409, INSUFFICIENT_QUESTIONS: 422 }[error.code];
      response.status(status).json({ data: null, error: { code: error.code }, message: error.message });
      return;
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const details = error.getResponse();
      const body = typeof details === "string" ? { message: details } : details as { code?: string; message?: string };
      response.status(status).json({
        data: null,
        error: { code: body.code ?? `HTTP_${status}` },
        message: body.message ?? "Não foi possível concluir a solicitação.",
      });
      return;
    }
    this.logger.error(error instanceof Error ? error.stack : "Erro inesperado");
    response.status(500).json({ data: null, error: { code: "INTERNAL_ERROR" }, message: "Erro interno." });
  }
}

export class ResponseInterceptor implements NestInterceptor {
  intercept(_context: unknown, next: CallHandler) {
    return next.handle().pipe(map((data: unknown) => ({ data: data ?? null, error: null, message: "OK" })));
  }
}

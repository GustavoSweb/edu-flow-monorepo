import { Controller, Get, Inject, Param, Res, UseGuards } from "@nestjs/common";
import { ApiCookieAuth, ApiTags } from "@nestjs/swagger";
import type { SessionUser } from "@eduflow/contracts";
import type { Response } from "express";
import { CurrentUser, SessionGuard } from "../../identity";
import { CertificateService } from "../application/certificate.service";
import { CertificateNotFound } from "../domain/certificate";

function normalizedCode(input: string) {
  if (!/^[a-f0-9]{20}$/i.test(input)) throw new CertificateNotFound();
  return input.toUpperCase();
}

@ApiTags("Certificados")
@ApiCookieAuth("ef_session")
@UseGuards(SessionGuard)
@Controller("me/certificates")
export class MyCertificateController {
  constructor(@Inject(CertificateService) private readonly certificates: CertificateService) {}

  @Get()
  list(@CurrentUser() user: SessionUser) { return this.certificates.list(user.id); }

  @Get(":code/pdf")
  async download(@CurrentUser() user: SessionUser, @Param("code") code: string, @Res() response: Response) {
    const url = await this.certificates.download(user.id, normalizedCode(code));
    response.redirect(302, url);
  }
}

@ApiTags("Certificados")
@Controller("certificates")
export class PublicCertificateController {
  constructor(@Inject(CertificateService) private readonly certificates: CertificateService) {}

  @Get(":code")
  verification(@Param("code") code: string) { return this.certificates.verification(normalizedCode(code)); }
}

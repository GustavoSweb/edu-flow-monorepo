import { Module } from "@nestjs/common";
import { IdentityModule } from "../identity";
import { CertificateService } from "./application/certificate.service";
import { CertificateQueue } from "./infrastructure/certificate.queue";
import { MyCertificateController, PublicCertificateController } from "./presentation/certificate.controller";

export { CertificateQueue } from "./infrastructure/certificate.queue";
export { registerCertificate } from "./infrastructure/certificate-registry";
export { revokeCertificate } from "./infrastructure/revoke-certificate";

@Module({
  imports: [IdentityModule],
  controllers: [MyCertificateController, PublicCertificateController],
  providers: [CertificateService, CertificateQueue],
  exports: [CertificateQueue],
})
export class CertificatesModule {}

import { Inject, Injectable, Logger } from "@nestjs/common";
import { hash, verify } from "@node-rs/argon2";
import nodemailer from "nodemailer";
import { API_CONFIG, type ApiConfig } from "../../../config";
import { PasswordHasher, VerificationMailer } from "../domain/identity";

@Injectable()
export class ArgonPasswordHasher extends PasswordHasher {
  hash(password: string) { return hash(password); }
  verify(digest: string, password: string) { return verify(digest, password); }
}

@Injectable()
export class SmtpVerificationMailer extends VerificationMailer {
  private readonly transport: ReturnType<typeof nodemailer.createTransport>;
  private readonly logger = new Logger(SmtpVerificationMailer.name);

  constructor(@Inject(API_CONFIG) private readonly config: ApiConfig) {
    super();
    this.transport = nodemailer.createTransport(config.SMTP_URL);
  }

  async send(email: string, token: string) {
    const url = new URL("/confirmar-email", this.config.WEB_ORIGIN);
    url.hash = new URLSearchParams({ token }).toString();
    try {
      await this.transport.sendMail({
        from: this.config.EMAIL_FROM,
        to: email,
        subject: "Confirme seu e-mail no EduFlow",
        text: `Confirme sua conta do EduFlow em até 24 horas: ${url.href}`,
      });
    } catch (error) {
      this.logger.error(`Falha no envio de confirmação via SMTP (${error instanceof Error ? error.name : "erro desconhecido"}).`);
      throw error;
    }
  }
}

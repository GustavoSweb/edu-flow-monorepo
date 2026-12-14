import { createHash, randomBytes } from "node:crypto";
import { Inject, Injectable } from "@nestjs/common";
import type { LoginDto, RegisterDto, SessionUser } from "@eduflow/contracts";
import { IdentityError, IdentityRepository, PasswordHasher, VerificationMailer } from "../domain/identity";

const DAY = 86_400_000;
const token = () => randomBytes(32).toString("base64url");
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const accountView = ({ id, name, email, role }: SessionUser): SessionUser => ({ id, name, email, role });

@Injectable()
export class IdentityService {
  private readonly dummyHash: Promise<string>;

  constructor(
    @Inject(IdentityRepository) private readonly accounts: IdentityRepository,
    @Inject(PasswordHasher) private readonly passwords: PasswordHasher,
    @Inject(VerificationMailer) private readonly mailer: VerificationMailer,
  ) {
    this.dummyHash = passwords.hash(token());
  }

  async register(dto: RegisterDto) {
    const rawToken = token();
    const verification = {
      verificationTokenHash: digest(rawToken),
      verificationExpiresAt: new Date(Date.now() + DAY),
    };
    const account = await this.accounts.createAccount({
      name: dto.name,
      email: dto.email,
      passwordHash: await this.passwords.hash(dto.password),
      termsAcceptedAt: new Date(),
      ...verification,
    });

    let userId = account?.id;
    if (!userId) {
      const existing = await this.accounts.findAccount(dto.email);
      if (!existing || existing.emailVerifiedAt || !await this.passwords.verify(existing.passwordHash, dto.password)
        || !await this.accounts.updateVerification(existing.id, verification)) {
        throw new IdentityError("EMAIL_TAKEN", "Já existe uma conta com este e-mail.");
      }
      userId = existing.id;
    }

    try {
      await this.mailer.send(dto.email, rawToken);
    } catch (cause) {
      throw Object.assign(new IdentityError("MAIL_UNAVAILABLE", "Não foi possível enviar a confirmação. Tente o cadastro novamente com os mesmos dados."), { cause });
    }
    return { id: userId };
  }

  async verifyEmail(rawToken: string) {
    if (!await this.accounts.confirmEmail(digest(rawToken), new Date())) {
      throw new IdentityError("INVALID_VERIFICATION", "O link de confirmação é inválido ou expirou.");
    }
    return { verified: true };
  }

  async login(dto: LoginDto) {
    const account = await this.accounts.findAccount(dto.email);
    const valid = await this.passwords.verify(account?.passwordHash ?? await this.dummyHash, dto.password);
    if (!account || !valid) throw new IdentityError("INVALID_CREDENTIALS", "E-mail ou senha incorretos.");
    if (account.blockedAt) throw new IdentityError("ACCOUNT_BLOCKED", "Esta conta foi bloqueada pela administração.");
    if (!account.emailVerifiedAt) throw new IdentityError("EMAIL_UNVERIFIED", "Confirme seu e-mail antes de entrar.");

    return this.startSession(account.id, dto.remember);
  }

  async loginWithGoogle(profile: { subject: string; email: string; name: string }, signup: boolean) {
    let account = await this.accounts.findGoogleAccount(profile.subject);
    if (!account) {
      if (await this.accounts.findAccount(profile.email)) {
        throw new IdentityError("EMAIL_TAKEN", "Entre com sua senha para conectar o Google.");
      }
      if (!signup) throw new IdentityError("INVALID_CREDENTIALS", "Crie sua conta para continuar.");
      const now = new Date();
      account = await this.accounts.createGoogleAccount({
        googleSubject: profile.subject, email: profile.email, name: profile.name,
        passwordHash: await this.passwords.hash(token()), termsAcceptedAt: now, emailVerifiedAt: now,
      }) ?? await this.accounts.findGoogleAccount(profile.subject);
      if (!account) throw new IdentityError("EMAIL_TAKEN", "Entre com sua senha para conectar o Google.");
    }
    if (account.blockedAt) throw new IdentityError("ACCOUNT_BLOCKED", "Esta conta foi bloqueada pela administração.");
    return this.startSession(account.id, false);
  }

  async ownsGoogleIdentity(userId: string, subject: string) {
    const account = await this.accounts.findGoogleAccount(subject);
    return account?.id === userId && !account.blockedAt;
  }

  linkGoogle(userId: string, profile: { email: string; subject: string }) {
    return this.accounts.linkGoogleAccount(userId, profile.email, profile.subject);
  }

  private async startSession(userId: string, remember: boolean) {
    const refresh = token();
    const expiresAt = new Date(Date.now() + (remember ? 30 : 1) * DAY);
    const session = await this.accounts.createSession(userId, digest(refresh), remember, expiresAt);
    if (!session) throw new IdentityError("ACCOUNT_BLOCKED", "Esta conta foi bloqueada pela administração.");
    return { user: accountView(session.user), id: session.id, refresh, expiresAt, remember };
  }

  async refresh(previous: string | undefined) {
    if (!previous) throw new IdentityError("INVALID_CREDENTIALS", "Sessão expirada.");
    const refresh = token();
    const session = await this.accounts.rotateSession(digest(previous), digest(refresh), new Date());
    if (!session) throw new IdentityError("INVALID_CREDENTIALS", "Sessão expirada.");
    return { id: session.id, user: accountView(session.user), refresh, expiresAt: session.expiresAt, remember: session.remember };
  }

  async currentUser(id: string, subject: string) {
    const session = await this.accounts.findSession(id, new Date());
    if (!session || session.user.id !== subject) throw new IdentityError("INVALID_CREDENTIALS", "Sessão expirada.");
    return accountView(session.user);
  }

  async logout(id?: string, refresh?: string) {
    await this.accounts.revokeSession(id, refresh && digest(refresh));
  }
}

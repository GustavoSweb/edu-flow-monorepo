import type { SessionUser } from "@eduflow/contracts";

export type Account = SessionUser & { passwordHash: string; emailVerifiedAt: Date | null; blockedAt: Date | null };
export type Session = { id: string; refreshHash: string; remember: boolean; expiresAt: Date; user: Account };
export type Verification = { verificationTokenHash: string; verificationExpiresAt: Date };
export type NewAccount = Pick<Account, "name" | "email" | "passwordHash"> & Verification & { termsAcceptedAt: Date };

export type NewGoogleAccount = Pick<NewAccount, "name" | "email" | "passwordHash" | "termsAcceptedAt"> & { googleSubject: string; emailVerifiedAt: Date };

export class IdentityError extends Error {
  constructor(readonly code: "INVALID_CREDENTIALS" | "ACCOUNT_BLOCKED" | "EMAIL_UNVERIFIED" | "EMAIL_TAKEN" | "INVALID_VERIFICATION" | "MAIL_UNAVAILABLE", message: string) {
    super(message);
  }
}

export abstract class IdentityRepository {
  abstract findGoogleAccount(subject: string): Promise<Account | null>;
  abstract createGoogleAccount(account: NewGoogleAccount): Promise<Account | null>;
  abstract linkGoogleAccount(userId: string, email: string, subject: string): Promise<boolean>;
  abstract findAccount(email: string): Promise<Account | null>;
  abstract createAccount(account: NewAccount): Promise<Account | null>;
  abstract updateVerification(id: string, verification: Verification): Promise<boolean>;
  abstract confirmEmail(hash: string, now: Date): Promise<boolean>;
  abstract createSession(userId: string, refreshHash: string, remember: boolean, expiresAt: Date): Promise<{ id: string; user: Account } | null>;
  abstract findSession(id: string, now: Date): Promise<Session | null>;
  abstract rotateSession(hash: string, nextHash: string, now: Date): Promise<Session | null>;
  abstract revokeSession(id: string | undefined, refreshHash: string | undefined): Promise<void>;
}

export abstract class PasswordHasher {
  abstract hash(password: string): Promise<string>;
  abstract verify(hash: string, password: string): Promise<boolean>;
}

export abstract class VerificationMailer {
  abstract send(email: string, token: string): Promise<void>;
}

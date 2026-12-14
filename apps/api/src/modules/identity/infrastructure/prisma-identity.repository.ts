import { Inject, Injectable } from "@nestjs/common";
import { PrismaService } from "../../../prisma";
import { IdentityRepository, type NewAccount, type NewGoogleAccount, type Verification } from "../domain/identity";

@Injectable()
export class PrismaIdentityRepository extends IdentityRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) { super(); }

  findGoogleAccount(googleSubject: string) {
    return this.db.user.findUnique({ where: { googleSubject, erasedAt: null } });
  }

  async createGoogleAccount(data: NewGoogleAccount) {
    const [account] = await this.db.user.createManyAndReturn({ data, skipDuplicates: true });
    return account ?? null;
  }

  async linkGoogleAccount(id: string, email: string, googleSubject: string) {
    const { count } = await this.db.user.updateMany({
      where: { id, email, emailVerifiedAt: { not: null }, blockedAt: null, erasedAt: null,
        OR: [{ googleSubject: null }, { googleSubject }] },
      data: { googleSubject },
    });
    return count === 1;
  }

  findAccount(email: string) {
    return this.db.user.findUnique({ where: { email } });
  }

  async createAccount(data: NewAccount) {
    const [account] = await this.db.user.createManyAndReturn({ data, skipDuplicates: true });
    return account ?? null;
  }

  async updateVerification(id: string, data: Verification) {
    const { count } = await this.db.user.updateMany({ where: { id, emailVerifiedAt: null, blockedAt: null }, data });
    return count === 1;
  }

  async confirmEmail(verificationTokenHash: string, now: Date) {
    const { count } = await this.db.user.updateMany({
      where: { verificationTokenHash, emailVerifiedAt: null, blockedAt: null, verificationExpiresAt: { gt: now } },
      data: { emailVerifiedAt: now, verificationTokenHash: null, verificationExpiresAt: null },
    });
    return count === 1;
  }

  createSession(userId: string, refreshHash: string, remember: boolean, expiresAt: Date) {
    return this.db.$transaction(async (db) => {
      await db.$queryRaw`SELECT id FROM users WHERE id = ${userId}::uuid FOR UPDATE`;
      const user = await db.user.findUnique({ where: { id: userId, blockedAt: null } });
      if (!user) return null;
      const { id } = await db.session.create({ data: { userId, refreshHash, remember, expiresAt }, select: { id: true } });
      return { id, user };
    });
  }

  findSession(id: string, now: Date) {
    return this.db.session.findFirst({ where: { id, expiresAt: { gt: now }, user: { blockedAt: null } }, include: { user: true } });
  }

  async rotateSession(refreshHash: string, nextHash: string, now: Date) {
    const [session] = await this.db.session.updateManyAndReturn({
      where: { refreshHash, expiresAt: { gt: now }, user: { blockedAt: null } },
      data: { refreshHash: nextHash },
      include: { user: true },
    });
    return session ?? null;
  }

  async revokeSession(id: string | undefined, refreshHash: string | undefined) {
    if (!id && !refreshHash) return;
    await this.db.session.deleteMany({ where: { OR: [...(id ? [{ id }] : []), ...(refreshHash ? [{ refreshHash }] : [])] } });
  }
}

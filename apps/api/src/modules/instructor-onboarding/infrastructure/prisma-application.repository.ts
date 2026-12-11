import { Inject, Injectable } from "@nestjs/common";
import type { ApplicationStatus, InstructorApplicationInput } from "@eduflow/contracts";
import { PrismaService } from "../../../prisma";
import type { Prisma } from "../../../generated/prisma/client";
import { applicationDecided } from "../../notifications";
import { ApplicationRepository, OnboardingError, assertCanApply, retryAt, type Decision, type StoredSample } from "../domain/onboarding";

const include = { applicant: { select: { name: true, email: true } } } as const;
const newest = [{ submittedAt: "desc" }, { id: "desc" }] as const;

async function lockApplicant(db: Prisma.TransactionClient, userId: string) {
  const [user] = await db.$queryRaw<Array<{ role: string }>>`SELECT role::text FROM users WHERE id = ${userId}::uuid AND blocked_at IS NULL FOR UPDATE`;
  if (user?.role !== "STUDENT") throw new OnboardingError("APPLICATION_CONFLICT", "Apenas alunos podem passar pela aprovação de instrutor.");
}

@Injectable()
export class PrismaApplicationRepository extends ApplicationRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaService) { super(); }

  latest(applicantId: string) {
    return this.db.instructorApplication.findFirst({ where: { applicantId }, include, orderBy: [...newest] });
  }

  list(status?: ApplicationStatus) {
    return this.db.instructorApplication.findMany({ where: { status }, include, orderBy: [...newest] });
  }

  find(id: string) {
    return this.db.instructorApplication.findUnique({ where: { id }, include });
  }

  submit(applicantId: string, input: InstructorApplicationInput, sample: StoredSample) {
    return this.db.$transaction(async (db) => {
      await lockApplicant(db, applicantId);
      const now = new Date();
      assertCanApply(await db.instructorApplication.findFirst({ where: { applicantId }, include, orderBy: [...newest] }), now);
      const { area, boards, experience, link, sampleFile } = input;
      return db.instructorApplication.create({
        data: { applicantId, area, boards, experience, link, sampleFile, sampleKey: sample.key, sampleSeconds: sample.seconds, termsAcceptedAt: now },
        include,
      });
    });
  }

  decide(reviewerId: string, id: string, decision: Decision) {
    return this.db.$transaction(async (db) => {
      const application = await db.instructorApplication.findUnique({ where: { id }, select: { applicantId: true } });
      if (!application) throw new OnboardingError("APPLICATION_NOT_FOUND", "Solicitação não encontrada.");
      await lockApplicant(db, application.applicantId);
      const [updated] = await db.instructorApplication.updateManyAndReturn({
        where: { id, status: "REVIEW" },
        data: { ...decision, reviewerId, decidedAt: new Date() },
        include,
      });
      if (!updated) throw new OnboardingError("APPLICATION_CONFLICT", "Esta solicitação já foi decidida.");
      if (decision.status === "APPROVED") {
        await db.user.update({ where: { id: application.applicantId }, data: { role: "INSTRUCTOR" } });
      }
      await applicationDecided(db, updated, updated.decidedAt && updated.status === "REJECTED"
        ? retryAt(updated.decidedAt).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }) : undefined);
      return updated;
    });
  }
}

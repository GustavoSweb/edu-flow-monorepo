import type { ApplicationStatus, InstructorApplicationInput, SampleUpload, SampleContentTypeSchema } from "@eduflow/contracts";
import type { z } from "zod";

export type Decision = { status: "APPROVED" } | { status: "REJECTED"; reason: string };
export type SampleContentType = z.infer<typeof SampleContentTypeSchema>;
export type StoredSample = { key: string; seconds: number };
export type Application = {
  id: string;
  applicant: { name: string; email: string };
  area: string;
  boards: string[];
  experience: string;
  link: string;
  sampleKey: string;
  sampleFile: string;
  sampleSeconds: number;
  status: ApplicationStatus;
  submittedAt: Date;
  decidedAt: Date | null;
  reason: string | null;
};

export class OnboardingError extends Error {
  constructor(readonly code: "APPLICATION_CONFLICT" | "APPLICATION_NOT_FOUND" | "INVALID_SAMPLE", message: string) {
    super(message);
  }
}

export abstract class ApplicationRepository {
  abstract latest(applicantId: string): Promise<Application | null>;
  abstract list(status?: ApplicationStatus): Promise<Application[]>;
  abstract find(id: string): Promise<Application | null>;
  abstract submit(applicantId: string, input: InstructorApplicationInput, sample: StoredSample): Promise<Application>;
  abstract decide(reviewerId: string, id: string, decision: Decision): Promise<Application>;
}

export abstract class SampleStorage {
  abstract prepare(applicantId: string, contentType: SampleContentType): Promise<SampleUpload>;
  abstract finalize(applicantId: string, uploadId: string): Promise<StoredSample>;
  abstract remove(key: string): Promise<void>;
  abstract playback(key: string): Promise<string>;
}

export function retryAt(decidedAt: Date) {
  return new Date(decidedAt.getTime() + 30 * 86_400_000);
}

export function assertCanApply(previous: Application | null, now: Date) {
  if (previous?.status === "REVIEW") {
    throw new OnboardingError("APPLICATION_CONFLICT", "Você já tem uma solicitação em análise.");
  }
  if (previous?.status === "APPROVED" || (previous?.decidedAt && retryAt(previous.decidedAt) > now)) {
    throw new OnboardingError("APPLICATION_CONFLICT", "Sua conta ainda não pode enviar uma nova solicitação.");
  }
}

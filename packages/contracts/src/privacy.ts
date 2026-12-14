import { z } from "zod";

export const DeletionRequestSchema = z.union([
  z.object({ password: z.string().min(1).max(128), confirm: z.literal(true) }).strict(),
  z.object({ google: z.literal(true), confirm: z.literal(true) }).strict(),
]);
export const PrivacyDecisionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("REVIEW") }).strict(),
  z.object({ action: z.literal("APPROVE"), confirm: z.literal(true), successorId: z.uuid().optional() }).strict(),
  z.object({ action: z.literal("DENY"), note: z.string().trim().min(10).max(1500) }).strict(),
]);
export const PrivacyStateSchema = z.enum(["REQUESTED", "IN_REVIEW", "ERASING", "COMPLETED", "DENIED", "CANCELED"]);
export type PrivacyDecision = z.infer<typeof PrivacyDecisionSchema>;
export type PrivacyState = z.infer<typeof PrivacyStateSchema>;
export type PrivacyRequestDto = {
  id: string; status: PrivacyState; requestedAt: string; updatedAt: string; note: string | null;
};
export type PrivacyReviewDto = PrivacyRequestDto & { account: { id: string; name: string; email: string } | null };

export const PrivacyRetentionDecisionSchema = z.discriminatedUnion("outcome", [
  z.object({
    outcome: z.literal("DISCARDED"), evidence: z.string().trim().regex(/^[A-Za-z0-9._:/-]{3,120}$/),
  }).strict(),
  z.object({
    outcome: z.literal("NOT_FOUND"), evidence: z.string().trim().regex(/^[A-Za-z0-9._:/-]{3,120}$/),
  }).strict(),
  z.object({
    outcome: z.literal("REQUIRED_RETENTION"), evidence: z.string().trim().regex(/^[A-Za-z0-9._:/-]{3,120}$/),
    reviewAt: z.iso.datetime(),
  }).strict(),
]);
export type PrivacyRetentionTaskDto = {
  id: string; requestId: string; target: "BACKUP" | "SMTP" | "STRIPE"; references: string[];
  dueAt: string; outcome: z.infer<typeof PrivacyRetentionDecisionSchema>["outcome"] | null;
  evidence: string | null; reviewedAt: string | null;
};

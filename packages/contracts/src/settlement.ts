import { z } from "zod";

export const RefundRequestSchema = z.object({
  reason: z.enum(["NOT_AS_DESCRIBED", "TECHNICAL_ISSUE", "GAVE_UP", "OTHER"]).optional(),
  details: z.string().trim().max(2000).optional(),
}).strict();
export const RefundRejectionSchema = z.object({ note: z.string().trim().min(10).max(2000) }).strict();
export const ConnectAccountSchema = z.object({ accountId: z.string().trim().regex(/^acct_[A-Za-z0-9]{5,64}$/) }).strict();
export type RefundRequest = z.infer<typeof RefundRequestSchema>;
export type RefundStatus = "REQUESTED" | "APPROVED" | "PROCESSING" | "REJECTED" | "COMPLETED" | "FAILED";
export type RefundDto = {
  id: string; orderId: string; slug: string; course: string; amountCents: number; status: RefundStatus;
  automatic: boolean; progress: number; reason: RefundRequest["reason"] | null;
  details: string | null; note: string | null; requestedAt: string; resolvedAt: string | null;
};
export type PayoutDto = {
  id: string; orderId: string; course: string; instructor: string; grossCents: number; platformFeeCents: number;
  gatewayFeeCents: number | null; netCents: number | null; scheduledFor: string; transferredAt: string | null;
  status: "SCHEDULED" | "PROCESSING" | "TRANSFERRED" | "CANCELED" | "REVERSAL_PENDING" | "REVERSED";
  issue: string | null;
};
export type ConnectInstructorDto = { id: string; name: string; accountId: string | null };

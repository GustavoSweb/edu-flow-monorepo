import { z } from "zod";
import type { RefundStatus } from "./settlement";
import type { PracticeExercise } from "./practice";
import type { LessonKind } from "./course-authoring";

const code = z.string().trim().toUpperCase().regex(/^[A-Z0-9]{4,16}$/, "Use de 4 a 16 letras ou números.");
export const CreateCouponSchema = z.object({
  code,
  percent: z.number().int().min(1).max(100),
  maxUses: z.number().int().min(1).max(1_000_000).optional(),
  expiresAt: z.iso.datetime().optional(),
});
export const CheckoutQuoteSchema = z.object({
  slug: z.string().min(1).max(140),
  coupon: code.optional(),
});
export const CreateOrderSchema = CheckoutQuoteSchema.extend({ method: z.enum(["PIX", "CARD", "FREE"]) });
export type CreateCoupon = z.infer<typeof CreateCouponSchema>;
export type CreateOrder = z.infer<typeof CreateOrderSchema>;
export type CheckoutQuote = z.infer<typeof CheckoutQuoteSchema>;
export const StartSubscriptionSchema = CheckoutQuoteSchema.pick({ slug: true }).strict();
export type CourseSubscriptionDto = {
  id: string; status: "PENDING" | "ACTIVE" | "ENDING" | "ENDED";
  monthlyCents: number; paidThrough: string | null; courseTitle: string; courseSlug: string;
};
export type CouponDto = { id: string; code: string; percent: number; used: number; maxUses: number | null; expiresAt: string | null; active: boolean };
export type QuoteDto = { originalCents: number; discountCents: number; totalCents: number; coupon: string | null; paymentsEnabled: boolean };
export type OrderDto = Pick<QuoteDto, "originalCents" | "discountCents" | "totalCents"> & {
  id: string; courseSlug: string; courseTitle: string; method: CreateOrder["method"];
  status: "PENDING" | "PAID" | "FREE" | "CANCELED" | "REFUND_REQUESTED" | "REFUNDED";
  createdAt: string; expiresAt: string | null; accessUntil: string | null;
  refundStatus: RefundStatus | null;
};
export type OrderCheckoutDto = { order: OrderDto; clientSecret: string | null };
export type EnrollmentDto = {
  enrollmentId: string;
  slug: string; title: string; examBoard: string; modulesCount: number; accessUntil: string;
  progress: CourseProgressDto;
};
export type CourseProgressDto = {
  completed: number; total: number; percent: number;
  certificate: "PENDING" | "ISSUED" | null;
};
export type EnrolledCourseDto = EnrollmentDto & {
  modules: { id: string; title: string; lessons: { id: string; title: string; completed: boolean }[] }[];
};
export type EnrolledLessonDto = {
  practice?: PracticeExercise;
  title: string; description: string; kind: LessonKind;
  content: string; assetUrl: string | null; assetName: string | null; allowDownload: boolean;
  completed: boolean;
};

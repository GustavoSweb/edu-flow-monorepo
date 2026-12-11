import { z } from "zod";
import { RoleSchema, type Role } from "./auth";
import type { OrderDto } from "./commerce";
import type { RefundStatus } from "./settlement";

const pagination = { page: z.coerce.number().int().min(1).max(100_000).default(1), q: z.string().trim().max(150).optional() };
export const AdminUsersQuerySchema = z.object({
  ...pagination, role: RoleSchema.optional(), status: z.enum(["ACTIVE", "BLOCKED"]).optional(),
});
export const AdminRoleSchema = z.object({ role: RoleSchema }).strict();
export const AdminOrderStatusSchema = z.enum(["PENDING", "PAID", "FREE", "CANCELED", "REFUND_REQUESTED", "REFUNDED", "DECLINED"]);
export const AdminOrdersQuerySchema = z.object({
  ...pagination, status: AdminOrderStatusSchema.optional(), method: z.enum(["PIX", "CARD", "FREE"]).optional(),
  from: z.iso.date().optional(), to: z.iso.date().optional(),
}).refine(({ from, to }) => !from || !to || from <= to, "A data final deve ser igual ou posterior à inicial.");

export type AdminUsersQuery = z.infer<typeof AdminUsersQuerySchema>;
export type AdminOrdersQuery = z.infer<typeof AdminOrdersQuerySchema>;
export type AdminOrderStatus = z.infer<typeof AdminOrderStatusSchema>;
export type AdminPageDto<T> = { items: T[]; page: number; pageSize: number; total: number };
export type AdminUserDto = { id: string; name: string; email: string; role: Role; blockedAt: string | null; createdAt: string };
export type AdminOrderDto = {
  id: string; buyer: { name: string; email: string }; course: string; method: OrderDto["method"];
  status: AdminOrderStatus; totalCents: number; createdAt: string;
};
export type AdminOrderDetailDto = AdminOrderDto & {
  originalCents: number; discountCents: number; coupon: string | null; stripeIntentId: string | null;
  confirmedAt: string | null; expiresAt: string | null; paymentFailedAt: string | null; canceledAt: string | null;
  enrollment: { enrolledAt: string; accessUntil: string; revokedAt: string | null } | null;
  refund: { status: RefundStatus; requestedAt: string; resolvedAt: string | null } | null;
  receipt: { sentAt: string | null; pending: boolean } | null;
};

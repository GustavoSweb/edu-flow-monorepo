import type { AdminOrderDetailDto, AdminOrderDto, AdminOrdersQuery, AdminPageDto, AdminUserDto, AdminUsersQuery } from "@eduflow/contracts";
import { notFound } from "next/navigation";
import { ApiRequestError } from "@/shared/api";
import { authenticatedHttp } from "@/shared/server-api";

export function adminQuery(query: AdminUsersQuery | AdminOrdersQuery) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value && (key !== "page" || value !== 1)) params.set(key, String(value));
  }
  return params.toString();
}

export const listAdminUsers = (query: AdminUsersQuery) =>
  authenticatedHttp<AdminPageDto<AdminUserDto>>(`/admin/users?${adminQuery(query)}`);

export const listAdminOrders = (query: AdminOrdersQuery) =>
  authenticatedHttp<AdminPageDto<AdminOrderDto>>(`/admin/orders?${adminQuery(query)}`);

export async function loadAdminOrder(id: string) {
  try {
    return await authenticatedHttp<AdminOrderDetailDto>(`/admin/orders/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status)) notFound();
    throw error;
  }
}

import type { ConnectInstructorDto, PayoutDto, RefundDto } from "@eduflow/contracts";
import { ApiRequestError } from "@/shared/api";
import { authenticatedHttp } from "@/shared/server-api";

export async function getRefund(id: string) {
  try {
    return await authenticatedHttp<RefundDto>(`/orders/${encodeURIComponent(id)}/refund`);
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status)) return null;
    throw error;
  }
}

export const getRefundsForReview = () => authenticatedHttp<RefundDto[]>("/admin/refunds");
export const getConnectInstructors = () => authenticatedHttp<ConnectInstructorDto[]>("/admin/connect-accounts");
export const getPayouts = (admin = false) => authenticatedHttp<PayoutDto[]>(admin ? "/admin/payouts" : "/me/payouts");

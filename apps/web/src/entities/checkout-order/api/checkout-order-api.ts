import type { OrderDto, QuoteDto } from "@eduflow/contracts";
import { ApiRequestError } from "@/shared/api";
import { authenticatedHttp } from "@/shared/server-api";

export const quoteCourse = (slug: string, coupon?: string) => authenticatedHttp<QuoteDto>(
  "/cart/coupon", { method: "POST", body: JSON.stringify({ slug, coupon }) },
);

export const getOrdersForBuyer = () => authenticatedHttp<OrderDto[]>("/orders");

export async function getBuyerOrder(id: string) {
  try {
    return await authenticatedHttp<OrderDto>(`/orders/${encodeURIComponent(id)}`);
  } catch (error) {
    if (error instanceof ApiRequestError && [400, 404].includes(error.status)) return null;
    throw error;
  }
}

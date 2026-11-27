import { fromApi } from "@/shared/api";
import { MOCK_ALL_ORDERS, MOCK_MY_ORDERS, MOCK_REFUNDS, type Order } from "./model";

export const getMyOrders = () => fromApi("/me/orders", () => MOCK_MY_ORDERS);
export const getMyOrder = (id: string) => fromApi<Order | null>(`/me/orders/${id}`, () => MOCK_MY_ORDERS.find((o) => o.id === id) ?? null);
export const getOrders = () => fromApi("/admin/orders", () => MOCK_ALL_ORDERS);
export const getOrder = (id: string) => fromApi<Order | null>(`/admin/orders/${id}`, () => MOCK_ALL_ORDERS.find((o) => o.id === id) ?? null);
export const getRefunds = () => fromApi("/admin/refunds", () => MOCK_REFUNDS);

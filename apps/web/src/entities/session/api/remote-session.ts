import type { SessionUser } from "@eduflow/contracts";
import { ApiRequestError, http } from "@/shared/api";

export async function getRemoteSession(cookie: string) {
  try {
    return await http<SessionUser>("/auth/me", { headers: { cookie }, cache: "no-store" });
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 401) return null;
    throw error;
  }
}

import { cookies } from "next/headers";
import { SESSION_COOKIE } from "@/shared/config";
import { http } from "@/shared/api";

export async function authenticatedHttp<T>(path: string, init: RequestInit = {}) {
  const access = (await cookies()).get(SESSION_COOKIE)?.value;
  return http<T>(path, { ...init, cache: "no-store", headers: access ? { cookie: `${SESSION_COOKIE}=${access}` } : {} });
}

"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { REFRESH_COOKIE, SESSION_COOKIE } from "@/entities/session";
import { http } from "@/shared/api";
import { env } from "@/shared/config";

export async function endSession() {
  const jar = await cookies();
  if (!env.useMocks) {
    const cookie = [SESSION_COOKIE, REFRESH_COOKIE]
      .flatMap((name) => jar.has(name) ? [`${name}=${jar.get(name)?.value}`] : []).join("; ");
    await http("/auth/logout", { method: "POST", headers: { cookie } });
    jar.delete(REFRESH_COOKIE);
  }
  jar.delete(SESSION_COOKIE);
  redirect("/");
}

"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE } from "@/entities/session";

export async function endSession() {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/");
}

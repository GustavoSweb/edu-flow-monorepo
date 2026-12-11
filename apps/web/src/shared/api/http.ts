import type { ApiResponse } from "@eduflow/contracts";
import { env } from "@/shared/config";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Cliente HTTP da API: envia cookies de sessão e desembrulha { data, error, message }. */
export async function http<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    const sameOrigin = path === "/me" || /^\/(auth|orders|subscriptions|cart|questions|me\/(?:instructor-application|enrollments|assessments|performance|payouts|notifications|deletion-request|data-export)|admin\/(?:instructor-applications|refunds|payouts|connect-accounts|users|orders|privacy)|(?:admin|instructor)\/courses)(?:[/?]|$)/.test(path);
    const url = typeof window !== "undefined" && sameOrigin ? `/api${path}` : `${env.apiUrl}${path}`;
    res = await fetch(url, {
      ...init,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...init.headers },
    });
  } catch {
    throw new ApiRequestError("Não foi possível conectar. Verifique sua internet e tente de novo.", "NETWORK", 0);
  }
  const body = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !body || body.error) {
    throw new ApiRequestError(
      body?.message ?? "Algo deu errado. Tente de novo em instantes.",
      body?.error?.code ?? "UNKNOWN",
      res.status,
    );
  }
  return body.data as T;
}

export const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Lê da API real ou, no modo de dados de exemplo, devolve o mock (mesmo formato do contrato). */
export async function fromApi<T>(path: string, mock: () => T): Promise<T> {
  return env.useMocks ? mock() : http<T>(path);
}

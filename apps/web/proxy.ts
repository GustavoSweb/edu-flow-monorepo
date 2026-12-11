import { NextResponse, type NextRequest } from "next/server";
import { getRemoteSession, isRole, PROTECTED, REFRESH_COOKIE, SESSION_COOKIE } from "@/entities/session";
import { env } from "@/shared/config";
import type { ApiResponse, SessionUser } from "@eduflow/contracts";

/**
 * Proteção de rotas por perfil (Next 16: proxy substitui o middleware).
 * Sem sessão → /entrar?next=…; perfil sem permissão → T05 (403).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rule = PROTECTED.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`));
  if (!rule) return NextResponse.next();

  let role = request.cookies.get(SESSION_COOKIE)?.value;
  let refreshedCookies: string[] = [];
  if (!env.useMocks) {
    role = role ? (await getRemoteSession(`${SESSION_COOKIE}=${role}`))?.role : undefined;
    const refresh = request.cookies.get(REFRESH_COOKIE)?.value;
    if (!role && refresh) {
      const response = await fetch(`${env.apiUrl}/auth/refresh`, {
        method: "POST", headers: { cookie: `${REFRESH_COOKIE}=${refresh}` }, cache: "no-store",
      });
      if (response.ok) {
        const result: ApiResponse<SessionUser> = await response.json();
        role = result.data?.role;
        refreshedCookies = response.headers.getSetCookie();
        for (const cookie of refreshedCookies) {
          const pair = cookie.split(";", 1)[0];
          const separator = pair?.indexOf("=") ?? -1;
          if (pair && separator > 0) request.cookies.set(pair.slice(0, separator), pair.slice(separator + 1));
        }
      } else if (response.status !== 401) {
        return new NextResponse("Serviço de autenticação indisponível.", { status: 503 });
      }
    }
  }
  if (!isRole(role)) {
    const url = new URL("/entrar", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  const options = { request: { headers: new Headers(request.headers) } };
  const roles = !env.useMocks && rule.prefix === "/instrutor" ? ["INSTRUCTOR"] : rule.roles;
  const response = roles.includes(role)
    ? NextResponse.next(options)
    : NextResponse.rewrite(new URL("/acesso-negado", request.url), { ...options, status: 403 });
  for (const cookie of refreshedCookies) response.headers.append("Set-Cookie", cookie);
  return response;
}

export const config = {
  matcher: ["/((?!_next/|api/|icon.svg|favicon.ico|cursos$).*)"],
};

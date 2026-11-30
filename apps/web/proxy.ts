import { NextResponse, type NextRequest } from "next/server";
import { isRole, PROTECTED, SESSION_COOKIE } from "@/entities/session";

/**
 * Proteção de rotas por perfil (Next 16: proxy substitui o middleware).
 * Sem sessão → /entrar?next=…; perfil sem permissão → T05 (403).
 */
export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const rule = PROTECTED.find((r) => pathname === r.prefix || pathname.startsWith(`${r.prefix}/`));
  if (!rule) return NextResponse.next();

  const role = request.cookies.get(SESSION_COOKIE)?.value;
  if (!isRole(role)) {
    const url = new URL("/entrar", request.url);
    url.searchParams.set("next", pathname + search);
    return NextResponse.redirect(url);
  }
  if (!rule.roles.includes(role)) {
    return NextResponse.rewrite(new URL("/acesso-negado", request.url), { status: 403 });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/|api/|icon.svg|favicon.ico).*)"],
};

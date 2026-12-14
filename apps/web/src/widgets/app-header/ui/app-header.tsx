"use client";

import type { Role } from "@eduflow/contracts";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoutButton } from "@/features/logout";
import { cn } from "@/shared/lib";
import { NotificationLink } from "./notification-link";
import { Avatar, ButtonLink, Container, IconPlus, Logo } from "@/shared/ui";

type NavItem = { href: string; label: string; also?: string[] };

const NAV: Record<Role, NavItem[]> = {
  STUDENT: [
    { href: "/meus-cursos", label: "Meus cursos", also: ["/pedidos", "/quero-ser-instrutor"] },
    { href: "/questoes", label: "Questões" },
    { href: "/desempenho", label: "Desempenho" },
    { href: "/certificados", label: "Certificados" },
    { href: "/cursos", label: "Catálogo" },
  ],
  INSTRUCTOR: [
    { href: "/instrutor", label: "Início" },
    { href: "/instrutor/cursos", label: "Meus cursos" },
    { href: "/instrutor/resultados", label: "Resultados" },
    { href: "/instrutor/cupons", label: "Cupons" },
    { href: "/cursos", label: "Catálogo" },
  ],
  ADMIN: [
    { href: "/admin", label: "Visão geral" },
    { href: "/admin/usuarios", label: "Usuários", also: ["/admin/solicitacoes"] },
    { href: "/admin/cursos", label: "Cursos" },
    { href: "/admin/pedidos", label: "Pedidos", also: ["/admin/reembolsos", "/admin/repasses"] },
    { href: "/admin/metricas", label: "Métricas" },
    { href: "/admin/questoes", label: "Questões" },
    { href: "/cursos", label: "Catálogo" },
  ],
};

const MENU: Record<Role, NavItem[]> = {
  STUDENT: [
    { href: "/pedidos", label: "Meus pedidos" },
    { href: "/quero-ser-instrutor", label: "Quero ser instrutor" },
  ],
  INSTRUCTOR: [
    { href: "/instrutor/cursos/novo", label: "Novo curso" },
    { href: "/meus-cursos", label: "Área do aluno" },
    { href: "/pedidos", label: "Meus pedidos" },
  ],
  ADMIN: [
    { href: "/admin/reembolsos", label: "Reembolsos" },
    { href: "/admin/privacidade", label: "Solicitações de privacidade" },
    { href: "/admin/solicitacoes", label: "Solicitações de instrutor" },
  ],
};

/** Item ativo = o que tiver a raiz mais longa que casa com a URL (/admin não engole /admin/usuarios). */
function activeItem(pathname: string, nav: NavItem[]) {
  let best: { href: string; len: number } | undefined;
  for (const item of nav) {
    for (const root of [item.href, ...(item.also ?? [])]) {
      if ((pathname === root || pathname.startsWith(`${root}/`)) && root.length > (best?.len ?? -1)) best = { href: item.href, len: root.length };
    }
  }
  return best?.href;
}

/** Cabeçalho das áreas logadas; o menu muda com o perfil (aluno, instrutor, admin). */
export function AppHeader({ role, initials, name }: { role: Role; initials: string; name: string }) {
  const pathname = usePathname();
  const nav = NAV[role];
  const activeHref = activeItem(pathname, nav);

  return (
    <header className="sticky top-0 z-20 border-b border-border bg-bg/90 backdrop-blur">
      <Container className="flex h-16 items-center gap-2 sm:gap-8">
        <Logo href={nav[0]?.href} />
        <nav aria-label="Principal" className="hidden lg:block">
          <ul className="flex items-center gap-6">
            {nav.map((item) => {
              const active = item.href === activeHref;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "border-b-2 py-5 text-[15px] whitespace-nowrap no-underline transition-colors",
                      active ? "border-action font-semibold text-fg" : "border-transparent text-muted hover:text-fg",
                    )}
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <NotificationLink />
          {role === "INSTRUCTOR" && (
            <ButtonLink href="/instrutor/cursos/novo" size="sm" className="hidden sm:inline-flex">
              <IconPlus size={18} /> Novo curso
            </ButtonLink>
          )}
          {role === "ADMIN" && <span className="rounded-full bg-accent px-3 py-1 font-mono text-[11px] font-bold tracking-[0.08em] text-on-accent">ADMIN</span>}
          <details className="group relative">
            <summary className="list-none rounded-full [&::-webkit-details-marker]:hidden" aria-label={`Menu da conta de ${name}`}>
              <Avatar initials={initials} className="cursor-pointer ring-offset-2 group-open:ring-2 group-open:ring-focus" />
            </summary>
            <div className="absolute right-0 mt-2 w-60 rounded-md border border-border bg-surface p-2 shadow-2">
              <p className="px-3 py-2 text-sm font-semibold">{name}</p>
              <ul className="border-t border-border pt-1">
                {MENU[role].map((m) => (
                  <li key={m.href}>
                    <Link href={m.href} className="block rounded px-3 py-2 text-sm text-fg no-underline hover:bg-sunken">
                      {m.label}
                    </Link>
                  </li>
                ))}
                <li className="lg:hidden">
                  {nav.map((m) => (
                    <Link key={m.href} href={m.href} className="block rounded px-3 py-2 text-sm text-fg no-underline hover:bg-sunken">
                      {m.label}
                    </Link>
                  ))}
                </li>
                <li>
                  <Link href="/minha-conta/privacidade" className="block rounded px-3 py-2 text-sm text-fg no-underline hover:bg-sunken">
                    Privacidade e dados pessoais
                  </Link>
                </li>
                <li className="mt-1 border-t border-border pt-1 [&_button]:w-full [&_button]:rounded [&_button]:px-3 [&_button]:py-2 [&_button]:text-left [&_button]:text-sm [&_button]:text-error [&_button:hover]:bg-error-soft">
                  <LogoutButton />
                </li>
              </ul>
            </div>
          </details>
        </div>
      </Container>
    </header>
  );
}

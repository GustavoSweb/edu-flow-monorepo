import type { ReactNode } from "react";
import { requireSession } from "@/entities/session";
import { AppHeader } from "./app-header";

/** Moldura das áreas logadas: cabeçalho do perfil + conteúdo. */
export async function AppShell({ children }: { children: ReactNode }) {
  const user = await requireSession();
  return (
    <>
      <AppHeader role={user.role} initials={user.initials} name={user.name} />
      <main id="conteudo" className="pb-20">
        {children}
      </main>
    </>
  );
}

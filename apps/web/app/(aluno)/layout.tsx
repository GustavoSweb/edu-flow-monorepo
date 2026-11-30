import type { ReactNode } from "react";
import { AppShell } from "@/widgets/app-header";

export default function StudentLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

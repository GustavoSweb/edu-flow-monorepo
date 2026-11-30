import type { ReactNode } from "react";
import { AppShell } from "@/widgets/app-header";

export default function InstructorLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

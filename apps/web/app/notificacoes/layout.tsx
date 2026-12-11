import type { ReactNode } from "react";
import { AppShell } from "@/widgets/app-header";

export default function NotificationsLayout({ children }: { children: ReactNode }) {
  return <AppShell>{children}</AppShell>;
}

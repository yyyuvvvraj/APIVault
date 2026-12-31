import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin-shell";
import { requireAdmin } from "@/lib/admin-auth";

export default async function AdminConsoleLayout({ children }: { children: ReactNode }) {
  const session = await requireAdmin();
  return <AdminShell name={session.user.name || "APIVault admin"} email={session.user.email}>{children}</AdminShell>;
}

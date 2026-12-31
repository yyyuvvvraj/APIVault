import type { ReactNode } from "react";
import { AdminShell } from "@/components/admin-shell";
import { requireSourceReviewer } from "@/lib/admin-auth";

export default async function SourceReviewLayout({ children }: { children: ReactNode }) {
  const session = await requireSourceReviewer();
  return (
    <AdminShell name={session.user.name || "APIVault reviewer"} email={session.user.email} reviewerOnly={!session.isAdmin}>
      {children}
    </AdminShell>
  );
}

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { canReviewSources, hasAdminRole } from "@/lib/admin-role";

async function requireSession() {
  const session = await auth.api.getSession({
    headers: await headers(),
  });

  if (!session?.user) {
    redirect("/admin/login");
  }

  const role = "role" in session.user ? session.user.role : undefined;
  return { session, role };
}

export async function requireAdmin() {
  const { session, role } = await requireSession();
  if (!hasAdminRole(role)) {
    // A source reviewer has one page. Send them there instead of to an error.
    redirect(canReviewSources(role) ? "/admin/review-queue?view=attest" : "/admin/login?error=not-authorized");
  }

  return session;
}

/** Allows administrators and the limited source-reviewer role. */
export async function requireSourceReviewer() {
  const { session, role } = await requireSession();
  if (!canReviewSources(role)) {
    redirect("/admin/login?error=not-authorized");
  }

  return { ...session, isAdmin: hasAdminRole(role) };
}

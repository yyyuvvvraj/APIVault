/**
 * Reject browser mutations that come from another site.
 *
 * Behind a proxy the standalone server reports its bind address (0.0.0.0) in
 * request.url, so the public origin has to come from configuration. This is the
 * same value Better Auth trusts for sign-in. Host headers are not consulted.
 */
export function hasSameOrigin(
  request: Request,
  publicUrl: string | undefined = process.env.BETTER_AUTH_URL,
): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).origin === new URL(publicUrl || request.url).origin;
  } catch {
    return false;
  }
}

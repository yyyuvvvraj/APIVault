/** Limited role: may only attest official sources in the verification queue. */
export const SOURCE_REVIEWER_ROLE = "reviewer";

function hasRole(role: unknown, expected: string): boolean {
  return typeof role === "string" && role.split(",").some((value) => value.trim() === expected);
}

export function hasAdminRole(role: unknown): boolean {
  return hasRole(role, "admin");
}

/** Administrators can always attest sources; reviewers can do nothing else. */
export function canReviewSources(role: unknown): boolean {
  return hasAdminRole(role) || hasRole(role, SOURCE_REVIEWER_ROLE);
}

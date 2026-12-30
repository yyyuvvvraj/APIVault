/**
 * True for an identical host or a direct parent/subdomain relationship.
 * Deliberately conservative: third-party documentation hosts do not match.
 */
export function sameProviderDomain(left: string, right: string): boolean {
  const a = left.toLowerCase().replace(/\.$/, "");
  const b = right.toLowerCase().replace(/\.$/, "");
  return a === b || a.endsWith(`.${b}`) || b.endsWith(`.${a}`);
}

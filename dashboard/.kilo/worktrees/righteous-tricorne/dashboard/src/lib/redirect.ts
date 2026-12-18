/**
 * Resolves a post-login redirect from router location state.
 * Only allows internal absolute paths to avoid open redirects.
 */
export function getSafeRedirectTarget(state: unknown): string {
  if (typeof state !== "object" || state === null) return "/";
  const from = (state as { from?: unknown }).from;
  if (
    typeof from !== "string" ||
    !from.startsWith("/") ||
    from.startsWith("//") ||
    from === "/login" ||
    from.startsWith("/login?")
  ) {
    return "/";
  }
  return from;
}

/** `?next=` of the sign-in page: only a path inside this app, otherwise /home. */
export function getReturnPath(next: string | null) {
  return next && /^\/(?![/\\])[^\\\s]*$/.test(next) ? next : "/home";
}

export function buildLoginPath(next: string) {
  return `/login?next=${encodeURIComponent(next)}`;
}

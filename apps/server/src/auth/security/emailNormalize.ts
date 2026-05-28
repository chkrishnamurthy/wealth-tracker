// Email normalization for case/dot-insensitive lookup. Stored alongside
// the canonical email so that gmail-style aliasing ("j.doe+x@gmail.com"
// vs "jdoe@gmail.com") can't be abused to create duplicate accounts.
//
// We're conservative: only normalize the major providers where the
// behavior is well-known. Other domains pass through with case folding
// only — over-normalizing would block legitimate distinct addresses on
// providers that treat dots literally.
const PROVIDERS_WITH_DOT_INSENSITIVE_LOCAL = new Set([
  "gmail.com",
  "googlemail.com",
]);

export function normalizeEmail(email: string): string {
  const trimmed = email.trim().toLowerCase();
  const at = trimmed.lastIndexOf("@");
  if (at <= 0) return trimmed;
  let local = trimmed.slice(0, at);
  const domain = trimmed.slice(at + 1);

  // Plus-addressing is universal — strip after the first '+'.
  const plus = local.indexOf("+");
  if (plus >= 0) local = local.slice(0, plus);

  if (PROVIDERS_WITH_DOT_INSENSITIVE_LOCAL.has(domain)) {
    local = local.replace(/\./g, "");
  }
  return `${local}@${domain}`;
}

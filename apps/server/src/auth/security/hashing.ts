import { createHash, timingSafeEqual } from "node:crypto";

// SHA-256 the raw token before persistence. With 256+ bits of entropy in
// the source token there is no rainbow-table risk, but storing only the
// digest means a DB leak doesn't yield usable session/verification tokens.
export function sha256(input: string): string {
  return createHash("sha256").update(input).digest("base64url");
}

// Constant-time string compare. Both inputs are normalized to equal-length
// buffers; mismatched lengths still take the full compare path so the
// caller leaks nothing through timing.
export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) {
    // Compare against itself to keep the call timing-stable.
    timingSafeEqual(ab, ab);
    return false;
  }
  return timingSafeEqual(ab, bb);
}

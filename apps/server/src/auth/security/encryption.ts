import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { AppError, ErrorCode } from "../../platform/errors/AppError.js";

// AES-256-GCM with kid-prefixed ciphertext: "v1:<kid>:<iv_b64>:<tag_b64>:<ct_b64>".
// The kid lets us roll the key without orphaning ciphertext — decrypt
// path looks up the right key by kid; new writes always use the active
// key. Key material is base64 of 32 raw bytes, loaded once at boot.

export interface KeyRingEntry {
  kid: string;
  key: Buffer;
}

export class EncryptionService {
  private readonly active: KeyRingEntry;
  private readonly byKid: Map<string, Buffer>;

  constructor(active: KeyRingEntry, others: KeyRingEntry[] = []) {
    this.active = active;
    this.byKid = new Map([
      [active.kid, active.key],
      ...others.map((o) => [o.kid, o.key] as const),
    ]);
  }

  encrypt(plaintext: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.active.key, iv);
    const ct = Buffer.concat([cipher.update(Buffer.from(plaintext, "utf8")), cipher.final()]);
    const tag = cipher.getAuthTag();
    return [
      "v1",
      this.active.kid,
      iv.toString("base64url"),
      tag.toString("base64url"),
      ct.toString("base64url"),
    ].join(":");
  }

  decrypt(ciphertext: string): string {
    const parts = ciphertext.split(":");
    if (parts.length !== 5 || parts[0] !== "v1") {
      throw new AppError(ErrorCode.INTERNAL_ERROR, "Malformed ciphertext", 500);
    }
    const [, kid, ivB64, tagB64, ctB64] = parts;
    const key = this.byKid.get(kid!);
    if (!key) throw new AppError(ErrorCode.INTERNAL_ERROR, `Unknown encryption kid: ${kid}`, 500);

    const iv = Buffer.from(ivB64!, "base64url");
    const tag = Buffer.from(tagB64!, "base64url");
    const ct = Buffer.from(ctB64!, "base64url");

    const decipher = createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
  }

  // Best-effort load. Returns null when no key is configured so the
  // boot path can decide: hard-fail in prod, warn in dev.
  static fromConfig(cfg: {
    tokenEncKey: string | null;
    tokenEncKid: string;
  }): EncryptionService | null {
    if (!cfg.tokenEncKey) return null;
    const key = Buffer.from(cfg.tokenEncKey, "base64");
    if (key.length !== 32) {
      throw new Error(
        `[EncryptionService] TOKEN_ENC_KEY_BASE64 must decode to 32 bytes, got ${key.length}`,
      );
    }
    return new EncryptionService({ kid: cfg.tokenEncKid, key });
  }
}

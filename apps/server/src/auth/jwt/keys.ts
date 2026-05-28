import { importJWK, exportJWK, generateKeyPair, type JWK } from "jose";
import { getLogger } from "../../platform/logging/logger.js";

// jose v6 dropped its exported `KeyLike` alias. We re-derive the runtime
// key type from `importJWK`'s return so the ring stays in sync if jose
// changes the underlying representation again.
export type KeyLike = Awaited<ReturnType<typeof importJWK>>;

// A KeyRing holds the active signing key plus zero or one previous
// public keys for rotation grace. Verification accepts any key in the
// ring (matched by `kid` in the JWT header); signing always uses the
// active key.
export interface RingKey {
  kid: string;
  privateKey: KeyLike;
  publicKey: KeyLike;
}

export class KeyRing {
  constructor(
    private readonly activeKey: RingKey,
    private readonly previousKey: RingKey | null,
  ) {}

  active(): RingKey {
    return this.activeKey;
  }

  byKid(kid: string | undefined): KeyLike {
    if (!kid) return this.activeKey.publicKey;
    if (this.activeKey.kid === kid) return this.activeKey.publicKey;
    if (this.previousKey?.kid === kid) return this.previousKey.publicKey;
    throw new Error(`[KeyRing] Unknown kid: ${kid}`);
  }

  publicJwks(): { keys: JWK[] } {
    const out: JWK[] = [];
    for (const k of [this.activeKey, this.previousKey]) {
      if (!k) continue;
      // exportJWK is async but we want sync JWKS endpoint — keys are
      // re-exported on each request; the public part is cheap to derive.
      // We pre-bake it instead.
      out.push((k as RingKey & { _publicJwk?: JWK })._publicJwk!);
    }
    return { keys: out };
  }
}

// Load a key ring from the configured JWKs, or generate an ephemeral one
// (development convenience — emits a loud warning so it never silently
// lands in production). Private keys remain in process memory; nothing
// in the ring is ever serialized back out.
export async function loadKeyRing(cfg: {
  jwtPrivateKeyJwk: string | null;
  jwtPrivateKeyJwkPrevious: string | null;
  env: string;
}): Promise<KeyRing> {
  const active = cfg.jwtPrivateKeyJwk
    ? await materializeFromJwk(cfg.jwtPrivateKeyJwk)
    : await generateEphemeral(cfg.env);

  const previous = cfg.jwtPrivateKeyJwkPrevious
    ? await materializeFromJwk(cfg.jwtPrivateKeyJwkPrevious)
    : null;

  return new KeyRing(active, previous);
}

async function materializeFromJwk(jwkJson: string): Promise<RingKey> {
  const jwk = JSON.parse(jwkJson) as JWK;
  if (!jwk.kid) throw new Error("[KeyRing] JWK missing kid");
  if (jwk.kty !== "OKP" || jwk.crv !== "Ed25519") {
    throw new Error(`[KeyRing] Expected Ed25519 (OKP/Ed25519) key, got ${jwk.kty}/${jwk.crv}`);
  }
  const privateKey = (await importJWK(jwk, "EdDSA")) as KeyLike;
  const publicJwk: JWK = { kty: jwk.kty, crv: jwk.crv, x: jwk.x, kid: jwk.kid, alg: "EdDSA", use: "sig" };
  const publicKey = (await importJWK(publicJwk, "EdDSA")) as KeyLike;
  const ring: RingKey & { _publicJwk?: JWK } = { kid: jwk.kid, privateKey, publicKey };
  ring._publicJwk = publicJwk;
  return ring;
}

async function generateEphemeral(env: string): Promise<RingKey> {
  if (env === "production") {
    throw new Error(
      "[KeyRing] JWT_PRIVATE_KEY_JWK is required in production. " +
      "Generate one with `node -e \"require('jose').generateKeyPair('EdDSA').then(async ({privateKey})=>console.log(JSON.stringify({...await require('jose').exportJWK(privateKey), kid:'k1', alg:'EdDSA', use:'sig'})))\"`.",
    );
  }
  const log = getLogger();
  log.warn("[KeyRing] No JWT_PRIVATE_KEY_JWK configured — generating ephemeral key. " +
           "Tokens will not survive a restart.");
  const { privateKey, publicKey } = await generateKeyPair("EdDSA");
  const kid = "ephemeral-" + Date.now().toString(36);
  const publicJwk = (await exportJWK(publicKey)) as JWK;
  publicJwk.kid = kid;
  publicJwk.alg = "EdDSA";
  publicJwk.use = "sig";
  const ring: RingKey & { _publicJwk?: JWK } = { kid, privateKey, publicKey };
  ring._publicJwk = publicJwk;
  return ring;
}

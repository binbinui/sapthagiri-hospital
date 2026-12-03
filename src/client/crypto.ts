/**
 * End-to-end encryption for clinical data.
 *
 *  - Every user has an ECDH P-256 identity key pair generated in their browser.
 *    The private half is stored server-side only as ciphertext sealed with a
 *    key derived from the user's password (PBKDF2), so the server can never
 *    open it.
 *  - Every medical record has a random AES-256-GCM key. Diagnosis and
 *    prescription text are sealed with it before upload.
 *  - That record key is wrapped (ECDH + HKDF + AES-GCM) for exactly two
 *    recipients: the patient and the treating doctor. No envelope, no access.
 */

const encoder = new TextEncoder();
const HKDF_INFO = encoder.encode("sapthagiri-record-key-v1");

export interface Cipher {
  iv: string;
  ct: string;
}

export interface Envelope {
  ephemeralPublicKey: string;
  iv: string;
  wrappedKey: string;
  keySalt: string;
}

/** Copies a view into a plain ArrayBuffer, which WebCrypto accepts as BufferSource. */
function ab(bytes: Uint8Array): ArrayBuffer {
  const out = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(out).set(bytes);
  return out;
}

export function toB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64(value: string): Uint8Array {
  const b = value.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function randomBytes(n: number): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(n));
}

/** Password-derived wrapping key for the user's own identity. */
export async function derivePasswordKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const base = await crypto.subtle.importKey("raw", ab(encoder.encode(password)), "PBKDF2", false, [
    "deriveKey",
  ]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: ab(salt), iterations: 210_000, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

export interface Identity {
  keyPair: CryptoKeyPair;
  publicJwk: JsonWebKey;
}

export async function generateIdentity(): Promise<Identity> {
  const keyPair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const publicJwk = await crypto.subtle.exportKey("jwk", keyPair.publicKey);
  return { keyPair, publicJwk };
}

/** Seals the private JWK with the password key; returns what the server stores. */
export async function sealIdentity(
  identity: Identity,
  passwordKey: CryptoKey,
): Promise<{ iv: string; ct: string }> {
  const jwk = await crypto.subtle.exportKey("jwk", identity.keyPair.privateKey);
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: ab(iv) },
    passwordKey,
    ab(encoder.encode(JSON.stringify(jwk))),
  );
  return { iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

export async function openIdentity(
  wrapped: { iv: string; ct: string },
  passwordKey: CryptoKey,
): Promise<CryptoKey> {
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: ab(fromB64(wrapped.iv)) },
    passwordKey,
    ab(fromB64(wrapped.ct)),
  );
  const jwk = JSON.parse(new TextDecoder().decode(plain)) as JsonWebKey;
  return crypto.subtle.importKey("jwk", jwk, { name: "ECDH", namedCurve: "P-256" }, false, [
    "deriveBits",
  ]);
}

/** Fresh AES-256 key for one medical record. */
export function newRecordKey(): Uint8Array {
  return randomBytes(32);
}

async function recordAesKey(raw: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", ab(raw), { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

export async function sealField(recordKey: Uint8Array, plaintext: string): Promise<Cipher> {
  const key = await recordAesKey(recordKey);
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: ab(iv) },
    key,
    ab(encoder.encode(plaintext)),
  );
  return { iv: toB64(iv), ct: toB64(new Uint8Array(ct)) };
}

export async function openField(recordKey: Uint8Array, cipher: Cipher): Promise<string> {
  const key = await recordAesKey(recordKey);
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: ab(fromB64(cipher.iv)) },
    key,
    ab(fromB64(cipher.ct)),
  );
  return new TextDecoder().decode(plain);
}

/** Wraps a record key to one recipient's public key. */
export async function wrapRecordKey(
  recordKey: Uint8Array,
  recipientPublicJwk: JsonWebKey,
): Promise<Envelope> {
  const recipient = await crypto.subtle.importKey(
    "jwk",
    recipientPublicJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const ephemeral = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const shared = await crypto.subtle.deriveBits(
    { name: "ECDH", public: recipient },
    ephemeral.privateKey,
    256,
  );
  const ephemeralJwk = await crypto.subtle.exportKey("jwk", ephemeral.publicKey);
  const salt = randomBytes(16);
  const kek = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  const aes = await crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: ab(salt), info: ab(HKDF_INFO) },
    kek,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const iv = randomBytes(12);
  const wrapped = await crypto.subtle.encrypt({ name: "AES-GCM", iv: ab(iv) }, aes, ab(recordKey));
  return {
    ephemeralPublicKey: JSON.stringify(ephemeralJwk),
    iv: toB64(iv),
    wrappedKey: toB64(new Uint8Array(wrapped)),
    keySalt: toB64(salt),
  };
}

/** Opens a record key with the signed-in user's identity key. */
export async function unwrapRecordKey(envelope: Envelope, identity: CryptoKey): Promise<Uint8Array> {
  const ephemeralJwk = JSON.parse(envelope.ephemeralPublicKey) as JsonWebKey;
  const ephemeral = await crypto.subtle.importKey(
    "jwk",
    ephemeralJwk,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const shared = await crypto.subtle.deriveBits(
    { name: "ECDH", public: ephemeral },
    identity,
    256,
  );
  const kek = await crypto.subtle.importKey("raw", shared, "HKDF", false, ["deriveKey"]);
  const aes = await crypto.subtle.deriveKey(
    { name: "HKDF", hash: "SHA-256", salt: ab(fromB64(envelope.keySalt)), info: ab(HKDF_INFO) },
    kek,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: ab(fromB64(envelope.iv)) },
    aes,
    ab(fromB64(envelope.wrappedKey)),
  );
  return new Uint8Array(raw);
}

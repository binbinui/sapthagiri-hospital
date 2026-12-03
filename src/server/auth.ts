/** Password hashing (PBKDF2), signed session cookies and access guards. */

import type { Context, MiddlewareHandler } from "hono";
import { getCookie, setCookie, deleteCookie } from "hono/cookie";
import type { AppEnv, AuthUser, Role, UserRow } from "./env";
import { all, one, run, type Db } from "./db";

const encoder = new TextEncoder();
const ITERATIONS = 100_000;

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  return out;
}

function toB64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(value: string): Uint8Array<ArrayBuffer> {
  const b = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = b + "=".repeat((4 - (b.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

/** Salt is stored as hex; the derived hash is stored base64url. */
export async function hashPassword(
  password: string,
  saltHex?: string,
): Promise<{ hash: string; salt: string }> {
  const salt = saltHex ? hexToBytes(saltHex) : crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    key,
    256,
  );
  return { hash: toB64url(new Uint8Array(bits)), salt: bytesToHex(salt) };
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifyPassword(
  password: string,
  expectedHash: string,
  salt: string,
): Promise<boolean> {
  const { hash } = await hashPassword(password, salt);
  return timingSafeEqual(hash, expectedHash);
}

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

interface SessionPayload {
  sub: number;
  role: Role;
  /** Server-side session id; only the newest login for a person stays valid. */
  sid: string;
  exp: number;
}

async function signSession(payload: SessionPayload, secret: string): Promise<string> {
  const body = toB64url(encoder.encode(JSON.stringify(payload)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(body));
  return `${body}.${toB64url(new Uint8Array(sig))}`;
}

async function readSession(token: string, secret: string): Promise<SessionPayload | null> {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(secret),
      fromB64url(sig),
      encoder.encode(body),
    );
    if (!ok) return null;
    const payload = JSON.parse(new TextDecoder().decode(fromB64url(body))) as SessionPayload;
    if (!payload?.sub || !payload?.exp || payload.exp < Date.now() / 1000) return null;
    return payload;
  } catch {
    return null;
  }
}

const SESSION_TTL_SECONDS = 8 * 60 * 60;

/**
 * A login that sits unused for this long is released by itself, so closing the
 * browser (or losing the phone) never locks the person out until the cookie's
 * full eight hours are up. Any request inside the window refreshes it.
 */
export const IDLE_TTL_MINUTES = 15;
const IDLE_TTL_SECONDS = IDLE_TTL_MINUTES * 60;
/**
 * At most one last_seen_at write per session per half-minute. The client's
 * heartbeat is a minute apart, so each beat reliably moves the idle clock.
 */
const TOUCH_AFTER_SECONDS = 30;
/** A row that satisfies this is the person's one live login. */
function liveLogin(prefix = ""): string {
  return `${prefix}expires_at > NOW() AND ${prefix}last_seen_at > NOW() - INTERVAL ${IDLE_TTL_SECONDS} SECOND`;
}
const LIVE_LOGIN = liveLogin();

function newSessionId(): string {
  return bytesToHex(crypto.getRandomValues(new Uint8Array(16)));
}

/**
 * True when the request reached us over HTTPS, directly or through a tunnel or
 * reverse proxy (Cloudflare Tunnel, ngrok, nginx). The cookie is only marked
 * `Secure` for real HTTPS, so a plain-http local run still signs in.
 */
export function requestIsSecure(c: {
  req: { url: string; header?: (name: string) => string | undefined };
}): boolean {
  const forwarded = c.req.header?.("x-forwarded-proto");
  if (forwarded) return forwarded.split(",")[0].trim().toLowerCase() === "https";
  return new URL(c.req.url).protocol === "https:";
}

export async function startSession(
  c: { req: { url: string } },
  userId: number,
  role: Role,
  secret: string,
): Promise<{ token: string; secure: boolean; sessionId: string }> {
  const sessionId = newSessionId();
  const token = await signSession(
    {
      sub: userId,
      role,
      sid: sessionId,
      exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
    },
    secret,
  );
  return { token, secure: requestIsSecure(c), sessionId };
}

export function writeSessionCookie(
  c: Parameters<typeof setCookie>[0],
  token: string,
  secure: boolean,
): void {
  setCookie(c, "sid", token, {
    httpOnly: true,
    sameSite: "Strict",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
    secure,
  });
}

export function clearSessionCookie(c: Parameters<typeof deleteCookie>[0]): void {
  deleteCookie(c, "sid", { path: "/" });
}

/* ------------------------------------------------------------ live logins */

/**
 * One login per person. `user_sessions` holds at most one row per user_id, so
 * a second sign-in is refused while the first is still live, and a session that
 * has been replaced (or has expired) stops working on the next request.
 */
export interface ActiveLogin {
  session_id: string;
  signed_in_at: string;
  last_seen_at: string;
}

/** The person's live login, or null when none is live (never signed in, signed out, or idle). */
export async function activeLogin(db: Db, userId: number): Promise<ActiveLogin | null> {
  return one<ActiveLogin>(
    db,
    `SELECT session_id, signed_in_at, last_seen_at FROM user_sessions
      WHERE user_id = ? AND ${LIVE_LOGIN}`,
    userId,
  );
}

/** Drops rows that can no longer hold a login, so the table stays honest. */
export async function purgeStaleLogins(db: Db): Promise<void> {
  await run(db, `DELETE FROM user_sessions WHERE NOT (${LIVE_LOGIN})`);
}

/** Records this login as the person's only live session. */
export async function claimSession(db: Db, userId: number, sessionId: string): Promise<void> {
  await purgeStaleLogins(db);
  await run(
    db,
    `REPLACE INTO user_sessions (user_id, session_id, signed_in_at, last_seen_at, expires_at)
     VALUES (?, ?, NOW(), NOW(), NOW() + INTERVAL ${SESSION_TTL_SECONDS} SECOND)`,
    userId,
    sessionId,
  );
}

/** Marks the session as used now, which restarts its idle window. */
export async function touchSession(db: Db, sessionId: string): Promise<void> {
  await run(db, "UPDATE user_sessions SET last_seen_at = NOW() WHERE session_id = ?", sessionId);
}

export async function releaseSession(db: Db, sessionId: string): Promise<void> {
  await run(db, "DELETE FROM user_sessions WHERE session_id = ?", sessionId);
}

/** Administrator escape hatch: frees a person whose browser closed mid-session. */
export async function releaseLoginForUser(db: Db, userId: number): Promise<boolean> {
  const res = await run(db, "DELETE FROM user_sessions WHERE user_id = ?", userId);
  return res.affectedRows > 0;
}

/** Everyone currently signed in, for the admin sessions panel. */
export interface LiveLogin extends ActiveLogin {
  user_id: number;
  username: string;
  full_name: string;
  role: Role;
}

export async function liveLogins(db: Db): Promise<LiveLogin[]> {
  return all<LiveLogin>(
    db,
    `SELECT s.user_id, s.session_id, s.signed_in_at, s.last_seen_at,
            u.username, u.full_name, u.role
       FROM user_sessions s JOIN users u ON u.user_id = s.user_id
      WHERE ${liveLogin("s.")}
      ORDER BY s.last_seen_at DESC`,
  );
}

/** When this login started, so the portal can show "signed in since …". */
export interface LoginSince {
  signed_in_at: string;
  last_seen_at: string;
}

/** The session id carried by this request's cookie, if it is still signed. */
export async function currentSessionId(c: Context<AppEnv>): Promise<string | null> {
  const token = getCookie(c, "sid");
  if (!token) return null;
  const payload = await readSession(token, c.env.SESSION_SECRET);
  return payload?.sid ?? null;
}

/** Ends the caller's live session server-side and clears the cookie. */
export async function endSession(c: Context<AppEnv>): Promise<void> {
  const sessionId = await currentSessionId(c);
  if (sessionId) await releaseSession(c.env.DB, sessionId);
  clearSessionCookie(c);
}

/** Digits-only mobile number, or null when the value is not a plausible one. */
export function normalizePhone(value?: string | null): string | null {
  const digits = (value ?? "").replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 6 ? digits : null;
}

export function normalizeEmail(value?: string | null): string | null {
  const email = (value ?? "").trim().toLowerCase();
  return email.includes("@") ? email : null;
}

/** False when another login already holds this mobile number or email. */
export async function identityIsFree(
  db: Db,
  phone: string | null,
  email: string | null,
): Promise<boolean> {
  if (phone) {
    const clash = await one(db, "SELECT user_id FROM users WHERE phone = ?", phone);
    if (clash) return false;
  }
  if (email) {
    const clash = await one(db, "SELECT user_id FROM users WHERE lower(email) = lower(?)", email);
    if (clash) return false;
  }
  return true;
}

function toAuthUser(row: UserRow): AuthUser {
  return {
    userId: row.user_id,
    role: row.role,
    username: row.username,
    fullName: row.full_name,
    patientId: row.patient_id,
    doctorId: row.doctor_id,
  };
}

/** Resolves the signed-in user from the session cookie, if any. */
export const attachUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  c.set("user", null);
  const token = getCookie(c, "sid");
  if (token) {
    const payload = await readSession(token, c.env.SESSION_SECRET);
    if (payload?.sid) {
      // Only the person's single live session is honoured; a replaced, signed
      // out or idle login is rejected here even though the cookie still verifies.
      const live = await one<{ session_id: string; stale: number }>(
        c.env.DB,
        `SELECT session_id, (last_seen_at < NOW() - INTERVAL ${TOUCH_AFTER_SECONDS} SECOND) AS stale
           FROM user_sessions
          WHERE user_id = ? AND session_id = ? AND ${LIVE_LOGIN}
          LIMIT 1`,
        payload.sub,
        payload.sid,
      );
      if (live) {
        // Activity restarts the idle window, at most once a minute to keep the
        // write off every single request.
        if (Number(live.stale) === 1) await touchSession(c.env.DB, payload.sid);
        const row = await one<UserRow>(c.env.DB, "SELECT * FROM users WHERE user_id = ?", payload.sub);
        if (row) c.set("user", toAuthUser(row));
      }
    }
  }
  await next();
};

export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!c.get("user")) return c.json({ error: "Sign in required" }, 401);
  await next();
};

export function requireRole(...roles: Role[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get("user");
    if (!user) return c.json({ error: "Sign in required" }, 401);
    if (!roles.includes(user.role)) return c.json({ error: "Not allowed for your role" }, 403);
    await next();
  };
}

export function currentUser(c: { get: (k: "user") => AuthUser | null }): AuthUser {
  const user = c.get("user");
  if (!user) throw new Error("unauthenticated");
  return user;
}

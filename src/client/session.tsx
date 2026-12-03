import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { api, SESSION_EXPIRED_EVENT } from "./api";
import {
  derivePasswordKey,
  generateIdentity,
  openIdentity,
  sealIdentity,
  toB64,
} from "./crypto";

export type Role = "admin" | "doctor" | "nurse" | "receptionist" | "pharmacist" | "patient";

export interface SessionUser {
  userId: number;
  role: Role;
  username: string;
  fullName: string;
  patientId: number | null;
  doctorId: number | null;
  hasKeys: boolean;
  publicKey: string | null;
  wrappedPrivateKey: string | null;
  kdfSalt: string | null;
}

/**
 * How long the server lets a session sit idle. Keep in step with
 * IDLE_TTL_MINUTES in src/server/auth.ts — the client pings well inside it and
 * explains it to anyone who was signed out.
 */
const SESSION_IDLE_MINUTES = 15;
const EXPIRED_NOTICE = `You were signed out — the session went idle for ${SESSION_IDLE_MINUTES} minutes, or it was ended somewhere else. Sign in again to continue.`;
/** One tiny request this often keeps the idle window open while someone works. */
const HEARTBEAT_MS = 60_000;
/** No real activity for this long means they walked away; let the session lapse. */
const ACTIVITY_WINDOW_MS = 10 * 60_000;
/** The first interaction after this pause checks the session immediately. */
const ACTIVITY_PING_MS = 30_000;
const ACTIVITY_EVENTS = ["pointerdown", "pointermove", "keydown", "wheel", "scroll", "touchstart"];

/** Where to send someone back to after they sign in again. */
const RETURN_TO_KEY = "sapthagiri.returnTo";

function readReturnTo(): string | null {
  try {
    return window.sessionStorage.getItem(RETURN_TO_KEY);
  } catch {
    return null; // storage blocked (private mode); sign-in still works
  }
}

function rememberReturnTo(hash: string | null): void {
  try {
    if (hash) window.sessionStorage.setItem(RETURN_TO_KEY, hash);
    else window.sessionStorage.removeItem(RETURN_TO_KEY);
  } catch {
    // In-memory state covers this case.
  }
}

interface SessionValue {
  user: SessionUser | null;
  ready: boolean;
  /** Why the person is looking at the sign-in screen, when it was not their choice. */
  notice: string | null;
  /** The page they were on when the session ended, to reopen after signing in. */
  returnTo: string | null;
  privateKey: CryptoKey | null;
  publicKey: JsonWebKey | null;
  needsUnlock: boolean;
  loginError: string | null;
  /** `takeover` ends a live login on another device, after the password checked out. */
  login: (username: string, password: string, opts?: { takeover?: boolean }) => Promise<SessionUser>;
  logout: () => Promise<void>;
  unlock: (password: string) => Promise<void>;
  lock: () => void;
}

const SessionContext = createContext<SessionValue | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [ready, setReady] = useState(false);
  const [privateKey, setPrivateKey] = useState<CryptoKey | null>(null);
  const [publicKey, setPublicKey] = useState<JsonWebKey | null>(null);
  const [loginError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [returnTo, setReturnTo] = useState<string | null>(() => readReturnTo());
  /** Latest user, readable from event listeners without re-subscribing them. */
  const userRef = useRef<SessionUser | null>(null);
  const lastActivity = useRef(Date.now());
  const lastPing = useRef(0);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  useEffect(() => {
    let cancelled = false;
    api
      .get<{ user: SessionUser | null }>("/auth/me")
      .then((res) => {
        if (!cancelled) setUser(res.user);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * The session ended (idle, released, signed in elsewhere): drop local state
   * and explain it on the sign-in screen instead of failing the next submit.
   */
  const expire = useCallback((message: string) => {
    if (!userRef.current) return; // already signed out; one notice is enough
    // Remember where they were, so signing in puts them back on that page.
    const here = window.location.hash;
    if (here && here !== "#/login") {
      setReturnTo(here);
      rememberReturnTo(here);
    }
    userRef.current = null;
    setUser(null);
    setPrivateKey(null);
    setPublicKey(null);
    setNotice(message);
    window.location.hash = "#/login";
  }, []);

  /**
   * The server's idle clock only moves when it hears from us, so a person with
   * the workspace open sends this small request while they work. It keeps the
   * session alive and, when the session is already gone, reports `user: null`
   * so they are returned to sign-in before they lose any typing.
   */
  const keepAlive = useCallback(async () => {
    if (!userRef.current) return;
    lastPing.current = Date.now();
    try {
      const res = await api.get<{ user: SessionUser | null }>("/auth/me");
      if (!res.user) expire(EXPIRED_NOTICE);
    } catch {
      // Offline or a transient error: the next beat tries again.
    }
  }, [expire]);

  // Typing, clicking and scrolling are activity. The first interaction after a
  // pause checks the session at once, so a doctor who returns to a dead session
  // sees the sign-in screen rather than a failed save.
  useEffect(() => {
    const onActivity = () => {
      lastActivity.current = Date.now();
      if (Date.now() - lastPing.current < ACTIVITY_PING_MS) return;
      void keepAlive();
    };
    for (const event of ACTIVITY_EVENTS) window.addEventListener(event, onActivity, { passive: true });
    return () => {
      for (const event of ACTIVITY_EVENTS) window.removeEventListener(event, onActivity);
    };
  }, [keepAlive]);

  // Coming back to the tab counts as activity too.
  useEffect(() => {
    const onReturn = () => {
      if (document.visibilityState !== "visible") return;
      lastActivity.current = Date.now();
      void keepAlive();
    };
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("focus", onReturn);
    return () => {
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("focus", onReturn);
    };
  }, [keepAlive]);

  // While they are working, hold the idle window open; once they walk away the
  // pings stop and the server is free to release the session.
  useEffect(() => {
    const id = window.setInterval(() => {
      if (!userRef.current) return;
      if (Date.now() - lastActivity.current > ACTIVITY_WINDOW_MS) return;
      void keepAlive();
    }, HEARTBEAT_MS);
    return () => window.clearInterval(id);
  }, [keepAlive]);

  // A 401 from anywhere (the failed save, a list load) also means the session
  // is gone, so the page is replaced by sign-in with the same message.
  useEffect(() => {
    const onExpired = () => expire(EXPIRED_NOTICE);
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    return () => window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired);
  }, [expire]);

  /** First login on this device: derive the key, unwrap or create the identity. */
  const establishIdentity = useCallback(async (u: SessionUser, password: string) => {
    if (u.hasKeys && u.wrappedPrivateKey && u.kdfSalt) {
      const passwordKey = await derivePasswordKey(password, base64ToBytes(u.kdfSalt));
      const identity = await openIdentity(
        splitSealed(u.wrappedPrivateKey),
        passwordKey,
      );
      setPrivateKey(identity);
      setPublicKey(u.publicKey ? (JSON.parse(u.publicKey) as JsonWebKey) : null);
      return;
    }

    // No identity yet: create one, sealed with the user's password.
    const identity = await generateIdentity();
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const passwordKey = await derivePasswordKey(password, salt);
    const sealed = await sealIdentity(identity, passwordKey);
    await api.post("/auth/keys", {
      publicKey: JSON.stringify(identity.publicJwk),
      wrappedPrivateKey: `${sealed.iv}.${sealed.ct}`,
      kdfSalt: toB64(salt),
    });
    setPrivateKey(identity.keyPair.privateKey);
    setPublicKey(identity.publicJwk);
  }, []);

  const login = useCallback(
    async (username: string, password: string, opts?: { takeover?: boolean }) => {
      const res = await api.post<{ user: SessionUser; tookOver?: boolean }>("/auth/login", {
        username,
        password,
        takeover: opts?.takeover === true,
      });
      await establishIdentity(res.user, password);
      setNotice(null);
      // The page they were sent back from is consumed by the sign-in screen.
      setReturnTo(null);
      rememberReturnTo(null);
      lastActivity.current = Date.now();
      lastPing.current = 0;
      setUser({ ...res.user, hasKeys: true });
      return res.user;
    },
    [establishIdentity],
  );

  const unlock = useCallback(
    async (password: string) => {
      if (!user?.wrappedPrivateKey || !user.kdfSalt) throw new Error("No secured identity found");
      const passwordKey = await derivePasswordKey(password, base64ToBytes(user.kdfSalt));
      const identity = await openIdentity(splitSealed(user.wrappedPrivateKey), passwordKey);
      setPrivateKey(identity);
      setPublicKey(user.publicKey ? (JSON.parse(user.publicKey) as JsonWebKey) : null);
    },
    [user],
  );

  const lock = useCallback(() => {
    setPrivateKey(null);
    setPublicKey(null);
  }, []);

  const logout = useCallback(async () => {
    await api.post("/auth/logout").catch(() => undefined);
    setUser(null);
    setPrivateKey(null);
    setPublicKey(null);
    setNotice(null);
    setReturnTo(null);
    rememberReturnTo(null);
    window.location.hash = "#/login";
  }, []);

  const value = useMemo<SessionValue>(
    () => ({
      user,
      ready,
      notice,
      returnTo,
      privateKey,
      publicKey,
      needsUnlock: !!user?.hasKeys && !privateKey,
      loginError,
      login,
      logout,
      unlock,
      lock,
    }),
    [user, ready, notice, returnTo, privateKey, publicKey, loginError, login, logout, unlock, lock],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionValue {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error("useSession must be used inside SessionProvider");
  return ctx;
}

export function base64ToBytes(value: string): Uint8Array {
  const b = value.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b + "=".repeat((4 - (b.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function splitSealed(value: string): { iv: string; ct: string } {
  const [iv, ...rest] = value.split(".");
  return { iv, ct: rest.join(".") };
}

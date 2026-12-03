import { Hono } from "hono";
import { one, run } from "../db";
import {
  activeLogin,
  claimSession,
  currentSessionId,
  currentUser,
  releaseLoginForUser,
  IDLE_TTL_MINUTES,
  endSession,
  hashPassword,
  identityIsFree,
  normalizeEmail,
  normalizePhone,
  requireAuth,
  startSession,
  verifyPassword,
  writeSessionCookie,
} from "../auth";
import type { AppEnv, UserRow } from "../env";
import { publicUser } from "../env";

export const authRoutes = new Hono<AppEnv>();

authRoutes.post("/login", async (c) => {
  let body: { username?: string; password?: string; takeover?: boolean };
  try {
    body = await c.req.json();
  } catch {
    return c.json({ error: "Invalid request" }, 400);
  }
  const identifier = (body.username ?? "").trim();
  const password = body.password ?? "";
  if (!identifier || !password) {
    return c.json({ error: "Enter your mobile, email or username and password" }, 400);
  }

  // One login per mobile number or email: the same identifier signs in the
  // same person, and `phone`/`email` are unique in the users table.
  const digits = normalizePhone(identifier) ?? "";
  const row = await one<UserRow>(
    c.env.DB,
    `SELECT * FROM users
      WHERE lower(username) = lower(?)
         OR (phone IS NOT NULL AND phone = ?)
         OR (email IS NOT NULL AND lower(email) = lower(?))
      LIMIT 1`,
    identifier,
    digits,
    identifier,
  );
  const failed = { error: "Check your mobile, email or username and password" };
  if (!row) return c.json(failed, 401);
  const ok = await verifyPassword(password, row.password_hash, row.password_salt);
  if (!ok) return c.json(failed, 401);

  // A person cannot be signed in twice: refuse while another device holds the
  // only live session. Re-signing in from the same browser is allowed.
  const live = await activeLogin(c.env.DB, row.user_id);
  const mine = await currentSessionId(c);
  if (live && live.session_id !== mine) {
    // The password was just verified, so this person may end the other login
    // themselves instead of hunting for an administrator. The sign-in screen
    // offers this as a second step, never silently.
    if (body.takeover === true) {
      await releaseLoginForUser(c.env.DB, row.user_id);
    } else {
      return c.json(
        {
          error:
            `This account is already signed in on another device (since ${live.signed_in_at}). ` +
            `Sign out there, wait ${IDLE_TTL_MINUTES} minutes for it to go idle, or ask an administrator to release it.`,
          signedInSince: live.signed_in_at,
          lastSeenAt: live.last_seen_at,
          canTakeOver: true,
          idleMinutes: IDLE_TTL_MINUTES,
        },
        409,
      );
    }
  }

  const session = await startSession(c, row.user_id, row.role, c.env.SESSION_SECRET);
  await claimSession(c.env.DB, row.user_id, session.sessionId);
  writeSessionCookie(c, session.token, session.secure);
  return c.json({ user: publicUser(row), tookOver: !!live && live.session_id !== mine });
});

/**
 * Details of the caller's own live login: when it started, when it was last
 * used, and how long it may sit idle before the server releases it.
 */
authRoutes.get("/session", requireAuth, async (c) => {
  const user = currentUser(c);
  const live = await activeLogin(c.env.DB, user.userId);
  if (!live) return c.json({ session: null });
  return c.json({
    session: {
      signedInAt: live.signed_in_at,
      lastSeenAt: live.last_seen_at,
      idleMinutes: IDLE_TTL_MINUTES,
    },
  });
});

authRoutes.post("/logout", async (c) => {
  await endSession(c);
  return c.json({ ok: true });
});

authRoutes.get("/me", async (c) => {
  const user = c.get("user");
  if (!user) return c.json({ user: null });
  const row = await one<UserRow>(c.env.DB, "SELECT * FROM users WHERE user_id = ?", user.userId);
  if (!row) return c.json({ user: null });
  return c.json({ user: publicUser(row) });
});

/**
 * Stores the browser-generated E2E identity: the public key and the private key
 * sealed with a password-derived key. The server cannot unwrap it.
 */
authRoutes.post("/keys", requireAuth, async (c) => {
  const user = c.get("user")!;
  const body = await c.req.json<{
    publicKey?: string;
    wrappedPrivateKey?: string;
    kdfSalt?: string;
  }>();
  if (!body.publicKey || !body.wrappedPrivateKey || !body.kdfSalt) {
    return c.json({ error: "Incomplete key material" }, 400);
  }
  await run(
    c.env.DB,
    "UPDATE users SET public_key = ?, wrapped_private_key = ?, kdf_salt = ? WHERE user_id = ?",
    body.publicKey,
    body.wrappedPrivateKey,
    body.kdfSalt,
    user.userId,
  );
  return c.json({ ok: true });
});

/**
 * Resets a secured identity (e.g. the user forgot their password). Records that
 * were encrypted to the old key become unreadable, so this requires the current
 * password and is intentionally narrow.
 */
authRoutes.post("/rekey", requireAuth, async (c) => {
  const user = c.get("user")!;
  const body = await c.req.json<{ password?: string }>();
  const row = await one<UserRow>(c.env.DB, "SELECT * FROM users WHERE user_id = ?", user.userId);
  if (!row) return c.json({ error: "Account not found" }, 404);
  if (!body.password || !(await verifyPassword(body.password, row.password_hash, row.password_salt))) {
    return c.json({ error: "Password incorrect" }, 401);
  }
  await run(c.env.DB, "UPDATE users SET public_key = NULL, wrapped_private_key = NULL WHERE user_id = ?", user.userId);
  return c.json({ ok: true });
});

/** Creates a login for a staff member or a patient (admin only). */
authRoutes.post("/create-user", requireAuth, async (c) => {
  const actor = c.get("user")!;
  if (actor.role !== "admin" && actor.role !== "receptionist") {
    return c.json({ error: "Not allowed" }, 403);
  }
  const body = await c.req.json<{
    role?: string;
    username?: string;
    password?: string;
    fullName?: string;
    phone?: string;
    email?: string;
    doctorId?: number;
    patientId?: number;
  }>();
  const role = body.role ?? "";
  const allowed =
    actor.role === "admin"
      ? ["admin", "doctor", "nurse", "receptionist", "pharmacist", "patient"]
      : ["patient"];
  if (!allowed.includes(role)) return c.json({ error: "Role not allowed" }, 403);
  const username = (body.username ?? "").trim();
  const password = body.password ?? "";
  if (username.length < 3) return c.json({ error: "Username needs at least 3 characters" }, 400);
  if (password.length < 8) return c.json({ error: "Password needs at least 8 characters" }, 400);

  const clash = await one(c.env.DB, "SELECT user_id FROM users WHERE lower(username) = lower(?)", username);
  if (clash) return c.json({ error: "That username is taken" }, 409);

  const phone = normalizePhone(body.phone);
  const email = normalizeEmail(body.email);
  if (!(await identityIsFree(c.env.DB, phone, email))) {
    return c.json({ error: "That mobile number or email is already linked to another login" }, 409);
  }

  const { hash, salt } = await hashPassword(password);
  const res = await run(
    c.env.DB,
    `INSERT INTO users
       (role, username, password_hash, password_salt, full_name, phone, email, patient_id, doctor_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    role,
    username,
    hash,
    salt,
    body.fullName ?? username,
    phone,
    email,
    body.patientId ?? null,
    body.doctorId ?? null,
  );
  if (role === "patient" && body.patientId) {
    await run(c.env.DB, "UPDATE patients SET username = ? WHERE patient_id = ?", username, body.patientId);
  }
  if (role === "doctor" && body.doctorId) {
    await run(c.env.DB, "UPDATE doctors SET username = ? WHERE doctor_id = ?", username, body.doctorId);
  }
  return c.json({ ok: true, userId: Number(res.insertId) });
});

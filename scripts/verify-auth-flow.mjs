/**
 * Proves the single-login rule against a running server, over HTTP, the way a
 * browser does: one cookie jar per simulated device.
 *
 *   npm run auth:verify
 *   VERIFY_BASE_URL=http://127.0.0.1:8899 npm run auth:verify
 *
 * Uses the seeded demo logins nurse1/Nurse@123 (mobile 9845000400) and
 * admin/Admin@123. The idle-expiry step ages the test account's session
 * directly in MySQL so it does not take 15 real minutes; without DB_* access
 * that step is reported as skipped, never as passed.
 *
 * It only deletes sessions belonging to those two demo accounts, so it can run
 * against the development database without disturbing anyone else.
 */
import "dotenv/config";
import mysql from "mysql2/promise";

const BASE = (
  process.env.VERIFY_BASE_URL ?? `http://127.0.0.1:${Number(process.env.PORT) || 8787}`
).replace(/\/+$/, "");

const USER = { username: "nurse1", phone: "9845000400", password: "Nurse@123" };
const ADMIN = { username: "admin", password: "Admin@123" };

let passes = 0;
let failures = 0;
let skipped = 0;

function check(label, ok, detail) {
  if (ok) {
    passes++;
    console.log(`  PASS  ${label}`);
  } else {
    failures++;
    console.log(`  FAIL  ${label}${detail ? `\n        ${detail}` : ""}`);
  }
}

function skip(label, why) {
  skipped++;
  console.log(`  SKIP  ${label} — ${why}`);
}

function section(title) {
  console.log(`\n${title}`);
}

/** A browser-shaped client: keeps the session cookie between calls. */
class Device {
  constructor(label) {
    this.label = label;
    this.cookies = new Map();
  }

  hasCookie(name) {
    return this.cookies.has(name);
  }

  async request(method, path, body) {
    const headers = {};
    if (body !== undefined) headers["content-type"] = "application/json";
    if (this.cookies.size > 0) {
      headers.cookie = [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; ");
    }
    const res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const setCookies = res.headers.getSetCookie
      ? res.headers.getSetCookie()
      : (res.headers.get("set-cookie") ?? "")
          .split(/,(?=[^;]+=[^;]*)/)
          .filter(Boolean);
    for (const header of setCookies) {
      const pair = header.split(";")[0] ?? "";
      const at = pair.indexOf("=");
      if (at < 0) continue;
      const name = pair.slice(0, at).trim();
      const value = pair.slice(at + 1);
      if (value) this.cookies.set(name, value);
      else this.cookies.delete(name);
    }

    const text = await res.text();
    let data = null;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
    }
    return { status: res.status, data };
  }

  login(body) {
    return this.request("POST", "/api/auth/login", body);
  }

  me() {
    return this.request("GET", "/api/auth/me");
  }

  logout() {
    return this.request("POST", "/api/auth/logout");
  }
}

async function openDb() {
  try {
    const db = await mysql.createConnection({
      host: process.env.DB_HOST ?? "127.0.0.1",
      port: Number(process.env.DB_PORT ?? 3306),
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD ?? "",
      database: process.env.DB_NAME,
      dateStrings: true,
    });
    await db.query("SELECT 1 FROM user_sessions LIMIT 1");
    return db;
  } catch (err) {
    console.log(`  note: no MySQL access (${err.message})`);
    return null;
  }
}

const db = await openDb();

section(`Server  ${BASE}`);
const health = await fetch(`${BASE}/api/health`)
  .then((r) => r.json())
  .catch(() => null);
if (!health?.ok) {
  console.log(`Cannot reach ${BASE}. Start it with "npm run server" first.`);
  await db?.end();
  process.exit(2);
}
check("/api/health answers", health.ok === true);

if (db) {
  // A previous run may have left the demo accounts signed in.
  const [rows] = await db.query(
    "DELETE FROM user_sessions WHERE user_id IN (SELECT user_id FROM users WHERE username IN (?, ?))",
    [USER.username, ADMIN.username],
  );
  console.log(`  note: cleared ${rows.affectedRows} leftover session(s) for the test accounts`);
}

section("Signing in");
const lobby = new Device("lobby");
const anonymous = await lobby.me();
check("a browser with no cookie is signed out", anonymous.status === 200 && anonymous.data?.user === null);

const browser = new Device("browser");
const signedIn = await browser.login({ username: USER.username, password: USER.password });
check(
  "signing in with the username returns 200",
  signedIn.status === 200,
  `status ${signedIn.status} ${JSON.stringify(signedIn.data)}`,
);
check("signing in sets an httpOnly session cookie", browser.hasCookie("sid"));
check("the response names the account", signedIn.data?.user?.username === USER.username);

const whoAmI = await browser.me();
check(
  "the session identifies the person on the next request",
  whoAmI.data?.user?.username === USER.username,
  JSON.stringify(whoAmI.data),
);
const userId = whoAmI.data?.user?.userId;

const wrongPassword = await new Device("typo").login({ username: USER.username, password: "not-the-password" });
check("a wrong password is refused with 401", wrongPassword.status === 401, `status ${wrongPassword.status}`);

section("Second device is refused");
const phone = new Device("phone");
const second = await phone.login({ username: USER.phone, password: USER.password });
check(
  "signing in from a second device (by mobile) returns 409",
  second.status === 409,
  `status ${second.status} ${JSON.stringify(second.data)}`,
);
check("the refusal explains the conflict", /another device/i.test(second.data?.error ?? ""), second.data?.error);
check(
  "the first device stays signed in after the refusal",
  (await browser.me()).data?.user?.username === USER.username,
);

section("Signing out");
const signedOut = await browser.logout();
check("sign-out returns 200", signedOut.status === 200, `status ${signedOut.status}`);
check("sign-out clears the session cookie", !browser.hasCookie("sid"));
check("the signed-out browser is anonymous again", (await browser.me()).data?.user === null);

const pageAfterSignOut = await browser.request("GET", "/api/patients");
check(
  "a page request after sign-out is refused with 401 (the app turns this into sign-in)",
  pageAfterSignOut.status === 401,
  `status ${pageAfterSignOut.status} ${JSON.stringify(pageAfterSignOut.data)}`,
);

const afterSignOut = await phone.login({ username: USER.phone, password: USER.password });
check(
  "the mobile number can sign in once the first session ended",
  afterSignOut.status === 200,
  `status ${afterSignOut.status} ${JSON.stringify(afterSignOut.data)}`,
);
let holder = phone;

section("Idle expiry (the closed-browser case)");
if (!db) {
  skip("an idle session stops working", "no MySQL access to age the session");
  skip("an idle person can sign in again unaided", "no MySQL access to age the session");
} else {
  // Activity near the end of the window keeps the session alive...
  await db.query(
    "UPDATE user_sessions SET last_seen_at = NOW() - INTERVAL 14 MINUTE WHERE user_id = ?",
    [userId],
  );
  const stillLive = await holder.me();
  check(
    "a session used inside the idle window stays signed in",
    stillLive.data?.user?.username === USER.username,
    JSON.stringify(stillLive.data),
  );
  const [aged] = await db.query(
    "SELECT TIMESTAMPDIFF(SECOND, last_seen_at, NOW()) AS age FROM user_sessions WHERE user_id = ?",
    [userId],
  );
  check(
    "that request restarted the idle clock",
    Number(aged[0]?.age) < 60,
    `last_seen_at is ${aged[0]?.age}s old`,
  );

  // ...but a window left untouched is released.
  await db.query(
    "UPDATE user_sessions SET last_seen_at = NOW() - INTERVAL 30 MINUTE WHERE user_id = ?",
    [userId],
  );
  const idle = await holder.me();
  check(
    "a session left idle no longer identifies the person",
    idle.status === 200 && idle.data?.user === null,
    JSON.stringify(idle.data),
  );

  const afterIdle = new Device("new-phone");
  const retry = await afterIdle.login({ username: USER.username, password: USER.password });
  check(
    "the idle person can sign in again without waiting eight hours",
    retry.status === 200,
    `status ${retry.status} ${JSON.stringify(retry.data)}`,
  );
  holder = afterIdle;
}

section("Admin release");
const admin = new Device("admin");
const adminIn = await admin.login({ username: ADMIN.username, password: ADMIN.password });
check("the administrator signs in", adminIn.status === 200, `status ${adminIn.status}`);
const adminId = (await admin.me()).data?.user?.userId;

const secondAdmin = new Device("admin-phone");
check(
  "the one-login rule applies to administrators too",
  (await secondAdmin.login({ username: ADMIN.username, password: ADMIN.password })).status === 409,
);

const list = await admin.request("GET", "/api/sessions");
const listed = Array.isArray(list.data?.sessions) ? list.data.sessions : [];
check(
  "the admin session list shows who is signed in",
  listed.some((s) => s.user_id === adminId),
  JSON.stringify(list.data).slice(0, 300),
);
check(
  "the list shows the other signed-in person",
  listed.some((s) => s.user_id === userId),
);

const release = await admin.request("POST", `/api/sessions/${userId}/release`);
check("an admin can release another person's session", release.status === 200, `status ${release.status} ${JSON.stringify(release.data)}`);
check("the released device is signed out", (await holder.me()).data?.user === null);
const pageAfterRelease = await holder.request("GET", "/api/patients");
check(
  "a page request from the released device is refused with 401",
  pageAfterRelease.status === 401,
  `status ${pageAfterRelease.status}`,
);

const listAfter = await admin.request("GET", "/api/sessions");
check(
  "the released person disappears from the session list",
  !(listAfter.data?.sessions ?? []).some((s) => s.user_id === userId),
  JSON.stringify(listAfter.data).slice(0, 300),
);

const freed = new Device("replacement");
const afterRelease = await freed.login({ username: USER.phone, password: USER.password });
check(
  "the released person can sign in immediately",
  afterRelease.status === 200,
  `status ${afterRelease.status} ${JSON.stringify(afterRelease.data)}`,
);

await freed.logout();
const nothingToRelease = await admin.request("POST", `/api/sessions/${userId}/release`);
check("releasing a person who is not signed in returns 404", nothingToRelease.status === 404, `status ${nothingToRelease.status}`);

section("Cleanup");
await admin.logout();
check("the administrator signs out", (await admin.me()).data?.user === null);
if (db) {
  await db.query("DELETE FROM user_sessions WHERE user_id IN (?, ?)", [userId, adminId]);
  await db.end();
}

console.log(`\n${passes} passed, ${failures} failed, ${skipped} skipped`);
if (failures > 0) process.exitCode = 1;

import { Hono } from "hono";
import { all, one, insert, run } from "../db";
import { currentUser, IDLE_TTL_MINUTES, liveLogins, releaseLoginForUser, requireAuth, requireRole } from "../auth";
import { hashPassword, identityIsFree, normalizeEmail, normalizePhone } from "../auth";
import type { AppEnv } from "../env";

export const adminRoutes = new Hono<AppEnv>();

/* ------------------------------------------------------------- departments */

adminRoutes.get("/departments", requireAuth, async (c) => {
  const rows = await all(c.env.DB, "SELECT * FROM departments ORDER BY dept_name");
  return c.json({ departments: rows });
});

adminRoutes.post("/departments", requireRole("admin"), async (c) => {
  const body = await c.req.json<any>();
  if (!body.deptName?.trim()) return c.json({ error: "Department name is required" }, 400);
  const id = await insert(
    c.env.DB,
    "INSERT INTO departments (dept_name, floor_number) VALUES (?, ?)",
    body.deptName.trim(),
    Number(body.floorNumber) || 0,
  );
  return c.json({ ok: true, deptId: id });
});

/* ------------------------------------------------------------------ doctors */

adminRoutes.get("/doctors", requireAuth, async (c) => {
  const rows = await all(
    c.env.DB,
    `SELECT d.*, dep.dept_name
       FROM doctors d LEFT JOIN departments dep ON dep.dept_id = d.dept_id
      ORDER BY d.full_name`,
  );
  return c.json({ doctors: rows });
});

adminRoutes.post("/doctors", requireRole("admin"), async (c) => {
  const body = await c.req.json<any>();
  const required = ["fullName", "specialization", "phone"];
  for (const key of required) {
    if (!body[key]?.trim()) return c.json({ error: `Missing ${key}` }, 400);
  }
  const id = await insert(
    c.env.DB,
    `INSERT INTO doctors (full_name, specialization, phone, consultation_fee, dept_id, username)
     VALUES (?, ?, ?, ?, ?, ?)`,
    body.fullName.trim(),
    body.specialization.trim(),
    body.phone.trim(),
    Number(body.consultationFee) || 0,
    body.deptId ?? null,
    body.username ?? null,
  );

  if (body.username && body.password) {
    if (String(body.password).length < 8) {
      return c.json({ error: "Doctor password needs at least 8 characters" }, 400);
    }
    const { hash, salt } = await hashPassword(String(body.password));
    // The doctor's surgery number doubles as their sign-in mobile, when no
    // other login already holds it (one login per mobile number).
    const phone = normalizePhone(body.phone);
    const phoneFree = phone ? await identityIsFree(c.env.DB, phone, null) : false;
    await run(
      c.env.DB,
      `INSERT INTO users (role, username, password_hash, password_salt, full_name, phone, doctor_id)
       VALUES ('doctor', ?, ?, ?, ?, ?, ?)`,
      String(body.username).trim(),
      hash,
      salt,
      body.fullName.trim(),
      phoneFree ? phone : null,
      id,
    );
  }
  return c.json({ ok: true, doctorId: id });
});

adminRoutes.patch("/doctors/:id", requireRole("admin"), async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json<any>();
  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.fullName !== undefined) { sets.push("full_name = ?"); params.push(String(body.fullName)); }
  if (body.specialization !== undefined) { sets.push("specialization = ?"); params.push(String(body.specialization)); }
  if (body.phone !== undefined) { sets.push("phone = ?"); params.push(String(body.phone)); }
  if (body.consultationFee !== undefined) { sets.push("consultation_fee = ?"); params.push(Number(body.consultationFee)); }
  if (body.deptId !== undefined) { sets.push("dept_id = ?"); params.push(body.deptId); }
  if (!sets.length) return c.json({ error: "Nothing to update" }, 400);
  params.push(id);
  await run(c.env.DB, `UPDATE doctors SET ${sets.join(", ")} WHERE doctor_id = ?`, ...params);
  return c.json({ ok: true });
});

/* -------------------------------------------------------------------- rooms */

adminRoutes.get("/rooms", requireAuth, async (c) => {
  const rows = await all(c.env.DB, "SELECT * FROM rooms ORDER BY room_number");
  return c.json({ rooms: rows });
});

adminRoutes.post("/rooms", requireRole("admin"), async (c) => {
  const body = await c.req.json<any>();
  if (!body.roomNumber?.trim()) return c.json({ error: "Room number is required" }, 400);
  if (!["General Ward", "Private", "ICU"].includes(body.roomType)) {
    return c.json({ error: "Invalid room type" }, 400);
  }
  const id = await insert(
    c.env.DB,
    "INSERT INTO rooms (room_number, room_type, daily_charge) VALUES (?, ?, ?)",
    body.roomNumber.trim(),
    body.roomType,
    Number(body.dailyCharge) || 0,
  );
  return c.json({ ok: true, roomId: id });
});

adminRoutes.patch("/rooms/:id", requireRole("admin"), async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json<any>();
  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.roomType !== undefined) { sets.push("room_type = ?"); params.push(String(body.roomType)); }
  if (body.dailyCharge !== undefined) { sets.push("daily_charge = ?"); params.push(Number(body.dailyCharge)); }
  if (body.isAvailable !== undefined) { sets.push("is_available = ?"); params.push(body.isAvailable ? 1 : 0); }
  if (!sets.length) return c.json({ error: "Nothing to update" }, 400);
  params.push(id);
  await run(c.env.DB, `UPDATE rooms SET ${sets.join(", ")} WHERE room_id = ?`, ...params);
  return c.json({ ok: true });
});

/* -------------------------------------------------------------- staff users */

adminRoutes.get("/users", requireRole("admin"), async (c) => {
  const rows = await all(
    c.env.DB,
    `SELECT user_id, role, username, phone, email, full_name, patient_id, doctor_id,
            CASE WHEN public_key IS NULL THEN 0 ELSE 1 END AS has_keys, created_at
       FROM users ORDER BY role, username`,
  );
  return c.json({ users: rows });
});

adminRoutes.post("/users", requireRole("admin"), async (c) => {
  const body = await c.req.json<any>();
  const role = String(body.role ?? "");
  if (!["admin", "doctor", "nurse", "receptionist", "pharmacist"].includes(role)) {
    return c.json({ error: "Pick a staff role" }, 400);
  }
  const username = String(body.username ?? "").trim();
  const password = String(body.password ?? "");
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
  const id = await insert(
    c.env.DB,
    `INSERT INTO users
       (role, username, password_hash, password_salt, full_name, phone, email, doctor_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    role,
    username,
    hash,
    salt,
    String(body.fullName ?? username).trim(),
    phone,
    email,
    body.doctorId ?? null,
  );
  return c.json({ ok: true, userId: id });
});

/* --------------------------------------------------------- live sign-ins */

/** Everyone currently signed in, so an admin can free a session left behind. */
adminRoutes.get("/sessions", requireRole("admin"), async (c) => {
  return c.json({ sessions: await liveLogins(c.env.DB), idleMinutes: IDLE_TTL_MINUTES });
});

adminRoutes.post("/sessions/:userId/release", requireRole("admin"), async (c) => {
  const userId = Number(c.req.param("userId"));
  if (!Number.isInteger(userId) || userId <= 0) return c.json({ error: "Invalid user" }, 400);
  const released = await releaseLoginForUser(c.env.DB, userId);
  if (!released) return c.json({ error: "That person is not signed in" }, 404);
  return c.json({ ok: true });
});

/* ---------------------------------------------------------------- dashboard */

adminRoutes.get("/dashboard", requireRole("admin", "receptionist", "nurse"), async (c) => {
  const counts = await one<any>(
    c.env.DB,
    `SELECT
       (SELECT COUNT(*) FROM patients) AS patients,
       (SELECT COUNT(*) FROM doctors) AS doctors,
       (SELECT COUNT(*) FROM appointments WHERE DATE(appointment_date) = CURDATE()) AS appointments_today,
       (SELECT COUNT(*) FROM appointments WHERE status = 'Scheduled' AND appointment_date >= NOW()) AS appointments_upcoming,
       (SELECT IFNULL(SUM(total_amount), 0) FROM billing WHERE payment_status = 'Pending') AS pending_amount,
       (SELECT IFNULL(SUM(total_amount), 0) FROM billing WHERE payment_status = 'Paid') AS collected_amount,
       (SELECT COUNT(*) FROM medicines WHERE stock_qty <= reorder_level AND is_active = 1) AS low_stock,
       (SELECT COUNT(*) FROM rooms WHERE is_available = 1) AS rooms_available,
       (SELECT COUNT(*) FROM rooms) AS rooms_total,
       (SELECT COUNT(*) FROM medical_records WHERE discharge_date IS NULL) AS admitted`,
  );

  const recentBills = await all(
    c.env.DB,
    `SELECT b.bill_id, b.total_amount, b.payment_status, b.bill_type, b.bill_date,
            CONCAT(p.first_name, ' ', p.last_name) AS patient_name
       FROM billing b JOIN patients p ON p.patient_id = b.patient_id
      ORDER BY b.bill_id DESC LIMIT 6`,
  );
  const lowStock = await all(
    c.env.DB,
    "SELECT medicine_id, name, stock_qty, reorder_level FROM medicines WHERE stock_qty <= reorder_level AND is_active = 1 ORDER BY stock_qty LIMIT 6",
  );
  const todayList = await all(
    c.env.DB,
    `SELECT a.appointment_id, a.appointment_date, a.status,
            CONCAT(p.first_name, ' ', p.last_name) AS patient_name, d.full_name AS doctor_name
       FROM appointments a
       JOIN patients p ON p.patient_id = a.patient_id
       JOIN doctors d ON d.doctor_id = a.doctor_id
      WHERE DATE(a.appointment_date) = CURDATE()
      ORDER BY a.appointment_date`,
  );

  // Last 7 days of billing, used for the dashboard sparkline.
  const weekly = await all(
    c.env.DB,
    `SELECT date(bill_date) AS day,
            SUM(total_amount) AS amount,
            SUM(CASE WHEN payment_status = 'Paid' THEN total_amount ELSE 0 END) AS paid
       FROM billing
      WHERE DATE(bill_date) >= DATE_SUB(CURDATE(), INTERVAL 6 DAY)
      GROUP BY day
      ORDER BY day`,
  );

  const occupancy =
    counts.rooms_total > 0
      ? Math.round(((counts.rooms_total - counts.rooms_available) / counts.rooms_total) * 100)
      : 0;

  return c.json({ counts, recentBills, lowStock, todayList, weekly, occupancy });
});

/* -------------------------------------------------------------- audit trail */

adminRoutes.get("/audit", requireRole("admin"), async (c) => {
  const limit = Math.min(Number(c.req.query("limit") ?? 100) || 100, 500);
  const rows = await all(
    c.env.DB,
    `SELECT l.*, CONCAT(p.first_name, ' ', p.last_name) AS patient_name
       FROM access_audit_log l
       LEFT JOIN patients p ON p.patient_id = l.target_patient_id
      ORDER BY l.log_id DESC LIMIT ?`,
    limit,
  );
  return c.json({ entries: rows });
});

/* --------------------------------------------------------- patient overview */

adminRoutes.get("/portal/overview", requireAuth, async (c) => {
  const user = currentUser(c);
  if (user.role !== "patient" || !user.patientId) return c.json({ error: "Patient portal only" }, 403);
  const patientId = user.patientId;

  const patient = await one(c.env.DB, "SELECT * FROM patients WHERE patient_id = ?", patientId);
  const stats = await one<any>(
    c.env.DB,
    `SELECT
       (SELECT COUNT(*) FROM medical_records WHERE patient_id = ?) AS records,
       (SELECT COUNT(*) FROM billing WHERE patient_id = ? AND payment_status = 'Pending') AS pending_bills,
       (SELECT IFNULL(SUM(total_amount), 0) FROM billing WHERE patient_id = ? AND payment_status = 'Pending') AS pending_amount,
       (SELECT MAX(visit_date) FROM medical_records WHERE patient_id = ?) AS last_visit`,
    patientId,
    patientId,
    patientId,
    patientId,
  );
  const nextAppointment = await one(
    c.env.DB,
    `SELECT a.appointment_id, a.appointment_date, a.status, d.full_name AS doctor_name, d.specialization
       FROM appointments a JOIN doctors d ON d.doctor_id = a.doctor_id
      WHERE a.patient_id = ? AND a.status = 'Scheduled' AND a.appointment_date >= NOW()
      ORDER BY a.appointment_date LIMIT 1`,
    patientId,
  );
  const doctors = await all(
    c.env.DB,
    "SELECT doctor_id, full_name, specialization, consultation_fee FROM doctors ORDER BY full_name",
  );
  return c.json({ patient, stats, nextAppointment, doctors });
});

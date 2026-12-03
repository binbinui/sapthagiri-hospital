import { Hono } from "hono";
import { all, one, insert, run, type Db } from "../db";
import {
  currentUser,
  hashPassword,
  identityIsFree,
  normalizePhone,
  requireAuth,
  requireRole,
} from "../auth";
import type { AppEnv } from "../env";

export const patientRoutes = new Hono<AppEnv>();

/** True when this doctor is responsible for the patient (record or appointment). */
export async function doctorTreatsPatient(
  db: Db,
  doctorId: number,
  patientId: number,
): Promise<boolean> {
  const row = await one(
    db,
    `SELECT 1 AS ok WHERE EXISTS (SELECT 1 FROM medical_records WHERE doctor_id = ? AND patient_id = ?)
       OR EXISTS (SELECT 1 FROM appointments WHERE doctor_id = ? AND patient_id = ?)`,
    doctorId,
    patientId,
    doctorId,
    patientId,
  );
  return !!row;
}

patientRoutes.get("/", requireAuth, async (c) => {
  const user = currentUser(c);
  const q = (c.req.query("q") ?? "").trim();
  const like = `%${q}%`;

  if (user.role === "patient") {
    const rows = await all(
      c.env.DB,
      "SELECT * FROM patients WHERE patient_id = ?",
      user.patientId ?? -1,
    );
    return c.json({ patients: rows });
  }

  if (user.role === "doctor") {
    const rows = await all(
      c.env.DB,
      `SELECT DISTINCT p.* FROM patients p
        WHERE (CONCAT(p.first_name, ' ', p.last_name) LIKE ? OR p.phone LIKE ?)
          AND (EXISTS (SELECT 1 FROM medical_records m WHERE m.patient_id = p.patient_id AND m.doctor_id = ?)
            OR EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = p.patient_id AND a.doctor_id = ?))
        ORDER BY p.first_name`,
      like,
      like,
      user.doctorId ?? -1,
      user.doctorId ?? -1,
    );
    return c.json({ patients: rows });
  }

  if (!["admin", "receptionist", "nurse", "pharmacist"].includes(user.role)) {
    return c.json({ error: "Not allowed" }, 403);
  }
  const rows = await all(
    c.env.DB,
    `SELECT * FROM patients
      WHERE CONCAT(first_name, ' ', last_name) LIKE ? OR phone LIKE ?
      ORDER BY patient_id DESC LIMIT 200`,
    like,
    like,
  );
  return c.json({ patients: rows });
});

patientRoutes.post("/", requireRole("admin", "receptionist"), async (c) => {
  const body = await c.req.json<Record<string, string>>();
  const required = ["first_name", "last_name", "dob", "gender", "phone"];
  for (const key of required) {
    if (!body[key]?.trim()) return c.json({ error: `Missing ${key.replace("_", " ")}` }, 400);
  }
  if (!["Male", "Female", "Other"].includes(body.gender)) {
    return c.json({ error: "Invalid gender" }, 400);
  }
  const id = await insert(
    c.env.DB,
    `INSERT INTO patients (first_name, last_name, dob, gender, blood_group, phone, address)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    body.first_name.trim(),
    body.last_name.trim(),
    body.dob,
    body.gender,
    body.blood_group ?? null,
    body.phone.trim(),
    body.address ?? null,
  );
  return c.json({ ok: true, patientId: id });
});

patientRoutes.get("/:id", requireAuth, async (c) => {
  const user = currentUser(c);
  const id = Number(c.req.param("id"));
  if (!Number.isInteger(id)) return c.json({ error: "Bad patient id" }, 400);

  if (user.role === "patient" && user.patientId !== id) {
    return c.json({ error: "Not allowed" }, 403);
  }
  if (user.role === "doctor" && !(await doctorTreatsPatient(c.env.DB, user.doctorId ?? -1, id))) {
    return c.json({ error: "Not your patient" }, 403);
  }

  const row = await one(c.env.DB, "SELECT * FROM patients WHERE patient_id = ?", id);
  if (!row) return c.json({ error: "Patient not found" }, 404);
  return c.json({ patient: row });
});

patientRoutes.patch("/:id", requireRole("admin", "receptionist"), async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json<Record<string, string>>();
  const fields: Record<string, string | null> = {
    first_name: body.first_name ?? null,
    last_name: body.last_name ?? null,
    dob: body.dob ?? null,
    gender: body.gender ?? null,
    blood_group: body.blood_group ?? null,
    phone: body.phone ?? null,
    address: body.address ?? null,
  };
  const sets: string[] = [];
  const params: unknown[] = [];
  for (const [key, value] of Object.entries(fields)) {
    if (value !== null) {
      sets.push(`${key} = ?`);
      params.push(value);
    }
  }
  if (!sets.length) return c.json({ error: "Nothing to update" }, 400);
  params.push(id);
  await run(c.env.DB, `UPDATE patients SET ${sets.join(", ")} WHERE patient_id = ?`, ...params);
  return c.json({ ok: true });
});

/** Public key of a patient, so their treating doctor can wrap a record key. */
patientRoutes.get("/:id/public-key", requireRole("doctor", "admin", "receptionist"), async (c) => {
  const user = currentUser(c);
  const id = Number(c.req.param("id"));
  if (user.role === "doctor" && !(await doctorTreatsPatient(c.env.DB, user.doctorId ?? -1, id))) {
    return c.json({ error: "Not your patient" }, 403);
  }
  const row = await one<{ public_key: string | null }>(
    c.env.DB,
    "SELECT public_key FROM users WHERE patient_id = ? LIMIT 1",
    id,
  );
  if (!row?.public_key) {
    return c.json({ error: "Patient has not activated their secure portal yet" }, 409);
  }
  return c.json({ publicKey: row.public_key });
});

/** Turns a registered patient into a portal user. */
patientRoutes.post("/:id/account", requireRole("admin", "receptionist"), async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json<{ username?: string; password?: string }>();
  const username = (body.username ?? "").trim();
  const password = body.password ?? "";
  if (username.length < 3) return c.json({ error: "Username needs at least 3 characters" }, 400);
  if (password.length < 8) return c.json({ error: "Password needs at least 8 characters" }, 400);

  const patient = await one<{ first_name: string; last_name: string; phone: string }>(
    c.env.DB,
    "SELECT first_name, last_name, phone FROM patients WHERE patient_id = ?",
    id,
  );
  if (!patient) return c.json({ error: "Patient not found" }, 404);

  const existing = await one(c.env.DB, "SELECT user_id FROM users WHERE patient_id = ?", id);
  if (existing) return c.json({ error: "This patient already has a portal account" }, 409);
  const clash = await one(c.env.DB, "SELECT user_id FROM users WHERE lower(username) = lower(?)", username);
  if (clash) return c.json({ error: "That username is taken" }, 409);

  const { hash, salt } = await hashPassword(password);
  // The patient's registered mobile becomes their sign-in number, unless
  // another login already uses it (one login per mobile number).
  const phone = normalizePhone(patient.phone);
  const phoneFree = phone ? await identityIsFree(c.env.DB, phone, null) : false;
  await run(
    c.env.DB,
    `INSERT INTO users (role, username, password_hash, password_salt, full_name, phone, patient_id)
     VALUES ('patient', ?, ?, ?, ?, ?, ?)`,
    username,
    hash,
    salt,
    `${patient.first_name} ${patient.last_name}`,
    phoneFree ? phone : null,
    id,
  );
  await run(c.env.DB, "UPDATE patients SET username = ? WHERE patient_id = ?", username, id);
  return c.json({ ok: true });
});

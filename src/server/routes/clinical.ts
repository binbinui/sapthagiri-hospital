import { Hono } from "hono";
import { all, one, insert, run, type Db } from "../db";
import { currentUser, requireAuth, requireRole } from "../auth";
import type { AppEnv } from "../env";
import { doctorTreatsPatient } from "./patients";
import type { AppointmentListRow } from "../../shared/schema";

export const recordRoutes = new Hono<AppEnv>();
export const appointmentRoutes = new Hono<AppEnv>();

interface Cipher {
  iv: string;
  ct: string;
}

function seal(field: Cipher | null | undefined): string | null {
  if (!field?.iv || !field?.ct) return null;
  return `${field.iv}.${field.ct}`;
}

export function openSealed(
  value: string | Buffer | Uint8Array | null,
): Cipher | null {
  if (value == null) return null;
  // A database created from the older template dump keeps these columns as
  // VARBINARY, which mysql2 returns as bytes instead of the string the app
  // writes. Decode it here so one legacy row cannot fail the whole list.
  const text = typeof value === "string" ? value : Buffer.from(value).toString("utf8");
  if (!text) return null;
  const [iv, ...rest] = text.split(".");
  const ct = rest.join(".");
  if (!iv || !ct) return null;
  return { iv, ct };
}

async function logAccess(
  db: Db,
  actor: string,
  action: string,
  patientId: number,
): Promise<void> {
  await run(
    db,
    "INSERT INTO access_audit_log (actor_user, action_type, target_patient_id) VALUES (?, ?, ?)",
    actor,
    action,
    patientId,
  );
}

/* ------------------------------------------------------------------ records */

recordRoutes.get("/", requireAuth, async (c) => {
  const user = currentUser(c);
  const patientFilter = Number(c.req.query("patient_id") ?? 0);

  if (user.role === "doctor") {
    const rows = await all(
      c.env.DB,
      `SELECT m.record_id, m.patient_id, m.doctor_id, m.visit_date, m.discharge_date,
              m.diagnosis, m.prescription, r.room_number,
              CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
              d.full_name AS doctor_name,
              e.wrapped_key, e.iv AS env_iv, e.ephemeral_public_key, e.key_salt
         FROM medical_records m
         JOIN patients p ON p.patient_id = m.patient_id
         JOIN doctors d ON d.doctor_id = m.doctor_id
         LEFT JOIN rooms r ON r.room_id = m.room_id
         LEFT JOIN record_key_envelopes e
                ON e.record_id = m.record_id AND e.recipient_type = 'doctor' AND e.recipient_id = ?
        WHERE m.doctor_id = ? ${patientFilter ? "AND m.patient_id = ?" : ""}
        ORDER BY m.visit_date DESC, m.record_id DESC`,
      user.doctorId ?? -1,
      user.doctorId ?? -1,
      ...(patientFilter ? [patientFilter] : []),
    );
    return c.json({ records: rows.map((r: any) => outRecord(r, true)) });
  }

  if (user.role === "patient") {
    const rows = await all(
      c.env.DB,
      `SELECT m.record_id, m.patient_id, m.doctor_id, m.visit_date, m.discharge_date,
              m.diagnosis, m.prescription, r.room_number,
              CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
              d.full_name AS doctor_name, d.specialization,
              e.wrapped_key, e.iv AS env_iv, e.ephemeral_public_key, e.key_salt
         FROM medical_records m
         JOIN patients p ON p.patient_id = m.patient_id
         JOIN doctors d ON d.doctor_id = m.doctor_id
         LEFT JOIN rooms r ON r.room_id = m.room_id
         LEFT JOIN record_key_envelopes e
                ON e.record_id = m.record_id AND e.recipient_type = 'patient' AND e.recipient_id = ?
        WHERE m.patient_id = ?
        ORDER BY m.visit_date DESC, m.record_id DESC`,
      user.patientId ?? -1,
      user.patientId ?? -1,
    );
    return c.json({ records: rows.map((r: any) => outRecord(r, true)) });
  }

  // Front-desk / admin / nursing: visit metadata only, never the sealed fields.
  if (!["admin", "receptionist", "nurse"].includes(user.role)) {
    return c.json({ error: "Not allowed" }, 403);
  }
  const rows = await all(
    c.env.DB,
    `SELECT m.record_id, m.patient_id, m.doctor_id, m.visit_date, m.discharge_date,
            NULL AS diagnosis, NULL AS prescription, r.room_number,
            CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
            d.full_name AS doctor_name
       FROM medical_records m
       JOIN patients p ON p.patient_id = m.patient_id
       JOIN doctors d ON d.doctor_id = m.doctor_id
       LEFT JOIN rooms r ON r.room_id = m.room_id
      ORDER BY m.visit_date DESC, m.record_id DESC
      LIMIT 300`,
  );
  return c.json({ records: rows.map((r: any) => outRecord(r, false)) });
});

function outRecord(row: any, withCipher: boolean) {
  return {
    recordId: row.record_id,
    patientId: row.patient_id,
    doctorId: row.doctor_id,
    visitDate: row.visit_date,
    dischargeDate: row.discharge_date,
    roomNumber: row.room_number ?? null,
    patientName: row.patient_name,
    doctorName: row.doctor_name,
    specialization: row.specialization ?? null,
    diagnosis: withCipher ? openSealed(row.diagnosis) : null,
    prescription: withCipher ? openSealed(row.prescription) : null,
    envelope: row.wrapped_key
      ? {
          wrappedKey: row.wrapped_key,
          iv: row.env_iv,
          ephemeralPublicKey: row.ephemeral_public_key,
          keySalt: row.key_salt,
        }
      : null,
  };
}

recordRoutes.get("/:id", requireAuth, async (c) => {
  const user = currentUser(c);
  const id = Number(c.req.param("id"));
  const row = await one<any>(
    c.env.DB,
    `SELECT m.*, CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
            d.full_name AS doctor_name, d.specialization, r.room_number
       FROM medical_records m
       JOIN patients p ON p.patient_id = m.patient_id
       JOIN doctors d ON d.doctor_id = m.doctor_id
       LEFT JOIN rooms r ON r.room_id = m.room_id
      WHERE m.record_id = ?`,
    id,
  );
  if (!row) return c.json({ error: "Record not found" }, 404);

  const asPatient = user.role === "patient" && user.patientId === row.patient_id;
  const asDoctor = user.role === "doctor" && user.doctorId === row.doctor_id;
  if (!asPatient && !asDoctor) {
    return c.json({ error: "Only the patient and their treating doctor can open this record" }, 403);
  }
  await logAccess(c.env.DB, user.username, asPatient ? "VIEW_RECORD (patient)" : "VIEW_RECORD (doctor)", row.patient_id);

  const envelope = await one<any>(
    c.env.DB,
    `SELECT wrapped_key, iv, ephemeral_public_key, key_salt FROM record_key_envelopes
      WHERE record_id = ? AND recipient_type = ? AND recipient_id = ?`,
    id,
    asPatient ? "patient" : "doctor",
    asPatient ? user.patientId : user.doctorId,
  );

  return c.json({
    record: {
      recordId: row.record_id,
      patientId: row.patient_id,
      doctorId: row.doctor_id,
      visitDate: row.visit_date,
      dischargeDate: row.discharge_date,
      roomNumber: row.room_number,
      patientName: row.patient_name,
      doctorName: row.doctor_name,
      specialization: row.specialization,
      diagnosis: openSealed(row.diagnosis),
      prescription: openSealed(row.prescription),
    },
    envelope: envelope
      ? {
          wrappedKey: envelope.wrapped_key,
          iv: envelope.iv,
          ephemeralPublicKey: envelope.ephemeral_public_key,
          keySalt: envelope.key_salt,
        }
      : null,
  });
});

interface EnvelopeIn {
  recipientType: "patient" | "doctor";
  recipientId: number;
  ephemeralPublicKey: string;
  iv: string;
  wrappedKey: string;
  keySalt: string;
}

recordRoutes.post("/", requireRole("doctor"), async (c) => {
  const user = currentUser(c);
  const body = await c.req.json<any>();
  const patientId = Number(body.patientId);
  if (!patientId) return c.json({ error: "Choose a patient" }, 400);
  const patient = await one(c.env.DB, "SELECT patient_id FROM patients WHERE patient_id = ?", patientId);
  if (!patient) return c.json({ error: "Patient not found" }, 404);

  const visitDate = body.visitDate || new Date().toISOString().slice(0, 10);
  const diagnosis = seal(body.diagnosis);
  const prescription = seal(body.prescription);
  if (!diagnosis && !prescription) {
    return c.json({ error: "Nothing to save — add a diagnosis or prescription" }, 400);
  }

  const recordId = await insert(
    c.env.DB,
    `INSERT INTO medical_records (patient_id, doctor_id, visit_date, diagnosis, prescription, room_id)
     VALUES (?, ?, ?, ?, ?, ?)`,
    patientId,
    user.doctorId,
    visitDate,
    diagnosis,
    prescription,
    body.roomId ?? null,
  );

  const envelopes: EnvelopeIn[] = Array.isArray(body.envelopes) ? body.envelopes : [];
  for (const env of envelopes) {
    const valid =
      (env.recipientType === "patient" && env.recipientId === patientId) ||
      (env.recipientType === "doctor" && env.recipientId === user.doctorId);
    if (!valid || !env.wrappedKey) continue;
    await run(
      c.env.DB,
      `REPLACE INTO record_key_envelopes
         (record_id, recipient_type, recipient_id, ephemeral_public_key, iv, wrapped_key, key_salt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      recordId,
      env.recipientType,
      env.recipientId,
      env.ephemeralPublicKey,
      env.iv,
      env.wrappedKey,
      env.keySalt,
    );
  }

  await logAccess(c.env.DB, user.username, "CREATE_RECORD", patientId);
  return c.json({ ok: true, recordId });
});

recordRoutes.patch("/:id", requireRole("doctor"), async (c) => {
  const user = currentUser(c);
  const id = Number(c.req.param("id"));
  const row = await one<any>(c.env.DB, "SELECT * FROM medical_records WHERE record_id = ?", id);
  if (!row) return c.json({ error: "Record not found" }, 404);
  if (row.doctor_id !== user.doctorId) return c.json({ error: "Not your record" }, 403);

  const body = await c.req.json<any>();
  const sets: string[] = [];
  const params: unknown[] = [];

  if (body.diagnosis !== undefined) {
    sets.push("diagnosis = ?");
    params.push(seal(body.diagnosis));
  }
  if (body.prescription !== undefined) {
    sets.push("prescription = ?");
    params.push(seal(body.prescription));
  }
  if (body.roomId !== undefined) {
    sets.push("room_id = ?");
    params.push(body.roomId);
    if (body.roomId) {
      await run(c.env.DB, "UPDATE rooms SET is_available = 0 WHERE room_id = ?", body.roomId);
    }
  }
  if (body.dischargeDate) {
    sets.push("discharge_date = ?");
    params.push(body.dischargeDate);
  }
  if (!sets.length) return c.json({ error: "Nothing to update" }, 400);

  params.push(id);
  await run(c.env.DB, `UPDATE medical_records SET ${sets.join(", ")} WHERE record_id = ?`, ...params);
  await logAccess(c.env.DB, user.username, "UPDATE_RECORD", row.patient_id);

  const bill = await one<any>(
    c.env.DB,
    "SELECT bill_id, total_amount, payment_status, bill_type FROM billing WHERE record_id = ? AND bill_type = 'Consultation'",
    id,
  );
  return c.json({ ok: true, bill });
});

/** Adds a key envelope later (e.g. once the patient activates their portal). */
recordRoutes.post("/:id/share", requireRole("doctor"), async (c) => {
  const user = currentUser(c);
  const id = Number(c.req.param("id"));
  const row = await one<any>(c.env.DB, "SELECT * FROM medical_records WHERE record_id = ?", id);
  if (!row) return c.json({ error: "Record not found" }, 404);
  if (row.doctor_id !== user.doctorId) return c.json({ error: "Not your record" }, 403);

  const body = await c.req.json<{ envelopes?: EnvelopeIn[] }>();
  let added = 0;
  for (const env of body.envelopes ?? []) {
    const valid =
      (env.recipientType === "patient" && env.recipientId === row.patient_id) ||
      (env.recipientType === "doctor" && env.recipientId === user.doctorId);
    if (!valid || !env.wrappedKey) continue;
    await run(
      c.env.DB,
      `REPLACE INTO record_key_envelopes
         (record_id, recipient_type, recipient_id, ephemeral_public_key, iv, wrapped_key, key_salt)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id,
      env.recipientType,
      env.recipientId,
      env.ephemeralPublicKey,
      env.iv,
      env.wrappedKey,
      env.keySalt,
    );
    added++;
  }
  return c.json({ ok: true, added });
});

/* --------------------------------------------------------------- appointments */

appointmentRoutes.get("/", requireAuth, async (c) => {
  const user = currentUser(c);
  const base = `SELECT a.*, CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
                       d.full_name AS doctor_name, d.specialization
                  FROM appointments a
                  JOIN patients p ON p.patient_id = a.patient_id
                  JOIN doctors d ON d.doctor_id = a.doctor_id`;
  if (user.role === "patient") {
    const rows = await all<AppointmentListRow>(
      c.env.DB,
      `${base} WHERE a.patient_id = ? ORDER BY a.appointment_date DESC`,
      user.patientId ?? -1,
    );
    return c.json({ appointments: rows });
  }
  if (user.role === "doctor") {
    const rows = await all<AppointmentListRow>(
      c.env.DB,
      `${base} WHERE a.doctor_id = ? ORDER BY a.appointment_date DESC`,
      user.doctorId ?? -1,
    );
    return c.json({ appointments: rows });
  }
  if (!["admin", "receptionist", "nurse"].includes(user.role)) return c.json({ error: "Not allowed" }, 403);
  const rows = await all<AppointmentListRow>(c.env.DB, `${base} ORDER BY a.appointment_date DESC LIMIT 300`);
  return c.json({ appointments: rows });
});

appointmentRoutes.post("/", requireAuth, async (c) => {
  const user = currentUser(c);
  const body = await c.req.json<any>();
  // A patient asks for a slot; the front desk confirms it through the visit
  // request queue, so staff bookings stay direct and patient ones are reviewed.
  if (user.role === "patient") {
    return c.json(
      { error: "Send a visit request instead — the front desk confirms your slot." },
      403,
    );
  }
  if (!["admin", "receptionist", "nurse", "doctor"].includes(user.role)) {
    return c.json({ error: "Not allowed" }, 403);
  }
  const patientId = Number(body.patientId);

  const doctorId = Number(body.doctorId);
  if (!patientId || !doctorId || !body.appointmentDate) {
    return c.json({ error: "Patient, doctor and date are required" }, 400);
  }
  if (user.role === "doctor" && doctorId !== user.doctorId) {
    // A doctor may book for themselves; front desk may book any doctor.
    return c.json({ error: "Doctors can only book their own slots" }, 403);
  }
  const patient = await one(c.env.DB, "SELECT 1 AS ok FROM patients WHERE patient_id = ?", patientId);
  const doctor = await one(c.env.DB, "SELECT 1 AS ok FROM doctors WHERE doctor_id = ?", doctorId);
  if (!patient || !doctor) return c.json({ error: "Unknown patient or doctor" }, 404);

  const id = await insert(
    c.env.DB,
    `INSERT INTO appointments (patient_id, doctor_id, appointment_date, status, notes)
     VALUES (?, ?, ?, 'Scheduled', ?)`,
    patientId,
    doctorId,
    body.appointmentDate,
    body.notes ?? null,
  );
  return c.json({ ok: true, appointmentId: id });
});

appointmentRoutes.patch("/:id", requireAuth, async (c) => {
  const user = currentUser(c);
  const id = Number(c.req.param("id"));
  const appt = await one<any>(c.env.DB, "SELECT * FROM appointments WHERE appointment_id = ?", id);
  if (!appt) return c.json({ error: "Appointment not found" }, 404);
  const body = await c.req.json<{ status?: string; appointmentDate?: string; notes?: string }>();

  if (user.role === "patient") {
    if (appt.patient_id !== user.patientId) return c.json({ error: "Not your appointment" }, 403);
    if (body.status !== "Cancelled") return c.json({ error: "You can only cancel your appointment" }, 403);
  } else if (user.role === "doctor") {
    if (appt.doctor_id !== user.doctorId) return c.json({ error: "Not your appointment" }, 403);
  } else if (!["admin", "receptionist", "nurse"].includes(user.role)) {
    return c.json({ error: "Not allowed" }, 403);
  }

  const status = body.status;
  if (status && !["Scheduled", "Completed", "Cancelled"].includes(status)) {
    return c.json({ error: "Invalid status" }, 400);
  }
  await run(
    c.env.DB,
    `UPDATE appointments
        SET status = COALESCE(?, status),
            appointment_date = COALESCE(?, appointment_date),
            notes = COALESCE(?, notes)
      WHERE appointment_id = ?`,
    status ?? null,
    body.appointmentDate ?? null,
    body.notes ?? null,
    id,
  );
  return c.json({ ok: true });
});

import { Hono } from "hono";
import { all, one, insert, run } from "../db";
import { currentUser, requireAuth, requireRole } from "../auth";
import type { AppEnv } from "../env";

/**
 * Patient-facing extras that do not belong in the staff route files:
 *
 *   • the "who opened my records" log (the audit trail already written whenever
 *     a record is read, now readable by the patient it concerns);
 *   • visit requests, which the patient submits and the front desk confirms.
 */
export const portalRoutes = new Hono<AppEnv>();

/* ------------------------------------------------- record access, patient side */

portalRoutes.get("/portal/access-log", requireAuth, async (c) => {
  const user = currentUser(c);
  if (user.role !== "patient" || !user.patientId) {
    return c.json({ error: "Patient portal only" }, 403);
  }
  const limit = Math.min(Number(c.req.query("limit") ?? 30) || 30, 100);
  const rows = await all<any>(
    c.env.DB,
    `SELECT log_id, actor_user, action_type, action_timestamp
       FROM access_audit_log
      WHERE target_patient_id = ?
      ORDER BY log_id DESC
      LIMIT ?`,
    user.patientId,
    limit,
  );
  return c.json({
    entries: rows.map((r) => ({
      id: r.log_id,
      actor: r.actor_user,
      action: r.action_type,
      at: r.action_timestamp,
    })),
  });
});

/* ------------------------------------------------------------ visit requests */

/** "2026-12-05T10:30" or "2026-12-05 10:30" → "2026-12-05 10:30:00". */
function normaliseMoment(value: unknown): string | null {
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  const withSpace = raw.replace("T", " ");
  const date = new Date(withSpace.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return null;
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:00`
  );
}

portalRoutes.get("/appointment-requests", requireAuth, async (c) => {
  const user = currentUser(c);
  const base = "SELECT * FROM v_request_queue";
  if (user.role === "patient") {
    const rows = await all(
      c.env.DB,
      `${base} WHERE patient_id = ? ORDER BY created_at DESC LIMIT 50`,
      user.patientId ?? -1,
    );
    return c.json({ requests: rows });
  }
  if (user.role === "doctor") {
    const rows = await all(
      c.env.DB,
      `${base} WHERE doctor_id = ? ORDER BY (status = 'Pending') DESC, preferred_at ASC LIMIT 100`,
      user.doctorId ?? -1,
    );
    return c.json({ requests: rows });
  }
  if (!["admin", "receptionist", "nurse"].includes(user.role)) {
    return c.json({ error: "Not allowed" }, 403);
  }
  const rows = await all(
    c.env.DB,
    `${base} ORDER BY (status = 'Pending') DESC, preferred_at ASC LIMIT 200`,
  );
  return c.json({ requests: rows });
});

portalRoutes.post("/appointment-requests", requireRole("patient"), async (c) => {
  const user = currentUser(c);
  const body = await c.req
    .json<{ doctorId?: number; preferredAt?: string; reason?: string }>()
    .catch(() => ({} as { doctorId?: number; preferredAt?: string; reason?: string }));

  const doctorId = Number(body.doctorId);
  if (!Number.isInteger(doctorId) || doctorId <= 0) {
    return c.json({ error: "Choose a doctor" }, 400);
  }
  const preferredAt = normaliseMoment(body.preferredAt);
  if (!preferredAt) return c.json({ error: "Choose the date and time you would like" }, 400);
  if (new Date(preferredAt.replace(" ", "T")).getTime() < Date.now()) {
    return c.json({ error: "Pick a time in the future" }, 400);
  }
  const doctor = await one(c.env.DB, "SELECT doctor_id FROM doctors WHERE doctor_id = ?", doctorId);
  if (!doctor) return c.json({ error: "Unknown doctor" }, 404);

  const reason = String(body.reason ?? "").trim().slice(0, 200) || null;
  const id = await insert(
    c.env.DB,
    `INSERT INTO appointment_requests (patient_id, doctor_id, preferred_at, reason)
     VALUES (?, ?, ?, ?)`,
    user.patientId ?? -1,
    doctorId,
    preferredAt,
    reason,
  );
  return c.json({ ok: true, requestId: id });
});

portalRoutes.patch("/appointment-requests/:id", requireRole("admin", "receptionist", "nurse", "doctor"), async (c) => {
  const user = currentUser(c);
  const id = Number(c.req.param("id"));
  const request = await one<any>(
    c.env.DB,
    "SELECT * FROM appointment_requests WHERE request_id = ?",
    id,
  );
  if (!request) return c.json({ error: "Request not found" }, 404);
  if (request.status !== "Pending") {
    return c.json({ error: `This request was already ${request.status.toLowerCase()}` }, 409);
  }
  if (user.role === "doctor" && request.doctor_id !== user.doctorId) {
    return c.json({ error: "This request is for another doctor" }, 403);
  }

  const body = await c.req
    .json<{ status?: string; note?: string }>()
    .catch(() => ({} as { status?: string; note?: string }));
  const status = body.status;
  if (status !== "Approved" && status !== "Declined") {
    return c.json({ error: "Decide approved or declined" }, 400);
  }
  const note = String(body.note ?? "").trim().slice(0, 200) || null;

  let appointmentId: number | null = null;
  if (status === "Approved") {
    if (!request.doctor_id) {
      return c.json({ error: "This request has no doctor; ask the patient to choose one" }, 400);
    }
    appointmentId = await insert(
      c.env.DB,
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, status, notes)
       VALUES (?, ?, ?, 'Scheduled', ?)`,
      request.patient_id,
      request.doctor_id,
      request.preferred_at,
      request.reason ?? null,
    );
  }

  await run(
    c.env.DB,
    `UPDATE appointment_requests
        SET status = ?, appointment_id = ?, decided_by = ?, decided_at = NOW(), decision_note = ?
      WHERE request_id = ?`,
    status,
    appointmentId,
    user.username,
    note,
    id,
  );
  return c.json({ ok: true, appointmentId });
});

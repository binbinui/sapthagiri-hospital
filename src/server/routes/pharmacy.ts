import { Hono } from "hono";
import { all, one, insert, run, type Db } from "../db";
import { currentUser, requireAuth, requireRole } from "../auth";
import type { AppEnv } from "../env";
import { doctorTreatsPatient } from "./patients";
import type { BillListRow, MedicineRow } from "../../shared/schema";

export const billingRoutes = new Hono<AppEnv>();
export const pharmacyRoutes = new Hono<AppEnv>();

/* ------------------------------------------------------------------ billing */

async function canSeeBill(db: Db, user: { role: string; patientId: number | null; doctorId: number | null }, patientId: number): Promise<boolean> {
  if (["admin", "receptionist", "pharmacist", "nurse"].includes(user.role)) return true;
  if (user.role === "patient") return user.patientId === patientId;
  if (user.role === "doctor") return doctorTreatsPatient(db, user.doctorId ?? -1, patientId);
  return false;
}

billingRoutes.get("/", requireAuth, async (c) => {
  const user = currentUser(c);
  const base = `SELECT b.bill_id, b.patient_id, b.record_id, b.total_amount, b.payment_status,
                       b.bill_date, b.bill_type, b.notes,
                       CONCAT(p.first_name, ' ', p.last_name) AS patient_name,
                       (SELECT COUNT(*) FROM bill_items i WHERE i.bill_id = b.bill_id) AS item_count
                  FROM billing b
                  JOIN patients p ON p.patient_id = b.patient_id`;

  if (user.role === "patient") {
    const rows = await all<BillListRow>(
      c.env.DB,
      `${base} WHERE b.patient_id = ? ORDER BY b.bill_date DESC`,
      user.patientId ?? -1,
    );
    return c.json({ bills: rows });
  }
  if (user.role === "doctor") {
    const rows = await all<BillListRow>(
      c.env.DB,
      `${base}
        WHERE EXISTS (SELECT 1 FROM medical_records m WHERE m.patient_id = b.patient_id AND m.doctor_id = ?)
           OR EXISTS (SELECT 1 FROM appointments a WHERE a.patient_id = b.patient_id AND a.doctor_id = ?)
        ORDER BY b.bill_date DESC LIMIT 200`,
      user.doctorId ?? -1,
      user.doctorId ?? -1,
    );
    return c.json({ bills: rows });
  }
  if (!["admin", "receptionist", "pharmacist", "nurse"].includes(user.role)) {
    return c.json({ error: "Not allowed" }, 403);
  }
  const status = c.req.query("status");
  const rows = await all<BillListRow>(
    c.env.DB,
    `${base} ${status ? "WHERE b.payment_status = ?" : ""} ORDER BY b.bill_date DESC LIMIT 300`,
    ...(status ? [status] : []),
  );
  return c.json({ bills: rows });
});

billingRoutes.get("/:id", requireAuth, async (c) => {
  const user = currentUser(c);
  const id = Number(c.req.param("id"));
  const bill = await one<any>(
    c.env.DB,
    `SELECT b.*, CONCAT(p.first_name, ' ', p.last_name) AS patient_name, p.phone
       FROM billing b JOIN patients p ON p.patient_id = b.patient_id
      WHERE b.bill_id = ?`,
    id,
  );
  if (!bill) return c.json({ error: "Bill not found" }, 404);
  if (!(await canSeeBill(c.env.DB, user, bill.patient_id))) {
    return c.json({ error: "Not allowed" }, 403);
  }
  const items = await all(
    c.env.DB,
    "SELECT * FROM bill_items WHERE bill_id = ? ORDER BY bill_item_id",
    id,
  );
  return c.json({ bill, items });
});

billingRoutes.post("/:id/pay", requireRole("admin", "receptionist"), async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json<{ status?: string }>().catch(() => ({ status: "Paid" }));
  const status = body.status === "Pending" ? "Pending" : "Paid";
  await run(c.env.DB, "UPDATE billing SET payment_status = ? WHERE bill_id = ?", status, id);
  return c.json({ ok: true });
});

/* ---------------------------------------------------------------- medicines */

pharmacyRoutes.get("/medicines", requireRole("admin", "pharmacist", "doctor", "nurse"), async (c) => {
  const q = (c.req.query("q") ?? "").trim();
  const rows = await all<MedicineRow>(
    c.env.DB,
    `SELECT * FROM medicines WHERE name LIKE ? OR category LIKE ? ORDER BY name`,
    `%${q}%`,
    `%${q}%`,
  );
  return c.json({ medicines: rows });
});

pharmacyRoutes.post("/medicines", requireRole("admin", "pharmacist"), async (c) => {
  const body = await c.req.json<any>();
  if (!body.name?.trim()) return c.json({ error: "Medicine name is required" }, 400);
  const price = Number(body.unitPrice);
  if (!(price >= 0)) return c.json({ error: "Unit price must be zero or more" }, 400);
  const id = await insert(
    c.env.DB,
    `INSERT INTO medicines (name, category, unit, unit_price, stock_qty, reorder_level)
     VALUES (?, ?, ?, ?, ?, ?)`,
    body.name.trim(),
    body.category?.trim() || "General",
    body.unit?.trim() || "tablet",
    price,
    Math.max(0, Number(body.stockQty) || 0),
    Math.max(0, Number(body.reorderLevel) || 10),
  );
  return c.json({ ok: true, medicineId: id });
});

pharmacyRoutes.patch("/medicines/:id", requireRole("admin", "pharmacist"), async (c) => {
  const id = Number(c.req.param("id"));
  const body = await c.req.json<any>();
  const sets: string[] = [];
  const params: unknown[] = [];
  if (body.name !== undefined) { sets.push("name = ?"); params.push(String(body.name).trim()); }
  if (body.category !== undefined) { sets.push("category = ?"); params.push(String(body.category)); }
  if (body.unit !== undefined) { sets.push("unit = ?"); params.push(String(body.unit)); }
  if (body.unitPrice !== undefined) { sets.push("unit_price = ?"); params.push(Number(body.unitPrice)); }
  if (body.stockQty !== undefined) { sets.push("stock_qty = ?"); params.push(Math.max(0, Number(body.stockQty))); }
  if (body.reorderLevel !== undefined) { sets.push("reorder_level = ?"); params.push(Math.max(0, Number(body.reorderLevel))); }
  if (body.isActive !== undefined) { sets.push("is_active = ?"); params.push(body.isActive ? 1 : 0); }
  if (!sets.length) return c.json({ error: "Nothing to update" }, 400);
  params.push(id);
  await run(c.env.DB, `UPDATE medicines SET ${sets.join(", ")} WHERE medicine_id = ?`, ...params);
  return c.json({ ok: true });
});

/**
 * Dispensing writes only inventory movements. The database triggers
 * (trg_dispense_stock / trg_dispense_bill) decrement stock, open or extend the
 * patient's pharmacy bill and recompute its total — the bill is never posted
 * by hand.
 */
pharmacyRoutes.post("/dispense", requireRole("pharmacist", "doctor", "admin"), async (c) => {
  const user = currentUser(c);
  const body = await c.req.json<any>();
  const patientId = Number(body.patientId);
  const recordId = body.recordId ? Number(body.recordId) : null;
  const items: { medicineId: number; quantity: number }[] = Array.isArray(body.items) ? body.items : [];

  if (!patientId) return c.json({ error: "Choose a patient" }, 400);
  if (!items.length) return c.json({ error: "Add at least one medicine" }, 400);

  const patient = await one(c.env.DB, "SELECT patient_id FROM patients WHERE patient_id = ?", patientId);
  if (!patient) return c.json({ error: "Patient not found" }, 404);
  if (recordId) {
    const record = await one<any>(c.env.DB, "SELECT patient_id FROM medical_records WHERE record_id = ?", recordId);
    if (!record || record.patient_id !== patientId) {
      return c.json({ error: "That visit does not belong to this patient" }, 400);
    }
  }

  const prepared: { sql: string; params: unknown[] }[] = [];
  for (const item of items) {
    const qty = Math.floor(Number(item.quantity));
    if (!Number.isFinite(qty) || qty <= 0) return c.json({ error: "Quantities must be positive" }, 400);
    const med = await one<any>(
      c.env.DB,
      "SELECT medicine_id, unit_price, stock_qty, is_active FROM medicines WHERE medicine_id = ?",
      Number(item.medicineId),
    );
    if (!med) return c.json({ error: "Unknown medicine" }, 404);
    if (!med.is_active) return c.json({ error: "Medicine is archived" }, 409);
    if (med.stock_qty < qty) {
      return c.json({ error: `Only ${med.stock_qty} in stock`, medicineId: med.medicine_id }, 409);
    }
    prepared.push({
      sql: `INSERT INTO medicine_dispense (patient_id, record_id, medicine_id, quantity, unit_price, dispensed_by)
            VALUES (?, ?, ?, ?, ?, ?)`,
      params: [patientId, recordId, med.medicine_id, qty, med.unit_price, user.username],
    });
  }

  // One transaction, so a stock failure on any line leaves no partial dispense
  // and no half-written bill behind.
  const connection = await c.env.DB.getConnection();
  try {
    await connection.beginTransaction();
    for (const statement of prepared) await connection.query(statement.sql, statement.params);
    await connection.commit();
  } catch (err) {
    await connection.rollback();
    const message = err instanceof Error ? err.message : String(err);
    if (message.includes("insufficient medicine stock")) {
      return c.json({ error: "Not enough stock for one of the medicines" }, 409);
    }
    throw err;
  } finally {
    connection.release();
  }

  const bill = await one<any>(
    c.env.DB,
    `SELECT b.*, CONCAT(p.first_name, ' ', p.last_name) AS patient_name
       FROM billing b JOIN patients p ON p.patient_id = b.patient_id
      WHERE b.patient_id = ? AND b.bill_type = 'Pharmacy' AND IFNULL(b.record_id, -1) = IFNULL(?, -1)
      ORDER BY b.bill_id DESC LIMIT 1`,
    patientId,
    recordId,
  );
  const billItems = bill
    ? await all(c.env.DB, "SELECT * FROM bill_items WHERE bill_id = ? ORDER BY bill_item_id", bill.bill_id)
    : [];
  return c.json({ ok: true, bill, items: billItems });
});

pharmacyRoutes.get("/dispenses", requireRole("admin", "pharmacist", "doctor", "nurse"), async (c) => {
  const patientId = Number(c.req.query("patient_id") ?? 0);
  const rows = await all(
    c.env.DB,
    `SELECT d.*, m.name AS medicine_name, m.unit,
            CONCAT(p.first_name, ' ', p.last_name) AS patient_name
       FROM medicine_dispense d
       JOIN medicines m ON m.medicine_id = d.medicine_id
       JOIN patients p ON p.patient_id = d.patient_id
      ${patientId ? "WHERE d.patient_id = ?" : ""}
      ORDER BY d.dispense_id DESC LIMIT 200`,
    ...(patientId ? [patientId] : []),
  );
  return c.json({ dispenses: rows });
});

/**
 * Row shapes for every table and view in schema/mysql.sql.
 *
 * These mirror the SQL one-to-one, including the CHECK-constraint unions, so a
 * query result can be typed as what the database actually returns instead of
 * `any`. Framework-free, imported by both the server and the client.
 */

/* --------------------------------------------------------------- tables */

export type Gender = "Male" | "Female" | "Other";
export type RoomType = "General Ward" | "Private" | "ICU";
export type AppointmentStatus = "Scheduled" | "Completed" | "Cancelled";
export type PaymentStatus = "Pending" | "Paid";
export type BillType = "Consultation" | "Pharmacy" | "Other";
export type UserRole = "admin" | "doctor" | "nurse" | "receptionist" | "pharmacist" | "patient";
export type RecipientType = "patient" | "doctor";

/** departments */
export interface DepartmentRow {
  dept_id: number;
  dept_name: string;
  floor_number: number;
}

/** doctors */
export interface DoctorRow {
  doctor_id: number;
  full_name: string;
  specialization: string;
  phone: string;
  consultation_fee: number;
  dept_id: number | null;
  username: string | null;
}

/** patients */
export interface PatientRow {
  patient_id: number;
  dob: string;
  gender: Gender;
  blood_group: string | null;
  phone: string;
  address: string | null;
  registration_date: string | null;
  username: string | null;
  first_name: string;
  last_name: string;
}

/** rooms */
export interface RoomRow {
  room_id: number;
  room_number: string;
  room_type: RoomType;
  daily_charge: number;
  is_available: 0 | 1;
}

/** medical_records — diagnosis/prescription hold E2E ciphertext, not plaintext. */
export interface MedicalRecordRow {
  record_id: number;
  patient_id: number;
  doctor_id: number;
  visit_date: string;
  diagnosis: string | null;
  prescription: string | null;
  room_id: number | null;
  discharge_date: string | null;
  created_at: string;
}

/** appointments */
export interface AppointmentRow {
  appointment_id: number;
  patient_id: number;
  doctor_id: number;
  appointment_date: string;
  status: AppointmentStatus;
  notes: string | null;
}

/** billing */
export interface BillRow {
  bill_id: number;
  patient_id: number;
  record_id: number | null;
  total_amount: number;
  payment_status: PaymentStatus;
  bill_date: string;
  bill_type: BillType;
  notes: string | null;
}

/** access_audit_log */
export interface AccessAuditLogRow {
  log_id: number;
  actor_user: string;
  action_type: string;
  target_patient_id: number;
  action_timestamp: string;
}

/** users — password hash/salt and the wrapped key are server-side only. */
export interface UserDbRow {
  user_id: number;
  role: UserRole;
  username: string;
  password_hash: string;
  password_salt: string;
  full_name: string;
  patient_id: number | null;
  doctor_id: number | null;
  public_key: string | null;
  wrapped_private_key: string | null;
  kdf_salt: string | null;
  created_at: string;
}

/** record_key_envelopes — one wrapped AES key per permitted recipient. */
export interface RecordKeyEnvelopeRow {
  record_id: number;
  recipient_type: RecipientType;
  recipient_id: number;
  ephemeral_public_key: string;
  iv: string;
  wrapped_key: string;
  key_salt: string;
  created_at: string;
}

/** medicines */
export interface MedicineRow {
  medicine_id: number;
  name: string;
  category: string;
  unit: string;
  unit_price: number;
  stock_qty: number;
  reorder_level: number;
  is_active: 0 | 1;
}

/** medicine_dispense */
export interface MedicineDispenseRow {
  dispense_id: number;
  patient_id: number;
  record_id: number | null;
  medicine_id: number;
  quantity: number;
  unit_price: number;
  dispensed_by: string;
  dispensed_at: string;
}

/** bill_items */
export interface BillItemRow {
  bill_item_id: number;
  bill_id: number;
  description: string;
  item_type: string;
  ref_id: number | null;
  quantity: number;
  unit_price: number;
  amount: number;
}

/* ---------------------------------------------------------------- views */

/** v_doctor_schedule — appointments with both parties resolved. */
export interface DoctorScheduleRow {
  appointment_id: number;
  appointment_date: string;
  appointment_day: string;
  status: AppointmentStatus;
  notes: string | null;
  doctor_id: number;
  doctor_name: string;
  specialization: string;
  patient_id: number;
  patient_name: string;
  phone: string;
}

/** v_patient_history — visits with the treating doctor; sealed text never selected. */
export interface PatientHistoryRow {
  record_id: number;
  patient_id: number;
  patient_name: string;
  doctor_id: number;
  doctor_name: string;
  specialization: string;
  visit_date: string;
  discharge_date: string | null;
  has_diagnosis: 0 | 1;
  has_prescription: 0 | 1;
  room_id: number | null;
  room_number: string | null;
}

/** v_patient_balance — money owed and settled, one row per patient. */
export interface PatientBalanceRow {
  patient_id: number;
  patient_name: string;
  outstanding: number;
  settled: number;
  pending_bills: number;
}

/** v_low_stock — medicines at or below their reorder level. */
export interface LowStockRow {
  medicine_id: number;
  name: string;
  category: string;
  unit: string;
  stock_qty: number;
  reorder_level: number;
  unit_price: number;
}

/* ------------------------------------------------- joined result shapes */

/** Bill list row: billing joined with the patient's name. */
export interface BillListRow extends BillRow {
  patient_name: string;
  item_count: number;
}

/** Appointment list row: appointment joined with patient and doctor. */
export interface AppointmentListRow extends AppointmentRow {
  patient_name: string;
  doctor_name: string;
  specialization: string;
}

import { useCallback, useEffect, useState } from "react";
import { api, formatDate } from "../../api";
import { useSession } from "../../session";
import { useToast } from "../../components/Toast";
import { newRecordKey, sealField, unwrapRecordKey, wrapRecordKey } from "../../crypto";
import type { RecordItem } from "../../components/RecordDetail";
import { RecordDetail } from "../../components/RecordDetail";
import {
  Badge,
  Button,
  Card,
  Empty,
  Field,
  Modal,
  Notice,
  PageHeader,
  Select,
  Spinner,
  TextArea,
  TextInput,
} from "../../ui";

export function Records() {
  const { user, privateKey, publicKey } = useSession();
  const toast = useToast();
  const canWrite = user?.role === "doctor";
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<RecordItem | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ patientId: "", visitDate: new Date().toISOString().slice(0, 10), roomId: "", diagnosis: "", prescription: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [patientHasKeys, setPatientHasKeys] = useState<boolean | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ records: RecordItem[] }>("/records");
      setRecords(res.records);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    api.get<{ patients: any[] }>("/patients").then((r) => setPatients(r.patients)).catch(() => undefined);
    api.get<{ rooms: any[] }>("/rooms").then((r) => setRooms(r.rooms)).catch(() => undefined);
  }, [load]);

  async function checkPatientKeys(patientId: string) {
    setPatientHasKeys(null);
    if (!patientId) return;
    try {
      await api.get(`/patients/${patientId}/public-key`);
      setPatientHasKeys(true);
    } catch {
      setPatientHasKeys(false);
    }
  }

  async function createRecord(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    if (!privateKey || !publicKey) {
      setFormError("Unlock your secure key before saving a record.");
      return;
    }
    setBusy(true);
    try {
      const recordKey = newRecordKey();
      const diagnosis = form.diagnosis.trim() ? await sealField(recordKey, form.diagnosis.trim()) : null;
      const prescription = form.prescription.trim() ? await sealField(recordKey, form.prescription.trim()) : null;

      const envelopes: any[] = [
        {
          recipientType: "doctor",
          recipientId: user!.doctorId,
          ...(await wrapRecordKey(recordKey, publicKey)),
        },
      ];
      try {
        const res = await api.get<{ publicKey: string }>(`/patients/${form.patientId}/public-key`);
        envelopes.push({
          recipientType: "patient",
          recipientId: Number(form.patientId),
          ...(await wrapRecordKey(recordKey, JSON.parse(res.publicKey))),
        });
      } catch {
        /* patient has not activated their key yet; share later */
      }

      await api.post("/records", {
        patientId: Number(form.patientId),
        visitDate: form.visitDate,
        roomId: form.roomId ? Number(form.roomId) : null,
        diagnosis,
        prescription,
        envelopes,
      });
      setShowNew(false);
      setForm({ patientId: "", visitDate: new Date().toISOString().slice(0, 10), roomId: "", diagnosis: "", prescription: "" });
      const sharedWithPatient = envelopes.some((e) => e.recipientType === "patient");
      setNotice(
        sharedWithPatient
          ? "Record saved and sealed with a key shared to the patient and to you."
          : "Record saved and sealed to your key. The patient has not activated their key yet — open the record to share it once they do.",
      );
      toast.push({
        title: "Record sealed",
        message: sharedWithPatient
          ? "Encrypted to you and the patient — nobody else can open it."
          : "Encrypted to your key. Share it with the patient once they activate their portal.",
      });
      load();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function shareWithPatient(record: RecordItem) {
    if (!privateKey) return;
    setBusy(true);
    try {
      const res = await api.get<{ publicKey: string }>(`/patients/${record.patientId}/public-key`);
      const recordKey = await unwrapRecordKey(record.envelope!, privateKey);
      const envelope = await wrapRecordKey(recordKey, JSON.parse(res.publicKey));
      await api.post(`/records/${record.recordId}/share`, {
        envelopes: [{ recipientType: "patient", recipientId: record.patientId, ...envelope }],
      });
      setNotice("Patient key added. They can now open this record in the portal.");
      toast.push({ title: "Key shared", message: "The patient can now decrypt this record." });
      load();
    } catch (err) {
      setNotice((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function discharge(record: RecordItem) {
    const today = new Date().toISOString().slice(0, 10);
    try {
      const res = await api.patch<{ bill: any }>(`/records/${record.recordId}`, { dischargeDate: today });
      const message = res.bill
        ? `Discharged. A bill of ₹${Number(res.bill.total_amount).toFixed(2)} was generated automatically.`
        : "Discharged. The room was released.";
      setNotice(message);
      toast.push({ title: "Patient discharged", message });
      setOpen(null);
      load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  }

  const canOpen = user?.role === "doctor";

  return (
    <>
      <PageHeader
        title="Medical records"
        subtitle="Diagnosis and prescriptions are sealed end-to-end; only the patient and the treating doctor can read them."
        actions={
          canWrite ? (
            <Button variant="primary" onClick={() => setShowNew(true)}>
              New record
            </Button>
          ) : undefined
        }
      />
      {notice && <Notice kind="info">{notice}</Notice>}
      <Card>
        {error && <Notice kind="error">{error}</Notice>}
        {loading ? (
          <Spinner />
        ) : records.length === 0 ? (
          <Empty title="No records" hint={canWrite ? "Create the first consultation record." : "Records appear here once a doctor creates one."} />
        ) : (
          <table className="table clickable">
            <thead>
              <tr>
                <th>Visit</th>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Room</th>
                <th>Status</th>
                <th>Contents</th>
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.recordId} onClick={() => canOpen && setOpen(r)}>
                  <td>{formatDate(r.visitDate)}</td>
                  <td>
                    <strong>{r.patientName}</strong>
                  </td>
                  <td className="muted">{r.doctorName}</td>
                  <td>{r.roomNumber || "—"}</td>
                  <td>
                    {r.dischargeDate ? (
                      <Badge tone="paid">Discharged</Badge>
                    ) : (
                      <Badge tone="scheduled">In care</Badge>
                    )}
                  </td>
                  <td className="muted small">
                    {r.diagnosis ? "🔒 encrypted" : "metadata only"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {!canWrite && records.length > 0 && (
          <p className="muted small pad-top">
            You are seeing visit metadata. Sealed diagnosis and prescription content is restricted to the patient
            and the treating doctor.
          </p>
        )}
      </Card>

      {open && (
        <Modal
          title={`Visit · ${formatDate(open.visitDate)}`}
          onClose={() => setOpen(null)}
          width={680}
        >
          <RecordDetail
            record={open}
            privateKey={privateKey}
            onShare={user?.doctorId === open.doctorId ? () => shareWithPatient(open) : undefined}
            sharing={busy}
          />
          {user?.doctorId === open.doctorId && !open.dischargeDate && open.recordId && (
            <div className="form-actions end">
              <Button variant="primary" onClick={() => discharge(open)}>
                Discharge patient & generate bill
              </Button>
            </div>
          )}
        </Modal>
      )}

      {showNew && (
        <Modal title="New consultation record" onClose={() => setShowNew(false)} width={680}>
          <form onSubmit={createRecord} className="form-grid">
            {formError && <Notice kind="error">{formError}</Notice>}
            <Field label="Patient">
              <Select
                required
                value={form.patientId}
                onChange={(e) => {
                  setForm({ ...form, patientId: e.target.value });
                  checkPatientKeys(e.target.value);
                }}
              >
                <option value="">Choose your patient…</option>
                {patients.map((p) => (
                  <option key={p.patient_id} value={p.patient_id}>
                    {p.first_name} {p.last_name} · {p.phone}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Visit date">
              <TextInput
                type="date"
                required
                value={form.visitDate}
                onChange={(e) => setForm({ ...form, visitDate: e.target.value })}
              />
            </Field>
            <Field label="Admit to room (optional)">
              <Select value={form.roomId} onChange={(e) => setForm({ ...form, roomId: e.target.value })}>
                <option value="">Out-patient</option>
                {rooms
                  .filter((r) => r.is_available)
                  .map((r) => (
                    <option key={r.room_id} value={r.room_id}>
                      {r.room_number} · {r.room_type} · ₹{r.daily_charge}/day
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Diagnosis" hint="Sealed in your browser with a key only you and the patient hold.">
              <TextArea
                rows={3}
                value={form.diagnosis}
                onChange={(e) => setForm({ ...form, diagnosis: e.target.value })}
                placeholder="Findings, assessment, plan…"
              />
            </Field>
            <Field label="Prescription" hint="Pharmacists can dispense against this visit without reading it.">
              <TextArea
                rows={3}
                value={form.prescription}
                onChange={(e) => setForm({ ...form, prescription: e.target.value })}
                placeholder="Medicine, dose, duration…"
              />
            </Field>
            {form.patientId && patientHasKeys === false && (
              <Notice kind="info">
                This patient has not activated their portal key yet. The record will be sealed to you only; you can
                share it with them later in one click.
              </Notice>
            )}
            <div className="form-actions">
              <Button type="button" variant="ghost" onClick={() => setShowNew(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={busy}>
                {busy ? "Sealing…" : "Save encrypted record"}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

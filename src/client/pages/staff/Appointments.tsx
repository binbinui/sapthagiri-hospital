import { useCallback, useEffect, useState } from "react";
import { api, formatDateTime } from "../../api";
import { useSession } from "../../session";
import { useToast } from "../../components/Toast";
import { Badge, Button, Card, Empty, Field, Modal, Notice, PageHeader, Select, Skeleton, TextInput } from "../../ui";

export function Appointments() {
  const { user } = useSession();
  const toast = useToast();
  const [rows, setRows] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ patientId: "", doctorId: "", appointmentDate: "", notes: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [requests, setRequests] = useState<any[]>([]);

  const load = useCallback(async () => {
    try {
      const [res, rq] = await Promise.all([
        api.get<{ appointments: any[] }>("/appointments"),
        api.get<{ requests: any[] }>("/appointment-requests"),
      ]);
      setRows(res.appointments);
      setRequests(rq.requests);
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
    api.get<{ doctors: any[] }>("/doctors").then((r) => setDoctors(r.doctors)).catch(() => undefined);
  }, [load]);

  async function book(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    try {
      await api.post("/appointments", {
        patientId: Number(form.patientId),
        doctorId: Number(form.doctorId),
        appointmentDate: form.appointmentDate.replace("T", " "),
        notes: form.notes,
      });
      setShowNew(false);
      setForm({ patientId: "", doctorId: "", appointmentDate: "", notes: "" });
      toast.push({ title: "Appointment booked", message: "It now appears on the doctor's schedule." });
      load();
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  /** Confirming a visit request also books the appointment behind it. */
  async function decide(id: number, status: "Approved" | "Declined") {
    try {
      const res = await api.patch<{ appointmentId?: number }>(`/appointment-requests/${id}`, { status });
      setNotice(
        status === "Approved"
          ? `Visit confirmed${res.appointmentId ? ` as appointment #${res.appointmentId}` : ""}.`
          : "Visit request declined.",
      );
      toast.push({
        title: status === "Approved" ? "Visit confirmed" : "Request declined",
        message:
          status === "Approved"
            ? "The patient sees it in their portal immediately."
            : "They can send another request for a different time.",
      });
      load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  }

  async function setStatus(id: number, status: string) {
    try {
      await api.patch(`/appointments/${id}`, { status });
      setNotice(`Appointment marked ${status.toLowerCase()}.`);
      toast.push({ title: `Marked ${status.toLowerCase()}`, message: "The schedule has been updated." });
      load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  }

  return (
    <>
      <PageHeader
        title="Appointments"
        subtitle="Booking and consultation status."
        actions={
          <Button variant="primary" onClick={() => setShowNew(true)}>
            New appointment
          </Button>
        }
      />
      {notice && <Notice kind="ok">{notice}</Notice>}

      {requests.some((r) => r.status === "Pending") && (
        <Card>
          <h2 className="card-title">Visit requests</h2>
          <p className="muted small">
            Patients ask for a slot; confirming books the appointment below. Nothing is booked until you decide.
          </p>
          <table className="table">
            <thead>
              <tr>
                <th>Asked for</th>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Reason</th>
                <th className="right">Decision</th>
              </tr>
            </thead>
            <tbody>
              {requests
                .filter((r) => r.status === "Pending")
                .map((r) => (
                  <tr key={r.request_id}>
                    <td>{formatDateTime(r.preferred_at)}</td>
                    <td>
                      <strong>{r.patient_name}</strong>
                      <span className="small muted"> · {r.phone}</span>
                    </td>
                    <td className="muted">
                      {r.doctor_name ?? "Any doctor"}
                      {r.specialization ? <span className="small"> · {r.specialization}</span> : null}
                    </td>
                    <td className="muted small">{r.reason || "—"}</td>
                    <td className="right">
                      <div className="row tight">
                        <Button className="sm" onClick={() => decide(r.request_id, "Approved")}>
                          Confirm
                        </Button>
                        <Button className="sm danger" onClick={() => decide(r.request_id, "Declined")}>
                          Decline
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </Card>
      )}

      <Card>
        {error && <Notice kind="error">{error}</Notice>}
        {loading ? (
          <Skeleton rows={4} />
        ) : rows.length === 0 ? (
          <Empty title="No appointments" hint="Book the first appointment." />
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>When</th>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Status</th>
                <th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <tr key={a.appointment_id}>
                  <td>{formatDateTime(a.appointment_date)}</td>
                  <td>
                    <strong>{a.patient_name}</strong>
                  </td>
                  <td className="muted">
                    {a.doctor_name}
                    <span className="small"> · {a.specialization}</span>
                  </td>
                  <td>
                    <Badge tone={a.status.toLowerCase()}>{a.status}</Badge>
                  </td>
                  <td className="right">
                    {a.status === "Scheduled" && (
                      <div className="row tight">
                        <Button className="sm" onClick={() => setStatus(a.appointment_id, "Completed")}>
                          Complete
                        </Button>
                        <Button className="sm danger" onClick={() => setStatus(a.appointment_id, "Cancelled")}>
                          Cancel
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {showNew && (
        <Modal title="Book an appointment" onClose={() => setShowNew(false)}>
          <form onSubmit={book} className="form-grid">
            {formError && <Notice kind="error">{formError}</Notice>}
            <Field label="Patient">
              <Select
                required
                value={form.patientId}
                onChange={(e) => setForm({ ...form, patientId: e.target.value })}
              >
                <option value="">Choose a patient…</option>
                {patients.map((p) => (
                  <option key={p.patient_id} value={p.patient_id}>
                    {p.first_name} {p.last_name} · {p.phone}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Doctor">
              <Select
                required
                value={form.doctorId}
                onChange={(e) => setForm({ ...form, doctorId: e.target.value })}
              >
                <option value="">Choose a doctor…</option>
                {doctors
                  .filter((d) => user?.role !== "doctor" || d.doctor_id === user.doctorId)
                  .map((d) => (
                    <option key={d.doctor_id} value={d.doctor_id}>
                      {d.full_name} · {d.specialization}
                    </option>
                  ))}
              </Select>
            </Field>
            <Field label="Date & time">
              <TextInput
                type="datetime-local"
                required
                value={form.appointmentDate}
                onChange={(e) => setForm({ ...form, appointmentDate: e.target.value })}
              />
            </Field>
            <Field label="Notes">
              <TextInput value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </Field>
            <div className="form-actions">
              <Button type="button" variant="ghost" onClick={() => setShowNew(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Book
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

import { useCallback, useEffect, useState } from "react";
import { api, formatDate } from "../../api";
import { useToast } from "../../components/Toast";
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
  TextInput,
} from "../../ui";

type Tab = "departments" | "doctors" | "rooms" | "staff" | "sessions" | "audit";

export function Admin() {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>("departments");
  const [departments, setDepartments] = useState<any[]>([]);
  const [doctors, setDoctors] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [sessions, setSessions] = useState<any[]>([]);
  const [idleMinutes, setIdleMinutes] = useState(15);
  const [audit, setAudit] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [modal, setModal] = useState<string | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [d, doc, r, u, s, a] = await Promise.all([
        api.get<{ departments: any[] }>("/departments"),
        api.get<{ doctors: any[] }>("/doctors"),
        api.get<{ rooms: any[] }>("/rooms"),
        api.get<{ users: any[] }>("/users"),
        api.get<{ sessions: any[]; idleMinutes: number }>("/sessions"),
        api.get<{ entries: any[] }>("/audit?limit=150"),
      ]);
      setDepartments(d.departments);
      setDoctors(doc.doctors);
      setRooms(r.rooms);
      setUsers(u.users);
      setSessions(s.sessions);
      setIdleMinutes(s.idleMinutes ?? 15);
      setAudit(a.entries);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function releaseLogin(userId: number, name: string) {
    if (!window.confirm(`Release ${name}'s signed-in session? They can sign in again straight away.`)) return;
    try {
      await api.post(`/sessions/${userId}/release`);
      toast.push({ title: "Session released", message: `${name} can sign in again now.` });
      load();
    } catch (err) {
      toast.push({ title: "Could not release", message: (err as Error).message });
    }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    try {
      if (modal === "department") {
        await api.post("/departments", {
          deptName: form.deptName,
          floorNumber: Number(form.floorNumber || 0),
        });
      } else if (modal === "doctor") {
        await api.post("/doctors", {
          fullName: form.fullName,
          specialization: form.specialization,
          phone: form.phone,
          consultationFee: Number(form.consultationFee || 0),
          deptId: form.deptId ? Number(form.deptId) : null,
          username: form.username || undefined,
          password: form.password || undefined,
        });
      } else if (modal === "room") {
        await api.post("/rooms", {
          roomNumber: form.roomNumber,
          roomType: form.roomType,
          dailyCharge: Number(form.dailyCharge || 0),
        });
      } else if (modal === "staff") {
        await api.post("/users", {
          role: form.role,
          username: form.username,
          password: form.password,
          fullName: form.fullName,
          phone: form.phone || undefined,
          email: form.email || undefined,
        });
      }
      toast.push({ title: "Saved", message: "The hospital directory has been updated." });
      setModal(null);
      setForm({});
      load();
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  return (
    <>
      <PageHeader title="Administration" subtitle="Departments, clinicians, rooms, staff accounts and the access audit trail." />

      <div className="tabs">
        {(["departments", "doctors", "rooms", "staff", "sessions", "audit"] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
            {t === "staff"
              ? "Staff accounts"
              : t === "sessions"
                ? `Signed in${sessions.length ? ` (${sessions.length})` : ""}`
                : t === "audit"
                  ? "Audit log"
                  : t[0].toUpperCase() + t.slice(1)}
          </button>
        ))}
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {loading ? (
        <Spinner />
      ) : (
        <>
          {tab === "departments" && (
            <Card>
              <div className="card-head">
                <h3>Departments</h3>
                <Button variant="primary" onClick={() => { setModal("department"); setForm({}); }}>Add department</Button>
              </div>
              {departments.length === 0 ? (
                <Empty title="No departments" />
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Department</th>
                      <th>Floor</th>
                      <th>Doctors</th>
                    </tr>
                  </thead>
                  <tbody>
                    {departments.map((d) => (
                      <tr key={d.dept_id}>
                        <td><strong>{d.dept_name}</strong></td>
                        <td>{d.floor_number}</td>
                        <td className="muted">
                          {doctors.filter((x) => x.dept_id === d.dept_id).length}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          )}

          {tab === "doctors" && (
            <Card>
              <div className="card-head">
                <h3>Clinicians</h3>
                <Button variant="primary" onClick={() => { setModal("doctor"); setForm({}); }}>Add doctor</Button>
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Speciality</th>
                    <th>Department</th>
                    <th>Phone</th>
                    <th className="right">Fee</th>
                    <th>Login</th>
                  </tr>
                </thead>
                <tbody>
                  {doctors.map((d) => (
                    <tr key={d.doctor_id}>
                      <td><strong>{d.full_name}</strong></td>
                      <td className="muted">{d.specialization}</td>
                      <td>{d.dept_name || "—"}</td>
                      <td>{d.phone}</td>
                      <td className="right">₹{Number(d.consultation_fee).toFixed(2)}</td>
                      <td>{d.username ? <Badge tone="paid">{d.username}</Badge> : <Badge tone="pending">none</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          {tab === "rooms" && (
            <Card>
              <div className="card-head">
                <h3>Rooms & beds</h3>
                <Button variant="primary" onClick={() => { setModal("room"); setForm({ roomType: "General Ward" }); }}>Add room</Button>
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th>Room</th>
                    <th>Type</th>
                    <th className="right">Daily charge</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rooms.map((r) => (
                    <tr key={r.room_id}>
                      <td><strong>{r.room_number}</strong></td>
                      <td>{r.room_type}</td>
                      <td className="right">₹{Number(r.daily_charge).toFixed(2)}</td>
                      <td>
                        {r.is_available ? <Badge tone="paid">available</Badge> : <Badge tone="cancelled">occupied</Badge>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          )}

          {tab === "staff" && (
            <Card>
              <div className="card-head">
                <h3>Staff accounts</h3>
                <Button variant="primary" onClick={() => { setModal("staff"); setForm({ role: "nurse" }); }}>Add staff login</Button>
              </div>
              <table className="table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Username</th>
                    <th>Mobile / email</th>
                    <th>Role</th>
                    <th>Secure key</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map((u) => (
                    <tr key={u.user_id}>
                      <td><strong>{u.full_name}</strong></td>
                      <td className="muted">{u.username}</td>
                      <td className="muted small">{u.phone || u.email || "—"}</td>
                      <td><Badge tone="neutral">{u.role}</Badge></td>
                      <td>{u.has_keys ? <Badge tone="paid">activated</Badge> : <Badge tone="pending">not yet</Badge>}</td>
                      <td className="muted small">{formatDate(u.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="muted small pad-top">
                Passwords are stored as PBKDF2 hashes. Encryption keys are generated on each user's device at first
                sign-in; administrators can never read them. Each person can hold one login only, and only one of
                their devices can be signed in at a time. A session that sits idle for {idleMinutes} minutes is
                released by itself, and an administrator can release one from the "Signed in" tab.
              </p>
            </Card>
          )}

          {tab === "sessions" && (
            <Card>
              <div className="card-head">
                <h3>Signed in right now</h3>
                <Button variant="ghost" onClick={load}>Refresh</Button>
              </div>
              {sessions.length === 0 ? (
                <Empty title="Nobody is signed in" hint="Sessions appear here as they sign in." />
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Person</th>
                      <th>Role</th>
                      <th>Signed in</th>
                      <th>Last active</th>
                      <th className="right">Release</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sessions.map((s) => (
                      <tr key={s.user_id}>
                        <td>
                          <strong>{s.full_name}</strong>
                          <div className="muted small">{s.username}</div>
                        </td>
                        <td><Badge tone="neutral">{s.role}</Badge></td>
                        <td className="muted small">{s.signed_in_at}</td>
                        <td className="muted small">{s.last_seen_at}</td>
                        <td className="right">
                          <Button variant="ghost" onClick={() => releaseLogin(s.user_id, s.full_name)}>
                            Release
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="muted small pad-top">
                Use this when someone's browser closed and they cannot sign in on a new device. Releasing does not
                change their password or keys: it only ends the session that was holding their one login. Sessions
                expire on their own after {idleMinutes} minutes without activity.
              </p>
            </Card>
          )}

          {tab === "audit" && (
            <Card>
              <div className="card-head">
                <h3>Access audit trail</h3>
                <span className="muted small">who opened which patient's record</span>
              </div>
              {audit.length === 0 ? (
                <Empty title="No access events yet" />
              ) : (
                <table className="table compact">
                  <thead>
                    <tr>
                      <th>When</th>
                      <th>Actor</th>
                      <th>Action</th>
                      <th>Patient</th>
                    </tr>
                  </thead>
                  <tbody>
                    {audit.map((a) => (
                      <tr key={a.log_id}>
                        <td className="muted small">{a.action_timestamp}</td>
                        <td>{a.actor_user}</td>
                        <td>{a.action_type}</td>
                        <td>{a.patient_name || `#${a.target_patient_id}`}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          )}
        </>
      )}

      {modal && (
        <Modal
          title={
            modal === "department"
              ? "Add department"
              : modal === "doctor"
                ? "Add doctor"
                : modal === "room"
                  ? "Add room"
                  : "Add staff login"
          }
          onClose={() => setModal(null)}
        >
          <form onSubmit={save} className="form-grid">
            {formError && <Notice kind="error">{formError}</Notice>}

            {modal === "department" && (
              <>
                <Field label="Department name">
                  <TextInput required value={form.deptName ?? ""} onChange={(e) => setForm({ ...form, deptName: e.target.value })} />
                </Field>
                <Field label="Floor number">
                  <TextInput type="number" value={form.floorNumber ?? ""} onChange={(e) => setForm({ ...form, floorNumber: e.target.value })} />
                </Field>
              </>
            )}

            {modal === "doctor" && (
              <>
                <Field label="Full name">
                  <TextInput required value={form.fullName ?? ""} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
                </Field>
                <Field label="Specialisation">
                  <TextInput required value={form.specialization ?? ""} onChange={(e) => setForm({ ...form, specialization: e.target.value })} />
                </Field>
                <Field label="Phone">
                  <TextInput required value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </Field>
                <Field label="Consultation fee (₹)">
                  <TextInput type="number" step="0.01" value={form.consultationFee ?? ""} onChange={(e) => setForm({ ...form, consultationFee: e.target.value })} />
                </Field>
                <Field label="Department">
                  <Select value={form.deptId ?? ""} onChange={(e) => setForm({ ...form, deptId: e.target.value })}>
                    <option value="">Unassigned</option>
                    {departments.map((d) => (
                      <option key={d.dept_id} value={d.dept_id}>{d.dept_name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Login username (optional)">
                  <TextInput value={form.username ?? ""} onChange={(e) => setForm({ ...form, username: e.target.value })} />
                </Field>
                <Field label="Login password" hint="Minimum 8 characters.">
                  <TextInput type="text" value={form.password ?? ""} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                </Field>
              </>
            )}

            {modal === "room" && (
              <>
                <Field label="Room number">
                  <TextInput required value={form.roomNumber ?? ""} onChange={(e) => setForm({ ...form, roomNumber: e.target.value })} />
                </Field>
                <Field label="Room type">
                  <Select value={form.roomType ?? "General Ward"} onChange={(e) => setForm({ ...form, roomType: e.target.value })}>
                    <option>General Ward</option>
                    <option>Private</option>
                    <option>ICU</option>
                  </Select>
                </Field>
                <Field label="Daily charge (₹)">
                  <TextInput required type="number" step="0.01" value={form.dailyCharge ?? ""} onChange={(e) => setForm({ ...form, dailyCharge: e.target.value })} />
                </Field>
              </>
            )}

            {modal === "staff" && (
              <>
                <Field label="Full name">
                  <TextInput required value={form.fullName ?? ""} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
                </Field>
                <Field label="Role">
                  <Select value={form.role ?? "nurse"} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                    <option value="nurse">Nurse</option>
                    <option value="receptionist">Receptionist</option>
                    <option value="pharmacist">Pharmacist</option>
                    <option value="doctor">Doctor (login only)</option>
                    <option value="admin">Administrator</option>
                  </Select>
                </Field>
                <Field label="Username">
                  <TextInput required value={form.username ?? ""} onChange={(e) => setForm({ ...form, username: e.target.value })} />
                </Field>
                <Field label="Mobile number" hint="One login per mobile number.">
                  <TextInput inputMode="tel" value={form.phone ?? ""} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </Field>
                <Field label="Email" hint="One login per email.">
                  <TextInput type="email" value={form.email ?? ""} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </Field>
                <Field label="Password">
                  <TextInput required type="text" value={form.password ?? ""} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                </Field>
              </>
            )}

            <div className="form-actions">
              <Button type="button" variant="ghost" onClick={() => setModal(null)}>Cancel</Button>
              <Button type="submit" variant="primary">Save</Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

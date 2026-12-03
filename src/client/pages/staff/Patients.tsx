import { useCallback, useEffect, useState } from "react";
import { age, api, formatDate } from "../../api";
import { useSession } from "../../session";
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
  Skeleton,
  TextInput,
  TextArea,
} from "../../ui";

const EMPTY_FORM = {
  first_name: "",
  last_name: "",
  dob: "",
  gender: "Female",
  blood_group: "",
  phone: "",
  address: "",
};

export function Patients() {
  const { user } = useSession();
  const toast = useToast();
  const canRegister = user?.role === "admin" || user?.role === "receptionist";
  const [patients, setPatients] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [formError, setFormError] = useState<string | null>(null);
  const [selected, setSelected] = useState<any | null>(null);
  const [account, setAccount] = useState({ username: "", password: "" });
  const [accountMsg, setAccountMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get<{ patients: any[] }>(`/patients?q=${encodeURIComponent(q)}`);
      setPatients(res.patients);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    const t = setTimeout(load, 200);
    return () => clearTimeout(t);
  }, [load]);

  async function register(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    try {
      await api.post("/patients", form);
      setShowNew(false);
      setForm({ ...EMPTY_FORM });
      toast.push({
        title: "Patient registered",
        message: `${form.first_name} ${form.last_name} is on the books.`,
      });
      load();
    } catch (err) {
      setFormError((err as Error).message);
    }
  }

  async function createAccount(e: React.FormEvent) {
    e.preventDefault();
    setAccountMsg(null);
    try {
      await api.post(`/patients/${selected.patient_id}/account`, account);
      setAccountMsg("Portal account created. The patient can now sign in and activate their secure key.");
      toast.push({
        title: "Portal account created",
        message: "Share the username and temporary password with the patient.",
      });
      setAccount({ username: "", password: "" });
      load();
    } catch (err) {
      setAccountMsg((err as Error).message);
    }
  }

  return (
    <>
      <PageHeader
        title="Patients"
        subtitle="Registrations and portal accounts."
        actions={
          canRegister ? (
            <Button variant="primary" onClick={() => setShowNew(true)}>
              Register patient
            </Button>
          ) : undefined
        }
      />

      <Card>
        <div className="toolbar">
          <TextInput placeholder="Search by name or phone…" value={q} onChange={(e) => setQ(e.target.value)} />
          <span className="muted small">{patients.length} shown</span>
        </div>

        {error && <Notice kind="error">{error}</Notice>}
        {loading ? (
          <Skeleton rows={4} />
        ) : patients.length === 0 ? (
          <Empty title="No patients found" hint="Register a patient to get started." />
        ) : (
          <table className="table clickable">
            <thead>
              <tr>
                <th>ID</th>
                <th>Name</th>
                <th>Age / Gender</th>
                <th>Blood</th>
                <th>Phone</th>
                <th>Portal</th>
              </tr>
            </thead>
            <tbody>
              {patients.map((p) => (
                <tr key={p.patient_id} onClick={() => { setSelected(p); setAccountMsg(null); }}>
                  <td className="muted">#{p.patient_id}</td>
                  <td>
                    <strong>
                      {p.first_name} {p.last_name}
                    </strong>
                  </td>
                  <td>
                    {age(p.dob)} · {p.gender}
                  </td>
                  <td>{p.blood_group || "—"}</td>
                  <td>{p.phone}</td>
                  <td>{p.username ? <Badge tone="paid">active</Badge> : <Badge tone="pending">not set up</Badge>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {showNew && (
        <Modal title="Register a patient" onClose={() => setShowNew(false)} width={640}>
          <form onSubmit={register} className="form-grid">
            {formError && <Notice kind="error">{formError}</Notice>}
            <Field label="First name">
              <TextInput required value={form.first_name} onChange={(e) => setForm({ ...form, first_name: e.target.value })} />
            </Field>
            <Field label="Last name">
              <TextInput required value={form.last_name} onChange={(e) => setForm({ ...form, last_name: e.target.value })} />
            </Field>
            <Field label="Date of birth">
              <TextInput type="date" required value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
            </Field>
            <Field label="Gender">
              <Select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}>
                <option>Female</option>
                <option>Male</option>
                <option>Other</option>
              </Select>
            </Field>
            <Field label="Blood group">
              <TextInput placeholder="O+" value={form.blood_group} onChange={(e) => setForm({ ...form, blood_group: e.target.value })} />
            </Field>
            <Field label="Phone">
              <TextInput required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Address">
              <TextArea rows={2} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </Field>
            <div className="form-actions">
              <Button type="button" variant="ghost" onClick={() => setShowNew(false)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Register
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {selected && (
        <Modal title={`${selected.first_name} ${selected.last_name}`} onClose={() => setSelected(null)} width={640}>
          <div className="detail-grid">
            <div>
              <span className="muted small">Patient ID</span>
              <strong>#{selected.patient_id}</strong>
            </div>
            <div>
              <span className="muted small">Date of birth</span>
              <strong>{formatDate(selected.dob)}</strong>
            </div>
            <div>
              <span className="muted small">Gender</span>
              <strong>{selected.gender}</strong>
            </div>
            <div>
              <span className="muted small">Blood group</span>
              <strong>{selected.blood_group || "—"}</strong>
            </div>
            <div>
              <span className="muted small">Phone</span>
              <strong>{selected.phone}</strong>
            </div>
            <div>
              <span className="muted small">Registered</span>
              <strong>{formatDate(selected.registration_date)}</strong>
            </div>
            <div className="span-2">
              <span className="muted small">Address</span>
              <strong>{selected.address || "—"}</strong>
            </div>
          </div>

          {canRegister && (
            <div className="sub-panel">
              <h3>Patient portal access</h3>
              {selected.username ? (
                <p className="muted small">
                  Portal username <strong>{selected.username}</strong>. The patient's records are encrypted to a
                  key only their device can open.
                </p>
              ) : (
                <form onSubmit={createAccount} className="form-grid">
                  {accountMsg && <Notice kind={accountMsg.startsWith("Portal account") ? "ok" : "error"}>{accountMsg}</Notice>}
                  <Field label="Username">
                    <TextInput
                      required
                      value={account.username}
                      onChange={(e) => setAccount({ ...account, username: e.target.value })}
                    />
                  </Field>
                  <Field label="Temporary password" hint="At least 8 characters.">
                    <TextInput
                      required
                      type="text"
                      value={account.password}
                      onChange={(e) => setAccount({ ...account, password: e.target.value })}
                    />
                  </Field>
                  <div className="form-actions">
                    <Button type="submit" variant="primary">
                      Create account
                    </Button>
                  </div>
                </form>
              )}
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

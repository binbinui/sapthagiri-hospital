import { useCallback, useEffect, useState } from "react";
import { age, api, formatDate, formatDateTime, money } from "../../api";
import { useSession } from "../../session";
import type { RecordItem } from "../../components/RecordDetail";
import { RecordDetail } from "../../components/RecordDetail";
import { PrintSheet, type PrintDoc } from "../../components/PrintSheet";
import { HospitalMap } from "../../components/HospitalMap";
import { UnlockBanner } from "../../components/UnlockBanner";
import { useToast } from "../../components/Toast";
import { HOSPITAL } from "../../hospital";
import {
  AnimatedNumber,
  Avatar,
  Badge,
  Button,
  Countdown,
  Empty,
  Field,
  Icon,
  Modal,
  Notice,
  Select,
  Skeleton,
  TextInput,
} from "../../ui";

export const PORTAL_TABS = [
  { key: "home", label: "Home", icon: "home" },
  { key: "records", label: "Records", icon: "file" },
  { key: "bills", label: "Bills", icon: "receipt" },
  { key: "visits", label: "Visits", icon: "calendar" },
  { key: "profile", label: "Profile", icon: "users" },
];

interface Overview {
  patient: any;
  stats: any;
  nextAppointment: any;
  doctors: any[];
}

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

interface AccessEntry {
  id: number;
  actor: string;
  action: string;
  at: string;
}

/** Plain-language version of an audit-log action, from the patient's side. */
function describeAccess(entry: AccessEntry): string {
  if (entry.action.startsWith("VIEW_RECORD (doctor)")) return "Your doctor opened a record";
  if (entry.action.startsWith("VIEW_RECORD (patient)")) return "You opened a record";
  if (entry.action === "CREATE_RECORD") return "A doctor added a record";
  if (entry.action === "UPDATE_RECORD") return "A doctor updated a record";
  return "Record access";
}

export function Portal({ tab, onNavigate }: { tab: string; onNavigate: (key: string) => void }) {
  const { user, privateKey, logout } = useSession();
  const toast = useToast();
  const [overview, setOverview] = useState<Overview | null>(null);
  const [records, setRecords] = useState<RecordItem[]>([]);
  const [bills, setBills] = useState<any[]>([]);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openRecord, setOpenRecord] = useState<RecordItem | null>(null);
  const [openBill, setOpenBill] = useState<{ bill: any; items: any[] } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [requestForm, setRequestForm] = useState({ doctorId: "", preferredAt: "", reason: "" });
  const [requests, setRequests] = useState<any[]>([]);
  const [accessLog, setAccessLog] = useState<AccessEntry[] | null>(null);
  const [sessionInfo, setSessionInfo] = useState<any>(null);
  const [printDoc, setPrintDoc] = useState<PrintDoc | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, rec, bl, ap, rq] = await Promise.all([
        api.get<Overview>("/portal/overview"),
        api.get<{ records: RecordItem[] }>("/records"),
        api.get<{ bills: any[] }>("/billing"),
        api.get<{ appointments: any[] }>("/appointments"),
        api.get<{ requests: any[] }>("/appointment-requests"),
      ]);
      setOverview(ov);
      setRecords(rec.records);
      setBills(bl.bills);
      setAppointments(ap.appointments);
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
  }, [load]);

  // The privacy cards load with the profile tab: who read your records, and
  // when this device's session started.
  useEffect(() => {
    if (tab !== "profile") return;
    api
      .get<{ entries: AccessEntry[] }>("/portal/access-log")
      .then((r) => setAccessLog(r.entries))
      .catch(() => setAccessLog([]));
    api
      .get<{ session: any }>("/auth/session")
      .then((r) => setSessionInfo(r.session))
      .catch(() => undefined);
  }, [tab]);

  async function openBillDetail(id: number) {
    try {
      setOpenBill(await api.get<{ bill: any; items: any[] }>(`/billing/${id}`));
    } catch (err) {
      setNotice((err as Error).message);
    }
  }

  async function requestVisit(e: React.FormEvent) {
    e.preventDefault();
    setNotice(null);
    try {
      await api.post("/appointment-requests", {
        doctorId: Number(requestForm.doctorId),
        preferredAt: requestForm.preferredAt,
        reason: requestForm.reason,
      });
      setRequestForm({ doctorId: "", preferredAt: "", reason: "" });
      toast.push({
        title: "Visit requested",
        message: "The front desk will confirm your slot — it appears above once confirmed.",
      });
      load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  }

  function printBill(detail: { bill: any; items: any[] }) {
    if (!patient) return;
    setPrintDoc({
      kind: "bill",
      bill: detail.bill,
      items: detail.items,
      patientName: `${patient.first_name} ${patient.last_name}`,
      patientId: patient.patient_id,
    });
  }

  function printVisit(record: RecordItem) {
    if (!patient) return;
    setPrintDoc({
      kind: "visit",
      record,
      bills: bills.filter((b) => Number(b.record_id) === record.recordId),
      patientName: `${patient.first_name} ${patient.last_name}`,
      patientId: patient.patient_id,
    });
  }

  async function cancel(id: number) {
    try {
      await api.patch(`/appointments/${id}`, { status: "Cancelled" });
      toast.push({ title: "Appointment cancelled", message: "You can book a new visit any time." });
      load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  }

  const patient = overview?.patient;
  const stats = overview?.stats ?? {};
  const next = overview?.nextAppointment;
  const outstanding = Number(stats.pending_amount ?? 0);
  const paidTotal = bills
    .filter((b) => b.payment_status === "Paid")
    .reduce((s, b) => s + Number(b.total_amount), 0);

  return (
    <>
      <div className="portal">
      <header className="portal-top">
        <div className="portal-brand">
          <div className="brand-mark">✚</div>
          <div>
            <strong>Sapthagiri</strong>
            <span>Patient portal</span>
          </div>
        </div>
        <div className="row tight">
          <Avatar name={patient ? `${patient.first_name} ${patient.last_name}` : user?.fullName} />
          <button className="icon-btn" onClick={logout} title="Sign out" aria-label="Sign out">
            <Icon name="logout" size={16} />
          </button>
        </div>
      </header>

      <main className="portal-main" key={tab}>
        <UnlockBanner />

        {error && <Notice kind="error">{error}</Notice>}
        {notice && <Notice kind="ok">{notice}</Notice>}

        {loading && !overview ? (
          <>
            <div className="sk sk-block" style={{ height: 132, borderRadius: 18 }} />
            <div className="sk sk-block" style={{ height: 78 }} />
            <Skeleton rows={2} />
          </>
        ) : (
          <>
            {tab === "home" && (
              <>
                <section className="portal-hero">
                  <span className="muted small">{greeting()}</span>
                  <h1>
                    {patient?.first_name} {patient?.last_name}
                  </h1>
                  <div className="hero-chips">
                    <span>ID #{patient?.patient_id}</span>
                    {patient?.blood_group && <span>{patient.blood_group}</span>}
                    {patient?.dob && <span>{age(patient.dob)}</span>}
                  </div>
                  {next ? (
                    <button className="portal-countdown" onClick={() => onNavigate("visits")}>
                      <span className="pulse" />
                      Next visit <Countdown target={next.appointment_date} /> · {next.doctor_name}
                    </button>
                  ) : (
                    <button className="portal-countdown" onClick={() => onNavigate("visits")}>
                      <Icon name="calendar" size={13} /> No visit booked — book one
                    </button>
                  )}
                </section>

                <div className="portal-stats">
                  <button className="portal-stat" onClick={() => onNavigate("bills")}>
                    <span className="muted small">Outstanding</span>
                    <strong>
                      <AnimatedNumber value={outstanding} prefix="₹" decimals={2} />
                    </strong>
                    <span className="small muted">{stats.pending_bills ?? 0} unpaid bills</span>
                  </button>
                  <button className="portal-stat" onClick={() => onNavigate("records")}>
                    <span className="muted small">Your records</span>
                    <strong>
                      <AnimatedNumber value={Number(stats.records ?? 0)} />
                    </strong>
                    <span className="small muted">
                      {stats.last_visit ? `last visit ${formatDate(stats.last_visit)}` : "no visits yet"}
                    </span>
                  </button>
                </div>

                <div className="quick-grid">
                  <button className="quick-card" onClick={() => onNavigate("records")}>
                    <Icon name="file" /> Records
                  </button>
                  <button className="quick-card accent" onClick={() => onNavigate("bills")}>
                    <Icon name="wallet" /> Pay bills
                  </button>
                  <button className="quick-card mustard" onClick={() => onNavigate("visits")}>
                    <Icon name="calendar" /> Book visit
                  </button>
                  <button className="quick-card rose" onClick={() => onNavigate("profile")}>
                    <Icon name="shield" /> Profile
                  </button>
                </div>

                <section className="portal-section">
                  <div className="section-head">
                    <h2>Recent records</h2>
                    <button className="link-btn" onClick={() => onNavigate("records")}>
                      See all
                    </button>
                  </div>
                  {records.length === 0 ? (
                    <Empty title="No records yet" hint="Notes from your doctor will appear here, sealed to you." />
                  ) : (
                    records
                      .slice(0, 3)
                      .map((r) => <RecordCard key={r.recordId} record={r} onOpen={() => setOpenRecord(r)} />)
                  )}
                </section>

                <section className="portal-section">
                  <div className="section-head">
                    <h2>Bills</h2>
                    <button className="link-btn" onClick={() => onNavigate("bills")}>
                      See all
                    </button>
                  </div>
                  {bills.length === 0 ? (
                    <Empty title="No bills yet" />
                  ) : (
                    bills
                      .slice(0, 3)
                      .map((b) => (
                        <BillCard key={b.bill_id} bill={b} onOpen={() => openBillDetail(b.bill_id)} />
                      ))
                  )}
                </section>

                <section className="portal-section">
                  <div className="section-head">
                    <h2>Hospital at a glance</h2>
                    <a className="link-btn" href={HOSPITAL.site} target="_blank" rel="noreferrer">
                      Website
                    </a>
                  </div>
                  <div className="glance-stats">
                    {HOSPITAL.stats.map((s) => (
                      <div className="glance-stat" key={s.label}>
                        <strong>{s.value}</strong>
                        <span className="muted small">{s.label}</span>
                      </div>
                    ))}
                  </div>
                  <HospitalMap />
                  <div className="portal-card">
                    <div className="dept-list">
                      {HOSPITAL.departments.map((d) => (
                        <div className="dept-row" key={d.name}>
                          <strong>{d.name}</strong>
                          <span className="muted small">{d.blurb}</span>
                        </div>
                      ))}
                    </div>
                    <p className="muted small">
                      Emergency{" "}
                      <a href={`tel:${HOSPITAL.contact.emergency.replace(/\s/g, "")}`}>{HOSPITAL.contact.emergency}</a>{" "}
                      · 24/7 · {HOSPITAL.contact.helpdesk}
                    </p>
                    <p className="muted small">{HOSPITAL.note}</p>
                  </div>
                </section>
              </>
            )}

            {tab === "records" && (
              <>
                <div className="portal-title">
                  <h1>Medical records</h1>
                  <p className="muted small">Sealed to you and your treating doctor only.</p>
                </div>
                {records.length === 0 ? (
                  <Empty title="No records yet" hint="Your consultations will show up here." />
                ) : (
                  records.map((r, i) => (
                    <RecordCard key={r.recordId} record={r} onOpen={() => setOpenRecord(r)} delay={i * 45} />
                  ))
                )}
              </>
            )}

            {tab === "bills" && (
              <>
                <div className="portal-title">
                  <h1>Bills</h1>
                  <p className="muted small">Pharmacy bills are raised automatically when medicines are dispensed.</p>
                </div>

                <div className="portal-stats">
                  <div className="portal-stat" style={{ cursor: "default" }}>
                    <span className="muted small">To pay</span>
                    <strong style={{ color: outstanding > 0 ? "var(--mustard)" : "var(--blue)" }}>
                      <AnimatedNumber value={outstanding} prefix="₹" decimals={2} />
                    </strong>
                    <span className="small muted">{stats.pending_bills ?? 0} pending</span>
                  </div>
                  <div className="portal-stat" style={{ cursor: "default" }}>
                    <span className="muted small">Settled</span>
                    <strong style={{ color: "var(--blue)" }}>
                      <AnimatedNumber value={paidTotal} prefix="₹" decimals={2} />
                    </strong>
                    <span className="small muted">{bills.length - (stats.pending_bills ?? 0)} paid</span>
                  </div>
                </div>

                {bills.length === 0 ? (
                  <Empty title="No bills yet" />
                ) : (
                  bills.map((b, i) => (
                    <BillCard key={b.bill_id} bill={b} onOpen={() => openBillDetail(b.bill_id)} delay={i * 45} />
                  ))
                )}
              </>
            )}

            {tab === "visits" && (
              <>
                <div className="portal-title">
                  <h1>Appointments</h1>
                  <p className="muted small">Your upcoming and past visits.</p>
                </div>

                {appointments.length === 0 ? (
                  <Empty title="No appointments" hint="Book your first consultation below." />
                ) : (
                  appointments.map((a) => (
                    <div className="portal-card" key={a.appointment_id}>
                      <div className="card-row">
                        <div>
                          <strong>{formatDateTime(a.appointment_date)}</strong>
                          <span className="muted small">
                            {a.doctor_name} · {a.specialization}
                          </span>
                        </div>
                        <Badge tone={a.status.toLowerCase()}>{a.status}</Badge>
                      </div>
                      {a.status === "Scheduled" && (
                        <div className="card-actions">
                          <span className="muted small" style={{ marginRight: "auto" }}>
                            <Countdown target={a.appointment_date} />
                          </span>
                          <Button variant="ghost" onClick={() => cancel(a.appointment_id)}>
                            Cancel
                          </Button>
                        </div>
                      )}
                    </div>
                  ))
                )}

                {requests.length > 0 && (
                  <section className="portal-section">
                    <h2>Your visit requests</h2>
                    {requests.map((r) => (
                      <div className="portal-card" key={r.request_id}>
                        <div className="card-row">
                          <div>
                            <strong>{formatDateTime(r.preferred_at)}</strong>
                            <span className="muted small">
                              {r.doctor_name ?? "Any doctor"}
                              {r.specialization ? ` · ${r.specialization}` : ""}
                            </span>
                          </div>
                          <Badge tone={r.status.toLowerCase()}>{r.status}</Badge>
                        </div>
                        {r.reason && <p className="muted small">{r.reason}</p>}
                        {r.decision_note && <p className="request-note">Front desk: {r.decision_note}</p>}
                        {r.status === "Approved" && (
                          <p className="muted small">Confirmed — the appointment is in the list above.</p>
                        )}
                        {r.status === "Declined" && (
                          <p className="muted small">Send a new request for another time.</p>
                        )}
                      </div>
                    ))}
                  </section>
                )}

                <section className="portal-section">
                  <h2>Request a visit</h2>
                  <p className="muted small">
                    The front desk confirms your slot; you will see the appointment here once it is approved.
                  </p>
                  <form onSubmit={requestVisit} className="portal-form">
                    <Field label="Doctor">
                      <Select
                        required
                        value={requestForm.doctorId}
                        onChange={(e) => setRequestForm({ ...requestForm, doctorId: e.target.value })}
                      >
                        <option value="">Choose…</option>
                        {(overview?.doctors ?? []).map((d) => (
                          <option key={d.doctor_id} value={d.doctor_id}>
                            {d.full_name} · {d.specialization} · ₹{Number(d.consultation_fee).toFixed(0)}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Preferred date & time">
                      <TextInput
                        type="datetime-local"
                        required
                        value={requestForm.preferredAt}
                        onChange={(e) => setRequestForm({ ...requestForm, preferredAt: e.target.value })}
                      />
                    </Field>
                    <Field label="Reason (optional)" hint="One line the front desk can plan around.">
                      <TextInput
                        value={requestForm.reason}
                        maxLength={200}
                        placeholder="e.g. follow-up on knee pain"
                        onChange={(e) => setRequestForm({ ...requestForm, reason: e.target.value })}
                      />
                    </Field>
                    <Button variant="primary" type="submit" className="block">
                      Send visit request
                    </Button>
                  </form>
                </section>
              </>
            )}

            {tab === "profile" && (
              <>
                <div className="portal-title">
                  <h1>Profile</h1>
                </div>
                <div className="portal-card">
                  <div className="detail-grid">
                    <div>
                      <span className="muted small">Name</span>
                      <strong>
                        {patient?.first_name} {patient?.last_name}
                      </strong>
                    </div>
                    <div>
                      <span className="muted small">Patient ID</span>
                      <strong>#{patient?.patient_id}</strong>
                    </div>
                    <div>
                      <span className="muted small">Date of birth</span>
                      <strong>{formatDate(patient?.dob)}</strong>
                    </div>
                    <div>
                      <span className="muted small">Gender</span>
                      <strong>{patient?.gender}</strong>
                    </div>
                    <div>
                      <span className="muted small">Blood group</span>
                      <strong>{patient?.blood_group || "—"}</strong>
                    </div>
                    <div>
                      <span className="muted small">Phone</span>
                      <strong>{patient?.phone}</strong>
                    </div>
                    <div className="span-2">
                      <span className="muted small">Address</span>
                      <strong>{patient?.address || "—"}</strong>
                    </div>
                  </div>
                </div>

                <div className="portal-card">
                  <div className="card-row">
                    <div>
                      <strong>Sapthagiri Super Speciality Hospital</strong>
                      <span className="muted small">
                        {HOSPITAL.contact.address}
                      </span>
                    </div>
                    <Badge tone="neutral">24/7</Badge>
                  </div>
                  <p className="muted small">
                    Emergency <a href="tel:+918884439132">+91 88844 39132</a> · {" "}
                    <a href={`mailto:${HOSPITAL.contact.helpdesk}`}>{HOSPITAL.contact.helpdesk}</a>
                  </p>
                  <p className="muted small">
                    Front desk {HOSPITAL.contact.frontDesk.join(" · ")} · open 24 hours, every day.
                  </p>
                </div>

                <div className="portal-card security-card">
                  <div className="card-row">
                    <div>
                      <strong>End-to-end encryption</strong>
                      <span className="muted small">
                        Your diagnosis and prescriptions are locked with a key that lives on your device. Hospital
                        administrators cannot read them.
                      </span>
                    </div>
                    <Badge tone={privateKey ? "paid" : "pending"}>{privateKey ? "unlocked" : "locked"}</Badge>
                  </div>
                  <p className="muted small">
                    Signed in as <strong>{user?.username}</strong>
                    {sessionInfo ? ` since ${formatDateTime(sessionInfo.signedInAt)}` : ""}. Installing this portal on
                    your phone (browser menu → “Add to Home screen”) keeps it one tap away. One device at a time: signing
                    in elsewhere ends this session, and it also ends by itself after {sessionInfo?.idleMinutes ?? 15}{" "}
                    minutes idle.
                  </p>
                  <Button variant="ghost" onClick={logout}>
                    Sign out this device
                  </Button>
                </div>

                <div className="portal-card">
                  <div className="card-row">
                    <div>
                      <strong>Who opened your records</strong>
                      <span className="muted small">
                        Every read is written to an audit log that you can see — nothing is opened quietly.
                      </span>
                    </div>
                    <Badge tone="neutral">{accessLog?.length ?? 0}</Badge>
                  </div>
                  <div className="access-list">
                    {accessLog === null ? (
                      <p className="muted small">Loading…</p>
                    ) : accessLog.length === 0 ? (
                      <p className="muted small">No one has opened a record yet.</p>
                    ) : (
                      accessLog.slice(0, 8).map((entry) => (
                        <div className="access-row" key={entry.id}>
                          <span className="who">
                            <strong>{describeAccess(entry)}</strong>
                            <span className="muted small">{entry.actor}</span>
                          </span>
                          <span className="when">{formatDateTime(entry.at)}</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </>
        )}
      </main>

      <nav className="tabbar">
        {PORTAL_TABS.map((t) => (
          <button key={t.key} className={tab === t.key ? "active" : ""} onClick={() => onNavigate(t.key)}>
            <Icon name={t.icon} size={20} />
            <span>{t.label}</span>
          </button>
        ))}
      </nav>

      {openRecord && (
        <Modal title={`Visit · ${formatDate(openRecord.visitDate)}`} onClose={() => setOpenRecord(null)} width={620}>
          <RecordDetail record={openRecord} privateKey={privateKey} />
          <div className="card-actions pad-top">
            <Button variant="ghost" onClick={() => printVisit(openRecord)}>
              Print visit summary
            </Button>
          </div>
        </Modal>
      )}

      {openBill && (
        <Modal title={`Bill #${openBill.bill.bill_id}`} onClose={() => setOpenBill(null)} width={560}>
          <div className="card-row">
            <div>
              <span className="muted small">{openBill.bill.bill_type} bill</span>
              <strong className="amount-lg">{money(openBill.bill.total_amount)}</strong>
            </div>
            <Badge tone={openBill.bill.payment_status.toLowerCase()}>{openBill.bill.payment_status}</Badge>
          </div>
          <table className="table compact pad-top">
            <thead>
              <tr>
                <th>Item</th>
                <th className="right">Qty</th>
                <th className="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {openBill.items.length === 0 ? (
                <tr>
                  <td colSpan={3} className="muted">
                    Consultation and room charges.
                  </td>
                </tr>
              ) : (
                openBill.items.map((i) => (
                  <tr key={i.bill_item_id}>
                    <td>{i.description}</td>
                    <td className="right">{i.quantity}</td>
                    <td className="right">{money(i.amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          <p className="muted small">Raised {formatDate(openBill.bill.bill_date)}. Pay at the hospital billing counter.</p>
          <div className="card-actions pad-top">
            <Button variant="ghost" onClick={() => printBill(openBill)}>
              Print bill
            </Button>
          </div>
        </Modal>
      )}

      </div>
      {/* The sheet lives outside .portal so the print stylesheet can show it. */}
      {printDoc && <PrintSheet doc={printDoc} onClose={() => setPrintDoc(null)} />}
    </>
  );
}

function RecordCard({ record, onOpen, delay = 0 }: { record: RecordItem; onOpen: () => void; delay?: number }) {
  return (
    <button className="portal-card record-card" onClick={onOpen} style={{ animationDelay: `${delay}ms` }}>
      <div className="card-row">
        <div>
          <strong>{formatDate(record.visitDate)}</strong>
          <span className="muted small">
            {record.doctorName}
            {record.specialization ? ` · ${record.specialization}` : ""}
          </span>
        </div>
        <span className={`lock-badge ${record.envelope ? "" : "empty"}`}>
          {record.envelope ? "🔒 unlock" : "no key"}
        </span>
      </div>
      {record.dischargeDate && <span className="muted small">Discharged {formatDate(record.dischargeDate)}</span>}
    </button>
  );
}

function BillCard({ bill, onOpen, delay = 0 }: { bill: any; onOpen: () => void; delay?: number }) {
  return (
    <button className="portal-card bill-card" onClick={onOpen} style={{ animationDelay: `${delay}ms` }}>
      <div className="card-row">
        <div>
          <strong>{money(bill.total_amount)}</strong>
          <span className="muted small">
            {bill.bill_type} · {formatDate(bill.bill_date)}
          </span>
        </div>
        <Badge tone={bill.payment_status.toLowerCase()}>{bill.payment_status}</Badge>
      </div>
    </button>
  );
}

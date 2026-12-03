import { useEffect, useState } from "react";
import { api, formatDate, formatDateTime, money } from "../../api";
import { useSession } from "../../session";
import {
  AnimatedNumber,
  Badge,
  Card,
  Countdown,
  Empty,
  Icon,
  PageHeader,
  ProgressRing,
  Skeleton,
  Sparkline,
  Stat,
} from "../../ui";

function greeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function lastSevenDays(weekly: any[]) {
  const out: { label: string; value: number; date: string }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    d.setDate(d.getDate() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
      d.getDate(),
    ).padStart(2, "0")}`;
    const hit = (weekly ?? []).find((w: any) => String(w.day).slice(0, 10) === key);
    out.push({
      label: d.toLocaleDateString(undefined, { weekday: "narrow" }),
      value: Number(hit?.amount ?? 0),
      date: key,
    });
  }
  return out;
}

export function Dashboard({ onNavigate }: { onNavigate: (key: string) => void }) {
  const { user } = useSession();
  const frontOffice = !!user && ["admin", "receptionist", "nurse"].includes(user.role);
  const isPharmacist = user?.role === "pharmacist";
  const isDoctor = user?.role === "doctor";

  const [data, setData] = useState<any>(null);
  const [appointments, setAppointments] = useState<any[]>([]);
  const [medicines, setMedicines] = useState<any[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        if (frontOffice) {
          const res = await api.get<any>("/dashboard");
          if (!cancelled) setData(res);
          return;
        }
        const [appt, meds] = await Promise.all([
          isDoctor
            ? api.get<{ appointments: any[] }>("/appointments")
            : Promise.resolve({ appointments: [] as any[] }),
          isDoctor || isPharmacist
            ? api.get<{ medicines: any[] }>("/pharmacy/medicines")
            : Promise.resolve({ medicines: [] as any[] }),
        ]);
        if (!cancelled) {
          setAppointments(appt.appointments);
          setMedicines(meds.medicines);
        }
      } catch (err) {
        if (!cancelled) setError((err as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [frontOffice, isDoctor, isPharmacist]);

  if (error) return <Empty title="Could not load the dashboard" hint={error} />;
  if (loading) {
    return (
      <>
        <PageHeader title="Loading your workspace" />
        <div className="cards">
          <div className="sk sk-block" style={{ height: 96 }} />
          <div className="sk sk-block" style={{ height: 96 }} />
          <div className="sk sk-block" style={{ height: 96 }} />
          <div className="sk sk-block" style={{ height: 96 }} />
        </div>
        <Card>
          <Skeleton rows={4} />
        </Card>
      </>
    );
  }

  const counts = data?.counts ?? {};
  const lowStock = medicines.filter((m) => m.stock_qty <= m.reorder_level);
  const scheduled = appointments.filter((a) => a.status === "Scheduled");
  const next = [...scheduled].sort((a, b) =>
    String(a.appointment_date).localeCompare(String(b.appointment_date)),
  )[0];
  const days = lastSevenDays(data?.weekly ?? []);
  const weekTotal = days.reduce((s, d) => s + d.value, 0);
  const occupancy = Number(data?.occupancy ?? 0);
  const stockUnits = medicines.reduce((sum, m) => sum + Number(m.stock_qty), 0);
  const stockValue = medicines.reduce((sum, m) => sum + Number(m.stock_qty) * Number(m.unit_price), 0);

  const schedule = frontOffice ? data?.todayList ?? [] : appointments;

  return (
    <>
      {frontOffice && (
        <section className="hero-panel">
          <span className="blob a" />
          <span className="blob b" />
          <div>
            <span className="muted small" style={{ letterSpacing: "0.08em", textTransform: "uppercase" }}>
              {greeting()}, {user?.fullName?.split(" ")[0]}
            </span>
            <h1>The hospital at a glance</h1>
            <p>
              {counts.appointments_today ?? 0} appointment{(counts.appointments_today ?? 0) === 1 ? "" : "s"} today ·{" "}
              {counts.admitted ?? 0} patient{(counts.admitted ?? 0) === 1 ? "" : "s"} in care ·{" "}
              {counts.low_stock ?? 0} stock alert{(counts.low_stock ?? 0) === 1 ? "" : "s"}.
            </p>
            <div className="hero-actions">
              <button className="btn solid" onClick={() => onNavigate("patients")}>
                <Icon name="users" size={15} /> Patients
              </button>
              <button className="btn" onClick={() => onNavigate("appointments")}>
                <Icon name="calendar" size={15} /> Appointments
              </button>
              <button className="btn" onClick={() => onNavigate("billing")}>
                <Icon name="receipt" size={15} /> Billing
              </button>
            </div>
          </div>
          <div className="hero-ring">
            <ProgressRing value={occupancy / 100} label="Beds occupied" sub={`${counts.rooms_total ?? 0} rooms total`} />
          </div>
        </section>
      )}

      {isDoctor && (
        <section className="hero-panel">
          <span className="blob a" />
          <span className="blob b" />
          <div>
            <span className="muted small" style={{ letterSpacing: "0.08em", textTransform: "uppercase" }}>
              {greeting()}, {user?.fullName}
            </span>
            <h1>{scheduled.length ? "Your day is lined up" : "A clear day ahead"}</h1>
            <p>
              {next
                ? `Next: ${next.patient_name} for ${next.specialization ?? "consultation"}.`
                : "No appointments booked yet. Your encrypted records are one click away."}
            </p>
            <div className="hero-chips">
              {next && (
                <span>
                  ⏱ <Countdown target={next.appointment_date} /> to {next.patient_name}
                </span>
              )}
              <span>{lowStock.length} medicines low</span>
            </div>
            <div className="hero-actions">
              <button className="btn solid" onClick={() => onNavigate("records")}>
                <Icon name="file" size={15} /> Write a record
              </button>
              <button className="btn" onClick={() => onNavigate("appointments")}>
                <Icon name="calendar" size={15} /> Schedule
              </button>
            </div>
          </div>
          <div className="hero-ring">
            <ProgressRing
              value={scheduled.length ? Math.min(1, scheduled.length / Math.max(6, scheduled.length)) : 0}
              label="Appointments"
              sub={`${scheduled.length} scheduled`}
            />
          </div>
        </section>
      )}

      {isPharmacist && (
        <section className="hero-panel">
          <span className="blob a" />
          <span className="blob b" />
          <div>
            <span className="muted small" style={{ letterSpacing: "0.08em", textTransform: "uppercase" }}>
              {greeting()}, {user?.fullName?.split(" ")[0]}
            </span>
            <h1>{lowStock.length ? `${lowStock.length} item${lowStock.length === 1 ? "" : "s"} need reordering` : "Shelves are healthy"}</h1>
            <p>{money(stockValue)} of stock on hand across {medicines.length} medicines.</p>
            <div className="hero-actions">
              <button className="btn solid" onClick={() => onNavigate("pharmacy")}>
                <Icon name="pill" size={15} /> Dispense medicines
              </button>
              <button className="btn" onClick={() => onNavigate("billing")}>
                <Icon name="receipt" size={15} /> Bills today
              </button>
            </div>
          </div>
          <div className="hero-ring">
            <ProgressRing
              value={medicines.length ? 1 - lowStock.length / medicines.length : 1}
              label="Stock health"
              sub={`${lowStock.length} low`}
            />
          </div>
        </section>
      )}

      <div className="cards">
        {frontOffice ? (
          <>
            <Stat
              label="Registered patients"
              icon="users"
              value={<AnimatedNumber value={Number(counts.patients ?? 0)} />}
              note={`${counts.admitted ?? 0} currently admitted`}
            />
            <Stat
              label="Appointments today"
              icon="calendar"
              tone="mustard"
              value={<AnimatedNumber value={Number(counts.appointments_today ?? 0)} />}
              note={`${counts.appointments_upcoming ?? 0} upcoming`}
            />
            <Stat
              label="Pending billing"
              icon="wallet"
              tone="warn"
              value={<AnimatedNumber value={Number(counts.pending_amount ?? 0)} prefix="₹" decimals={2} />}
              note="awaiting payment"
            />
            <Stat
              label="Collected"
              icon="trend"
              tone="good"
              value={<AnimatedNumber value={Number(counts.collected_amount ?? 0)} prefix="₹" decimals={2} />}
              note="all time"
            />
            <Stat
              label="Rooms free"
              icon="bed"
              tone="mustard-deep"
              value={
                <>
                  {counts.rooms_available ?? 0}
                  <span className="muted" style={{ fontSize: "1rem" }}>/{counts.rooms_total ?? 0}</span>
                </>
              }
              note="housekeeping ready"
            />
            <Stat
              label="Low stock"
              icon="flask"
              tone={(counts.low_stock ?? 0) > 0 ? "warn" : "good"}
              value={<AnimatedNumber value={Number(counts.low_stock ?? 0)} />}
              note="at or below reorder level"
            />
          </>
        ) : (
          <>
            <Stat
              label={isPharmacist ? "Medicines tracked" : "My appointments"}
              icon={isPharmacist ? "pill" : "calendar"}
              value={<AnimatedNumber value={isPharmacist ? medicines.length : scheduled.length} />}
              note={isPharmacist ? "active lines" : "scheduled"}
            />
            <Stat
              label={isPharmacist ? "Units in stock" : "Next visit"}
              icon={isPharmacist ? "flask" : "clock"}
              tone="mustard"
              value={
                isPharmacist ? (
                  <AnimatedNumber value={stockUnits} />
                ) : next ? (
                  <Countdown target={next.appointment_date} prefix="" />
                ) : (
                  "—"
                )
              }
              note={isPharmacist ? "across all medicines" : next ? next.patient_name : "nothing booked"}
            />
            <Stat
              label={isPharmacist ? "Stock value" : "Low stock items"}
              icon="wallet"
              tone={isPharmacist ? "good" : lowStock.length ? "warn" : "good"}
              value={
                isPharmacist ? (
                  <AnimatedNumber value={stockValue} prefix="₹" />
                ) : (
                  <AnimatedNumber value={lowStock.length} />
                )
              }
              note={isPharmacist ? "at current prices" : "check the pharmacy"}
            />
          </>
        )}
      </div>

      <div className="grid-2">
        {frontOffice ? (
          <Card className="spark-card">
            <div className="card-head">
              <h3>
                <Icon name="trend" size={16} /> Revenue, last 7 days
              </h3>
              <span className="live-dot">Today</span>
            </div>
            <div className="spark-total">
              <strong>{money(weekTotal)}</strong>
              <span className="muted small">billed</span>
            </div>
            <Sparkline values={days.map((d) => d.value)} labels={days.map((d) => d.label)} height={92} />
            <div className="row" style={{ justifyContent: "space-between" }}>
              <span className="muted small">Peak: {money(Math.max(...days.map((d) => d.value), 0))}</span>
              <span className="muted small">
                {days.filter((d) => d.value > 0).length} of 7 days billed
              </span>
            </div>
          </Card>
        ) : (
          <Card>
            <div className="card-head">
              <h3>
                <Icon name="calendar" size={16} /> {isPharmacist ? "Replenish soon" : "Today's schedule"}
              </h3>
              <button className="link-btn" onClick={() => onNavigate(isPharmacist ? "pharmacy" : "appointments")}>
                View all
              </button>
            </div>
            {isPharmacist ? (
              lowStock.length === 0 ? (
                <Empty title="Stock looks healthy" hint="Nothing is at its reorder level." />
              ) : (
                <div className="timeline">
                  {lowStock.map((m) => (
                    <div className="timeline-item" key={m.medicine_id}>
                      <span className="timeline-time">{m.stock_qty} left</span>
                      <span className="timeline-dot" style={{ background: "#b07d10", boxShadow: "0 0 0 4px rgba(176, 125, 16, 0.15)" }} />
                      <div className="timeline-body">
                        <strong>{m.name}</strong>
                        <span className="muted small">reorder at {m.reorder_level}</span>
                      </div>
                      <Badge tone="pending">low</Badge>
                    </div>
                  ))}
                </div>
              )
            ) : schedule.length === 0 ? (
              <Empty title="Nothing scheduled" hint="Appointments for today will appear here." />
            ) : (
              <div className="timeline">
                {schedule.slice(0, 6).map((a: any, i: number) => (
                  <div className="timeline-item" key={`${a.appointment_id}-${i}`} style={{ animationDelay: `${i * 40}ms` }}>
                    <span className="timeline-time">
                      {new Date(String(a.appointment_date).replace(" ", "T")).toLocaleTimeString(undefined, {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                    <span
                      className={`timeline-dot ${
                        a.status === "Completed" ? "done" : a.status === "Cancelled" ? "cancelled" : ""
                      }`}
                    />
                    <div className="timeline-body">
                      <strong>{a.patient_name}</strong>
                      <span className="muted small">{a.doctor_name}</span>
                    </div>
                    <Badge tone={a.status.toLowerCase()}>{a.status}</Badge>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        <Card>
          <div className="card-head">
            <h3>
              <Icon name={frontOffice ? "receipt" : "flask"} size={16} />
              {frontOffice ? "Recent bills" : "Stock watch"}
            </h3>
            <button className="link-btn" onClick={() => onNavigate(frontOffice ? "billing" : "pharmacy")}>
              {frontOffice ? "Billing" : "Pharmacy"}
            </button>
          </div>

          {frontOffice ? (
            (data?.recentBills ?? []).length === 0 ? (
              <Empty title="No bills yet" hint="Consultation and pharmacy bills appear here." />
            ) : (
              <ul className="list">
                {data.recentBills.map((b: any) => (
                  <li key={b.bill_id}>
                    <div>
                      <strong>{b.patient_name}</strong>
                      <span className="muted small">
                        {b.bill_type} · {formatDate(b.bill_date)}
                      </span>
                    </div>
                    <div className="right" style={{ alignItems: "flex-end" }}>
                      <span className="amount">{money(b.total_amount)}</span>
                      <Badge tone={b.payment_status.toLowerCase()}>{b.payment_status}</Badge>
                    </div>
                  </li>
                ))}
              </ul>
            )
          ) : medicines.length === 0 ? (
            <Empty title="No stock loaded" />
          ) : (
            <div style={{ display: "grid", gap: 12 }}>
              {[...medicines]
                .sort((a, b) => a.stock_qty / Math.max(1, a.reorder_level) - b.stock_qty / Math.max(1, b.reorder_level))
                .slice(0, 6)
                .map((m) => {
                  const pct = Math.min(100, (m.stock_qty / Math.max(m.reorder_level * 3, 1)) * 100);
                  const cls = m.stock_qty === 0 ? "out" : m.stock_qty <= m.reorder_level ? "low" : "";
                  return (
                    <div key={m.medicine_id} className="meter">
                      <span style={{ minWidth: 118, fontWeight: 600, fontSize: "0.85rem" }}>{m.name}</span>
                      <span className="stock-bar">
                        <span className={`stock-fill ${cls}`} style={{ width: `${Math.max(4, pct)}%` }} />
                      </span>
                      <span className="muted small" style={{ minWidth: 34, textAlign: "right" }}>
                        {m.stock_qty}
                      </span>
                    </div>
                  );
                })}
            </div>
          )}
        </Card>
      </div>

      {frontOffice && (
        <Card>
          <div className="card-head">
            <h3>
              <Icon name="activity" size={16} /> Today&apos;s schedule
            </h3>
            <span className="live-dot">Today</span>
          </div>
          {(data?.todayList ?? []).length === 0 ? (
            <Empty title="No appointments today" hint="The front desk can book one from Appointments." />
          ) : (
            <div className="timeline">
              {data.todayList.map((a: any, i: number) => (
                <div className="timeline-item" key={a.appointment_id} style={{ animationDelay: `${i * 35}ms` }}>
                  <span className="timeline-time">
                    {new Date(String(a.appointment_date).replace(" ", "T")).toLocaleTimeString(undefined, {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <span
                    className={`timeline-dot ${
                      a.status === "Completed" ? "done" : a.status === "Cancelled" ? "cancelled" : ""
                    }`}
                  />
                  <div className="timeline-body">
                    <strong>{a.patient_name}</strong>
                    <span className="muted small">{a.doctor_name}</span>
                  </div>
                  <Badge tone={a.status.toLowerCase()}>{a.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {frontOffice && (data?.lowStock ?? []).length > 0 && (
        <Card>
          <div className="card-head">
            <h3>
              <Icon name="flask" size={16} /> Stock watch
            </h3>
            <button className="link-btn" onClick={() => onNavigate("pharmacy")}>
              Open pharmacy
            </button>
          </div>
          <div style={{ display: "grid", gap: 12 }}>
            {data.lowStock.map((m: any) => {
              const pct = Math.min(100, (m.stock_qty / Math.max(m.reorder_level * 3, 1)) * 100);
              const cls = m.stock_qty === 0 ? "out" : "low";
              return (
                <div key={m.medicine_id} className="meter">
                  <span style={{ minWidth: 150, fontWeight: 600, fontSize: "0.86rem" }}>{m.name}</span>
                  <span className="stock-bar">
                    <span className={`stock-fill ${cls}`} style={{ width: `${Math.max(4, pct)}%` }} />
                  </span>
                  <span className="muted small" style={{ minWidth: 70, textAlign: "right" }}>
                    {m.stock_qty} / {m.reorder_level}
                  </span>
                </div>
              );
            })}
          </div>
        </Card>
      )}
    </>
  );
}

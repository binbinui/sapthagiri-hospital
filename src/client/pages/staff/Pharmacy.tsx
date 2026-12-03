import { useCallback, useEffect, useMemo, useState } from "react";
import { api, money } from "../../api";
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
  Spinner,
  TextInput,
  TextArea,
} from "../../ui";

interface CartLine {
  medicineId: number;
  name: string;
  unit: string;
  price: number;
  qty: number;
  stock: number;
}

export function Pharmacy() {
  const { user } = useSession();
  const toast = useToast();
  const canManage = user?.role === "admin" || user?.role === "pharmacist";
  const canDispense = canManage || user?.role === "doctor";

  const [medicines, setMedicines] = useState<any[]>([]);
  const [patients, setPatients] = useState<any[]>([]);
  const [dispenses, setDispenses] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [patientId, setPatientId] = useState("");
  const [pick, setPick] = useState("");
  const [qty, setQty] = useState("1");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [dispensing, setDispensing] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editing, setEditing] = useState<any | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [newMed, setNewMed] = useState({ name: "", category: "", unit: "tablet", unitPrice: "", stockQty: "", reorderLevel: "10" });
  const [medError, setMedError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [meds, disp] = await Promise.all([
        api.get<{ medicines: any[] }>("/pharmacy/medicines"),
        api.get<{ dispenses: any[] }>("/pharmacy/dispenses"),
      ]);
      setMedicines(meds.medicines);
      setDispenses(disp.dispenses);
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
  }, [load]);

  const total = useMemo(() => cart.reduce((sum, l) => sum + l.price * l.qty, 0), [cart]);

  function addLine() {
    const med = medicines.find((m) => m.medicine_id === Number(pick));
    const quantity = Math.max(1, Math.floor(Number(qty) || 1));
    if (!med) return;
    if (quantity > med.stock_qty) {
      setNotice(`Only ${med.stock_qty} ${med.unit} of ${med.name} in stock.`);
      return;
    }
    setNotice(null);
    setCart((prev) => {
      const existing = prev.find((l) => l.medicineId === med.medicine_id);
      if (existing) {
        return prev.map((l) =>
          l.medicineId === med.medicine_id
            ? { ...l, qty: Math.min(l.qty + quantity, med.stock_qty) }
            : l,
        );
      }
      return [
        ...prev,
        { medicineId: med.medicine_id, name: med.name, unit: med.unit, price: med.unit_price, qty: quantity, stock: med.stock_qty },
      ];
    });
    setPick("");
    setQty("1");
  }

  async function dispense() {
    setNotice(null);
    if (!patientId) return setNotice("Choose the patient receiving these medicines.");
    if (!cart.length) return setNotice("Add at least one medicine.");
    setDispensing(true);
    try {
      const res = await api.post<any>("/pharmacy/dispense", {
        patientId: Number(patientId),
        items: cart.map((l) => ({ medicineId: l.medicineId, quantity: l.qty })),
      });
      setResult(res);
      setCart([]);
      toast.push({
        title: "Bill generated automatically",
        message: `Bill #${res.bill?.bill_id} · ${money(res.bill?.total_amount ?? 0)} for ${res.bill?.patient_name}`,
      });
      load();
    } catch (err) {
      const message = (err as Error).message;
      setNotice(message);
      toast.push({ title: "Could not dispense", message, tone: "error" });
    } finally {
      setDispensing(false);
    }
  }

  async function saveMedicine(e: React.FormEvent) {
    e.preventDefault();
    setMedError(null);
    try {
      if (editing === "new") {
        await api.post("/pharmacy/medicines", {
          name: newMed.name,
          category: newMed.category,
          unit: newMed.unit,
          unitPrice: Number(newMed.unitPrice),
          stockQty: Number(newMed.stockQty || 0),
          reorderLevel: Number(newMed.reorderLevel || 10),
        });
        setShowAdd(false);
        setNewMed({ name: "", category: "", unit: "tablet", unitPrice: "", stockQty: "", reorderLevel: "10" });
      } else if (editing) {
        await api.patch(`/pharmacy/medicines/${editing.medicine_id}`, {
          stockQty: Number(editing.stock_qty),
          unitPrice: Number(editing.unit_price),
          reorderLevel: Number(editing.reorder_level),
        });
        setEditing(null);
      }
      load();
    } catch (err) {
      setMedError((err as Error).message);
    }
  }

  if (loading) return <Spinner />;

  return (
    <>
      <PageHeader
        title="Pharmacy"
        subtitle="Stock, dispensing and automatic billing."
        actions={
          canManage ? (
            <Button variant="primary" onClick={() => { setShowAdd(true); setEditing("new"); }}>
              Add medicine
            </Button>
          ) : undefined
        }
      />

      {error && <Notice kind="error">{error}</Notice>}
      {notice && <Notice kind="error">{notice}</Notice>}

      <div className="grid-2 wide-left">
        {canDispense && (
          <Card>
            <div className="card-head">
              <h3>Dispense medicines</h3>
              <span className="muted small">Bill is generated automatically</span>
            </div>

            <Field label="Patient">
              <Select value={patientId} onChange={(e) => setPatientId(e.target.value)}>
                <option value="">Choose a patient…</option>
                {patients.map((p) => (
                  <option key={p.patient_id} value={p.patient_id}>
                    {p.first_name} {p.last_name} · {p.phone}
                  </option>
                ))}
              </Select>
            </Field>

            <div className="row gap">
              <Select value={pick} onChange={(e) => setPick(e.target.value)} className="grow">
                <option value="">Add a medicine…</option>
                {medicines
                  .filter((m) => m.is_active)
                  .map((m) => (
                    <option key={m.medicine_id} value={m.medicine_id} disabled={m.stock_qty === 0}>
                      {m.name} · {m.stock_qty} {m.unit} left · {money(m.unit_price)}
                    </option>
                  ))}
              </Select>
              <TextInput
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="qty"
                style={{ width: 80 }}
              />
              <Button onClick={addLine} disabled={!pick}>
                Add
              </Button>
            </div>

            {cart.length === 0 ? (
              <Empty title="No medicines added" hint="Pick a medicine and quantity to build the dispense." />
            ) : (
              <table className="table compact">
                <thead>
                  <tr>
                    <th>Medicine</th>
                    <th className="right">Qty</th>
                    <th className="right">Price</th>
                    <th className="right">Amount</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {cart.map((l) => (
                    <tr key={l.medicineId}>
                      <td>
                        {l.name} <span className="muted small">/{l.unit}</span>
                      </td>
                      <td className="right">{l.qty}</td>
                      <td className="right">{money(l.price)}</td>
                      <td className="right">{money(l.price * l.qty)}</td>
                      <td className="right">
                        <button
                          className="link-btn danger"
                          onClick={() => setCart((prev) => prev.filter((x) => x.medicineId !== l.medicineId))}
                        >
                          Remove
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3} className="right muted">
                      Total
                    </td>
                    <td className="right">
                      <strong>{money(total)}</strong>
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            )}

            <div className="form-actions end">
              <Button variant="primary" onClick={dispense} disabled={dispensing || !cart.length || !patientId}>
                {dispensing ? "Dispensing…" : "Dispense & bill"}
              </Button>
            </div>

            {result?.bill && (
              <div className="bill-created">
                <div className="bill-created-head">
                  <div>
                    <span className="muted small">Bill #{result.bill.bill_id} created automatically</span>
                    <strong className="amount-lg">{money(result.bill.total_amount)}</strong>
                  </div>
                  <Badge tone="pending">{result.bill.payment_status}</Badge>
                </div>
                <ul className="mini-lines">
                  {(result.items ?? []).map((i: any) => (
                    <li key={i.bill_item_id}>
                      <span>
                        {i.description} × {i.quantity}
                      </span>
                      <span>{money(i.amount)}</span>
                    </li>
                  ))}
                </ul>
                <p className="muted small">
                  Stock was decremented and the patient's bill updated in the same database transaction.
                </p>
              </div>
            )}
          </Card>
        )}

        <Card>
          <div className="card-head">
            <h3>Inventory</h3>
            <span className="muted small">{medicines.length} items</span>
          </div>
          {medicines.length === 0 ? (
            <Empty title="No medicines" hint="Add medicines to start dispensing." />
          ) : (
            <table className="table compact">
              <thead>
                <tr>
                  <th>Medicine</th>
                  <th className="right">Stock</th>
                  <th className="right">Price</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {medicines.map((m) => (
                  <tr key={m.medicine_id}>
                    <td>
                      <strong>{m.name}</strong>
                      <div className="muted small">
                        {m.category} · per {m.unit}
                      </div>
                    </td>
                    <td className="right">
                      <div style={{ display: "flex", flexDirection: "column", gap: 6, alignItems: "flex-end" }}>
                        <span
                          style={{
                            fontWeight: 650,
                            color: m.stock_qty <= m.reorder_level ? "var(--mustard)" : "inherit",
                          }}
                        >
                          {m.stock_qty}
                        </span>
                        <span className="stock-bar" style={{ width: 70 }}>
                          <span
                            className={`stock-fill ${
                              m.stock_qty === 0 ? "out" : m.stock_qty <= m.reorder_level ? "low" : ""
                            }`}
                            style={{
                              width: `${Math.max(
                                4,
                                Math.min(100, (m.stock_qty / Math.max(m.reorder_level * 3, 1)) * 100),
                              )}%`,
                            }}
                          />
                        </span>
                      </div>
                    </td>
                    <td className="right">{money(m.unit_price)}</td>
                    <td className="right">
                      {canManage && (
                        <button className="link-btn" onClick={() => setEditing(m)}>
                          Edit
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Card>
      </div>

      <Card>
        <div className="card-head">
          <h3>Recent dispensing</h3>
        </div>
        {dispenses.length === 0 ? (
          <Empty title="Nothing dispensed yet" />
        ) : (
          <table className="table compact">
            <thead>
              <tr>
                <th>When</th>
                <th>Patient</th>
                <th>Medicine</th>
                <th className="right">Qty</th>
                <th>By</th>
              </tr>
            </thead>
            <tbody>
              {dispenses.slice(0, 12).map((d) => (
                <tr key={d.dispense_id}>
                  <td className="muted small">{d.dispensed_at}</td>
                  <td>{d.patient_name}</td>
                  <td>{d.medicine_name}</td>
                  <td className="right">{d.quantity}</td>
                  <td className="muted small">{d.dispensed_by}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {showAdd && editing === "new" && (
        <Modal title="Add medicine" onClose={() => { setShowAdd(false); setEditing(null); }}>
          <form onSubmit={saveMedicine} className="form-grid">
            {medError && <Notice kind="error">{medError}</Notice>}
            <Field label="Name">
              <TextInput required value={newMed.name} onChange={(e) => setNewMed({ ...newMed, name: e.target.value })} />
            </Field>
            <Field label="Category">
              <TextInput value={newMed.category} onChange={(e) => setNewMed({ ...newMed, category: e.target.value })} placeholder="Antibiotic" />
            </Field>
            <Field label="Unit">
              <Select value={newMed.unit} onChange={(e) => setNewMed({ ...newMed, unit: e.target.value })}>
                <option>tablet</option>
                <option>capsule</option>
                <option>bottle</option>
                <option>vial</option>
                <option>tube</option>
                <option>strip</option>
              </Select>
            </Field>
            <Field label="Unit price (₹)">
              <TextInput required type="number" step="0.01" min="0" value={newMed.unitPrice} onChange={(e) => setNewMed({ ...newMed, unitPrice: e.target.value })} />
            </Field>
            <Field label="Opening stock">
              <TextInput type="number" min="0" value={newMed.stockQty} onChange={(e) => setNewMed({ ...newMed, stockQty: e.target.value })} />
            </Field>
            <Field label="Reorder level">
              <TextInput type="number" min="0" value={newMed.reorderLevel} onChange={(e) => setNewMed({ ...newMed, reorderLevel: e.target.value })} />
            </Field>
            <div className="form-actions">
              <Button type="button" variant="ghost" onClick={() => { setShowAdd(false); setEditing(null); }}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Add to inventory
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {editing && editing !== "new" && (
        <Modal title={`Adjust ${editing.name}`} onClose={() => setEditing(null)}>
          <form onSubmit={saveMedicine} className="form-grid">
            {medError && <Notice kind="error">{medError}</Notice>}
            <Field label="Stock on hand">
              <TextInput
                type="number"
                min="0"
                value={editing.stock_qty}
                onChange={(e) => setEditing({ ...editing, stock_qty: e.target.value })}
              />
            </Field>
            <Field label="Unit price (₹)">
              <TextInput
                type="number"
                step="0.01"
                min="0"
                value={editing.unit_price}
                onChange={(e) => setEditing({ ...editing, unit_price: e.target.value })}
              />
            </Field>
            <Field label="Reorder level">
              <TextInput
                type="number"
                min="0"
                value={editing.reorder_level}
                onChange={(e) => setEditing({ ...editing, reorder_level: e.target.value })}
              />
            </Field>
            <div className="form-actions">
              <Button type="button" variant="ghost" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" variant="primary">
                Save
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

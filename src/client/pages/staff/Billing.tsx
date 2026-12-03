import { useCallback, useEffect, useState } from "react";
import { api, formatDate, money } from "../../api";
import { useSession } from "../../session";
import { useToast } from "../../components/Toast";
import { Badge, Button, Card, Empty, Modal, Notice, PageHeader, Skeleton } from "../../ui";

export function Billing() {
  const { user } = useSession();
  const toast = useToast();
  const canCollect = user?.role === "admin" || user?.role === "receptionist";
  const [bills, setBills] = useState<any[]>([]);
  const [filter, setFilter] = useState<"All" | "Pending" | "Paid">("All");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ bill: any; items: any[] } | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<{ bills: any[] }>(
        `/billing${filter === "All" ? "" : `?status=${filter}`}`,
      );
      setBills(res.bills);
      setError(null);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [filter]);

  useEffect(() => {
    load();
  }, [load]);

  async function openBill(billId: number) {
    try {
      const res = await api.get<{ bill: any; items: any[] }>(`/billing/${billId}`);
      setOpen(res);
    } catch (err) {
      setNotice((err as Error).message);
    }
  }

  async function markPaid(id: number) {
    try {
      await api.post(`/billing/${id}/pay`, { status: "Paid" });
      setNotice("Payment recorded.");
      toast.push({ title: "Payment recorded", message: `Bill #${id} marked as paid.` });
      setOpen(null);
      load();
    } catch (err) {
      setNotice((err as Error).message);
    }
  }

  const pendingTotal = bills
    .filter((b) => b.payment_status === "Pending")
    .reduce((sum, b) => sum + Number(b.total_amount), 0);

  return (
    <>
      <PageHeader
        title="Billing"
        subtitle="Consultation, room and pharmacy charges — pharmacy bills are raised automatically when stock is dispensed."
      />
      {notice && <Notice kind="ok">{notice}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}

      <div className="toolbar">
        <div className="segmented">
          {(["All", "Pending", "Paid"] as const).map((f) => (
            <button key={f} className={filter === f ? "active" : ""} onClick={() => setFilter(f)}>
              {f}
            </button>
          ))}
        </div>
        <span className="muted small">
          {bills.length} bills · {money(pendingTotal)} pending in view
        </span>
      </div>

      <Card>
        {loading ? (
          <Skeleton rows={4} />
        ) : bills.length === 0 ? (
          <Empty title="No bills" hint="Bills appear when a patient is discharged or medicines are dispensed." />
        ) : (
          <table className="table clickable">
            <thead>
              <tr>
                <th>Bill</th>
                <th>Date</th>
                <th>Patient</th>
                <th>Type</th>
                <th className="right">Lines</th>
                <th className="right">Amount</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.bill_id} onClick={() => openBill(b.bill_id)}>
                  <td className="muted">#{b.bill_id}</td>
                  <td>{formatDate(b.bill_date)}</td>
                  <td>
                    <strong>{b.patient_name}</strong>
                  </td>
                  <td>
                    <Badge tone={b.bill_type === "Pharmacy" ? "scheduled" : "neutral"}>{b.bill_type}</Badge>
                  </td>
                  <td className="right muted">{b.item_count}</td>
                  <td className="right">
                    <strong>{money(b.total_amount)}</strong>
                  </td>
                  <td>
                    <Badge tone={b.payment_status.toLowerCase()}>{b.payment_status}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {open && (
        <Modal title={`Bill #${open.bill.bill_id}`} onClose={() => setOpen(null)} width={600}>
          <div className="detail-grid">
            <div>
              <span className="muted small">Patient</span>
              <strong>{open.bill.patient_name}</strong>
            </div>
            <div>
              <span className="muted small">Raised</span>
              <strong>{formatDate(open.bill.bill_date)}</strong>
            </div>
            <div>
              <span className="muted small">Type</span>
              <strong>{open.bill.bill_type}</strong>
            </div>
            <div>
              <span className="muted small">Status</span>
              <Badge tone={open.bill.payment_status.toLowerCase()}>{open.bill.payment_status}</Badge>
            </div>
          </div>

          {open.bill.notes && <p className="muted small">{open.bill.notes}</p>}

          <table className="table compact pad-top">
            <thead>
              <tr>
                <th>Description</th>
                <th className="right">Qty</th>
                <th className="right">Rate</th>
                <th className="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {open.items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="muted">
                    No itemised lines (consultation bundle).
                  </td>
                </tr>
              ) : (
                open.items.map((i) => (
                  <tr key={i.bill_item_id}>
                    <td>{i.description}</td>
                    <td className="right">{i.quantity}</td>
                    <td className="right">{money(i.unit_price)}</td>
                    <td className="right">{money(i.amount)}</td>
                  </tr>
                ))
              )}
            </tbody>
            <tfoot>
              <tr>
                <td colSpan={3} className="right muted">
                  Total
                </td>
                <td className="right">
                  <strong>{money(open.bill.total_amount)}</strong>
                </td>
              </tr>
            </tfoot>
          </table>

          {canCollect && open.bill.payment_status === "Pending" && (
            <div className="form-actions end">
              <Button variant="primary" onClick={() => markPaid(open.bill.bill_id)}>
                Record payment
              </Button>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}

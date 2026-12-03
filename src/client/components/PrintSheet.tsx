import { useEffect } from "react";
import { formatDate, formatDateTime, money } from "../api";
import { HOSPITAL } from "../hospital";
import type { RecordItem } from "./RecordDetail";

/**
 * A sheet that only exists on paper (or in "Save as PDF"): the portal is hidden
 * by the print stylesheet, this is shown, and the browser's print dialog opens
 * as soon as it is on screen. The screen is untouched — the sheet is invisible
 * while `.print-sheet` is styled `display: none`.
 */
export type PrintDoc =
  | {
      kind: "bill";
      bill: any;
      items: any[];
      patientName: string;
      patientId: number;
    }
  | {
      kind: "visit";
      record: RecordItem;
      bills: any[];
      patientName: string;
      patientId: number;
    };

export function PrintSheet({ doc, onClose }: { doc: PrintDoc; onClose: () => void }) {
  useEffect(() => {
    const id = window.setTimeout(() => window.print(), 80);
    const done = () => onClose();
    window.addEventListener("afterprint", done);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("afterprint", done);
    };
  }, [onClose]);

  return (
    <div className="print-sheet" role="document" aria-hidden="true">
      <header className="print-head">
        <div>
          <h1>{HOSPITAL.name}</h1>
          <p>{HOSPITAL.contact.address}</p>
          <p>
            24/7 emergency {HOSPITAL.contact.emergency} · {HOSPITAL.contact.helpdesk}
          </p>
        </div>
        <div className="print-stamp">
          <strong>{doc.kind === "bill" ? "BILL" : "VISIT SUMMARY"}</strong>
          <span>{formatDate(new Date().toISOString().slice(0, 10))}</span>
        </div>
      </header>

      <section className="print-patient">
        <div>
          <span>Patient</span>
          <strong>{doc.patientName}</strong>
        </div>
        <div>
          <span>Patient ID</span>
          <strong>#{doc.patientId}</strong>
        </div>
      </section>

      {doc.kind === "bill" ? (
        <>
          <div className="print-row-head">
            <span>
              {doc.bill.bill_type} bill · #{doc.bill.bill_id}
            </span>
            <span>Raised {formatDate(doc.bill.bill_date)}</span>
            <span className={`print-status ${String(doc.bill.payment_status).toLowerCase()}`}>
              {doc.bill.payment_status}
            </span>
          </div>
          <table className="print-table">
            <thead>
              <tr>
                <th>Description</th>
                <th className="right">Qty</th>
                <th className="right">Unit</th>
                <th className="right">Amount</th>
              </tr>
            </thead>
            <tbody>
              {doc.items.length === 0 ? (
                <tr>
                  <td colSpan={4}>Consultation and room charges.</td>
                </tr>
              ) : (
                doc.items.map((i) => (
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
                <td colSpan={3} className="right">
                  Total
                </td>
                <td className="right">{money(doc.bill.total_amount)}</td>
              </tr>
            </tfoot>
          </table>
          <p className="print-note">Pay at the hospital billing counter. This copy is for the patient.</p>
        </>
      ) : (
        <>
          <div className="print-row-head">
            <span>Visit · {formatDateTime(doc.record.visitDate)}</span>
            <span>Record #{doc.record.recordId}</span>
          </div>
          <table className="print-table">
            <tbody>
              <tr>
                <th>Treating doctor</th>
                <td>
                  {doc.record.doctorName}
                  {doc.record.specialization ? ` · ${doc.record.specialization}` : ""}
                </td>
              </tr>
              {doc.record.roomNumber && (
                <tr>
                  <th>Room</th>
                  <td>{doc.record.roomNumber}</td>
                </tr>
              )}
              <tr>
                <th>Status</th>
                <td>
                  {doc.record.dischargeDate
                    ? `Discharged ${formatDate(doc.record.dischargeDate)}`
                    : "In care"}
                </td>
              </tr>
            </tbody>
          </table>

          <h2 className="print-subhead">Charges for this visit</h2>
          {doc.bills.length === 0 ? (
            <p className="print-note">No bill has been raised for this visit yet.</p>
          ) : (
            <table className="print-table">
              <thead>
                <tr>
                  <th>Bill</th>
                  <th>Raised</th>
                  <th>Status</th>
                  <th className="right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {doc.bills.map((b) => (
                  <tr key={b.bill_id}>
                    <td>
                      {b.bill_type} #{b.bill_id}
                    </td>
                    <td>{formatDate(b.bill_date)}</td>
                    <td>{b.payment_status}</td>
                    <td className="right">{money(b.total_amount)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={3} className="right">
                    Total
                  </td>
                  <td className="right">
                    {money(doc.bills.reduce((sum, b) => sum + Number(b.total_amount), 0))}
                  </td>
                </tr>
              </tfoot>
            </table>
          )}
          <p className="print-note">
            The diagnosis and prescription are end-to-end encrypted and are printed only from an unlocked record, on
            request.
          </p>
        </>
      )}

      <footer className="print-foot">
        <span>{HOSPITAL.note}</span>
        <span>Printed from the Sapthagiri patient portal.</span>
      </footer>
    </div>
  );
}

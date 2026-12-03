import { useEffect, useState } from "react";
import type { Cipher, Envelope } from "../crypto";
import { openField, unwrapRecordKey } from "../crypto";
import { formatDate } from "../api";
import { Badge, Button, Notice } from "../ui";

export interface RecordItem {
  recordId: number;
  patientId: number;
  doctorId: number;
  visitDate: string;
  dischargeDate: string | null;
  roomNumber: string | null;
  patientName: string;
  doctorName: string;
  specialization?: string | null;
  diagnosis: Cipher | null;
  prescription: Cipher | null;
  envelope: Envelope | null;
}

/**
 * Decrypts one record in the browser. If the signed-in user has no key
 * envelope for this record, the ciphertext is useless and we say so instead of
 * showing empty fields.
 */
export function RecordDetail({
  record,
  privateKey,
  onShare,
  sharing,
}: {
  record: RecordItem;
  privateKey: CryptoKey | null;
  onShare?: () => void;
  sharing?: boolean;
}) {
  const [diagnosis, setDiagnosis] = useState<string | null>(null);
  const [prescription, setPrescription] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      setBusy(true);
      setError(null);
      if (!privateKey) {
        setError("Your secure key is locked. Enter your password to unlock this record.");
        setBusy(false);
        return;
      }
      if (!record.envelope) {
        setError("No encryption key has been shared with your account for this record yet.");
        setBusy(false);
        return;
      }
      try {
        const recordKey = await unwrapRecordKey(record.envelope, privateKey);
        const [d, p] = await Promise.all([
          record.diagnosis ? openField(recordKey, record.diagnosis) : Promise.resolve(""),
          record.prescription ? openField(recordKey, record.prescription) : Promise.resolve(""),
        ]);
        if (!cancelled) {
          setDiagnosis(d);
          setPrescription(p);
        }
      } catch {
        if (!cancelled) setError("This record could not be decrypted with your key.");
      } finally {
        if (!cancelled) setBusy(false);
      }
    }
    run();
    return () => {
      cancelled = true;
    };
  }, [record, privateKey]);

  return (
    <div className="record-detail">
      <div className="record-meta">
        <div>
          <span className="muted small">Visit</span>
          <strong>{formatDate(record.visitDate)}</strong>
        </div>
        <div>
          <span className="muted small">Doctor</span>
          <strong>{record.doctorName}</strong>
        </div>
        {record.roomNumber && (
          <div>
            <span className="muted small">Room</span>
            <strong>{record.roomNumber}</strong>
          </div>
        )}
        <div>
          <span className="muted small">Status</span>
          {record.dischargeDate ? (
            <Badge tone="paid">Discharged {formatDate(record.dischargeDate)}</Badge>
          ) : (
            <Badge tone="scheduled">In care</Badge>
          )}
        </div>
      </div>

      {busy ? (
        <div className="decrypt-anim">
          <span className="key-spin" /> Unsealing with your private key…
        </div>
      ) : error ? (
        <div className="locked-note">
          <Notice kind="info">
            <strong>Encrypted</strong>
            <p>{error}</p>
            {onShare && (
              <Button variant="primary" onClick={onShare} disabled={sharing}>
                {sharing ? "Sharing…" : "Share key with patient"}
              </Button>
            )}
          </Notice>
        </div>
      ) : (
        <>
          <section className="sealed-block">
            <h4>Diagnosis</h4>
            <p>{diagnosis?.trim() || "No diagnosis recorded."}</p>
          </section>
          <section className="sealed-block">
            <h4>Prescription</h4>
            <p>{prescription?.trim() || "No prescription recorded."}</p>
          </section>
          <p className="e2e-note">
            <span className="lock-dot" /> Decrypted locally. The server only ever stored ciphertext.
          </p>
        </>
      )}
    </div>
  );
}

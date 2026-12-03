import { createContext, useCallback, useContext, useRef, useState } from "react";
import type { ReactNode } from "react";

type Tone = "ok" | "error" | "info";

interface ToastItem {
  id: number;
  title: string;
  message?: string;
  tone: Tone;
  leaving?: boolean;
}

interface ToastApi {
  push: (t: { title: string; message?: string; tone?: Tone }) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

/** Small, non-blocking confirmations for actions that change hospital data. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const remove = useCallback((id: number) => {
    setItems((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    window.setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 220);
  }, []);

  const push = useCallback(
    ({ title, message, tone = "ok" }: { title: string; message?: string; tone?: Tone }) => {
      const id = nextId.current++;
      setItems((prev) => [...prev.slice(-3), { id, title, message, tone }]);
      window.setTimeout(() => remove(id), 4600);
    },
    [remove],
  );

  return (
    <ToastContext.Provider value={{ push }}>
      {children}
      <div className="toast-wrap" aria-live="polite">
        {items.map((t) => (
          <div key={t.id} className={`toast ${t.tone} ${t.leaving ? "leaving" : ""}`} role="status">
            <span className="toast-icon">{t.tone === "ok" ? "✓" : t.tone === "error" ? "!" : "i"}</span>
            <div className="toast-body">
              <strong>{t.title}</strong>
              {t.message && <span>{t.message}</span>}
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) return { push: () => undefined };
  return ctx;
}

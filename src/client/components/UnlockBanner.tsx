import { useState } from "react";
import { useSession } from "../session";
import { Button, TextInput } from "../ui";

/**
 * Shown when the user is signed in but their E2E identity is still sealed.
 * The password never leaves the browser: it only derives the unwrapping key.
 */
export function UnlockBanner() {
  const { needsUnlock, unlock } = useSession();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!needsUnlock) return null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await unlock(password);
      setPassword("");
    } catch {
      setError("That password could not unlock your key.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="unlock-bar" onSubmit={submit}>
      <div className="unlock-text">
        <strong>Your secure key is locked</strong>
        <span className="muted small">Enter your password to read encrypted records on this device.</span>
      </div>
      <div className="unlock-controls">
        <TextInput
          type="password"
          placeholder="Password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
        />
        <Button variant="primary" type="submit" disabled={busy || !password}>
          {busy ? "Unlocking…" : "Unlock"}
        </Button>
      </div>
      {error && <span className="unlock-error">{error}</span>}
    </form>
  );
}

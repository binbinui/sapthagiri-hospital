import { useState } from "react";
import { useSession } from "../session";
import { ApiError } from "../api";
import { Button, Field, Notice, TextInput } from "../ui";

export function Login() {
  const { login, notice, returnTo } = useSession();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Set when the password was right but another device holds the only login. */
  const [blocked, setBlocked] = useState<{ since: string | null } | null>(null);
  const [busy, setBusy] = useState(false);

  async function attempt(takeover: boolean) {
    setBusy(true);
    setError(null);
    try {
      const user = await login(username.trim(), password, { takeover });
      // If an expiry sent them here, reopen the page they were working on.
      const area = user.role === "patient" ? "#/portal" : "#/staff";
      const backTo = returnTo && returnTo.startsWith(area) ? returnTo : null;
      window.location.hash = backTo ?? area;
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        // The credentials checked out; offer to end the other login right here
        // instead of sending the person to an administrator.
        setBlocked({ since: (err.data?.signedInSince as string | undefined) ?? null });
        setError(null);
      } else {
        setError((err as Error).message);
      }
      setBusy(false);
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    void attempt(false);
  }

  return (
    <div className="login-page">
      <div className="login-hero">
        <span className="blob a" />
        <span className="blob b" />
        <span className="blob c" />

        <div className="brand-lg">
          <div className="brand-mark">✚</div>
          <div>
            <h1>Sapthagiri Super Speciality Hospital</h1>
            <p>Where excellence meets compassionate care</p>
          </div>
        </div>

        <div className="hero-chips">
          <span>1,700+ beds</span>
          <span>800+ doctors</span>
          <span>2,700+ staff</span>
          <span>Since 2005</span>
          <span>Free consultations</span>
        </div>

        <ul className="hero-points">
          <li>
            <strong>End-to-end encrypted records</strong>
            Diagnoses and prescriptions are sealed inside the doctor's browser. Only the patient and their treating
            doctor hold the keys — not even administrators can read them.
          </li>
          <li>
            <strong>One hospital, six roles</strong>
            Admin, doctors, nursing, front desk and pharmacy each get their own workspace, scoped at the API across
            General Medicine, General Surgery, Orthopaedics, OBG and Paediatrics.
          </li>
          <li>
            <strong>Dispensing bills itself</strong>
            Every medicine issued moves stock and lands on the patient's bill in the same transaction.
          </li>
        </ul>

        <p className="hero-foot">
          24/7 emergency +91 88844 39132 · helpdesk@simsrc.edu.in · Hesarghatta Road, Bengaluru · The patient portal
          installs to a phone straight from this page.
        </p>

        <p className="hero-foot">
          <a href="https://files.catbox.moe/nisguv.apk" download>
            Download the Android app (version 1.1.0, 11 MB)
          </a>{" "}
          — signed release build, installs with one tap on Android.
        </p>
      </div>

      <div className="login-panel">
        <form onSubmit={submit} className="login-form">
          <h2>Sign in</h2>
          <p className="muted small">Use your hospital or patient portal account.</p>

          {notice && <Notice kind="info">{notice}</Notice>}
          {error && <Notice kind="error">{error}</Notice>}

          <Field
            label="Mobile, email or username"
            hint="One login per person — and one signed-in device at a time. A closed browser frees itself after 15 minutes idle."
          >
            <TextInput
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                setBlocked(null);
              }}
              autoComplete="username"
              placeholder="e.g. 9845012301 or dr.rao"
              required
            />
          </Field>

          <Field label="Password" hint="Your password also unlocks your encryption key on this device.">
            <div className="pw-wrap">
              <TextInput
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setBlocked(null);
                }}
                autoComplete="current-password"
                placeholder="••••••••"
                style={{ paddingRight: 66 }}
                required
              />
              <button
                type="button"
                className="pw-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </Field>

          <Button variant="primary" type="submit" disabled={busy} className="block">
            {busy ? "Signing in…" : "Sign in"}
          </Button>

          {blocked && (
            <Notice kind="info">
              <strong>Already signed in on another device</strong>
              <p>
                {blocked.since
                  ? `That session started ${new Date(blocked.since.replace(" ", "T")).toLocaleString()}. `
                  : "Another session is still live. "}
                Your password was correct, so you can end it here and continue on this device. The other device is
                signed out immediately.
              </p>
              <Button
                variant="danger"
                type="button"
                disabled={busy}
                onClick={() => void attempt(true)}
              >
                Sign out that device and continue
              </Button>
            </Notice>
          )}

          <p className="muted small">
            Prefer not to end it yourself? Sign out on the other device, wait 15 minutes for it to go idle, or ask an
            administrator to release it from Administration → Signed in.
          </p>
        </form>

        <div className="demo-box">
          <span className="muted small">Accounts</span>
          <p className="muted small">
            Sign in with the account your hospital administrator created. Your role decides where you land — admin,
            doctors, nursing, front desk and pharmacy open the hospital workspace, patients open the portal.
          </p>
          <p className="muted small">
            Demo built around the hospital's public profile (figures, departments, contact). All patient records,
            bills and appointments here are synthetic.
          </p>
        </div>
      </div>
    </div>
  );
}

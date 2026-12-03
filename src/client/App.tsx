import { useEffect, useState } from "react";
import { useSession } from "./session";
import { Login } from "./pages/Login";
import { NAV, StaffLayout } from "./pages/staff/StaffLayout";
import { Dashboard } from "./pages/staff/Dashboard";
import { Patients } from "./pages/staff/Patients";
import { Appointments } from "./pages/staff/Appointments";
import { Records } from "./pages/staff/Records";
import { Pharmacy } from "./pages/staff/Pharmacy";
import { Billing } from "./pages/staff/Billing";
import { Admin } from "./pages/staff/Admin";
import { PORTAL_TABS, Portal } from "./pages/portal/Portal";
import { Assistant } from "./assistant/Assistant";

export function App() {
  const { user, ready } = useSession();
  const [route, setRoute] = useState(() => window.location.hash || "#/");

  useEffect(() => {
    const onHash = () => setRoute(window.location.hash || "#/");
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const parts = route.replace(/^#\/?/, "").split("/").filter(Boolean);
  const area = parts[0] ?? "";
  const sub = parts[1] ?? "";

  // Keep the address bar honest about which part of the app is open. This reads
  // the live hash rather than the `route` state so that a page restored right
  // after sign-in is not overwritten in the frame before `hashchange` arrives.
  useEffect(() => {
    if (!ready) return;
    const here = window.location.hash || "#/";
    const hereArea = here.replace(/^#\/?/, "").split("/")[0] ?? "";
    if (!user) {
      if (here !== "#/login") window.location.hash = "#/login";
      return;
    }
    if (user.role === "patient" && hereArea !== "portal") {
      window.location.hash = "#/portal/home";
    }
    if (user.role !== "patient" && hereArea !== "staff") {
      window.location.hash = "#/staff/dashboard";
    }
  }, [ready, user, route]);

  if (!ready) {
    return <div className="boot">Loading Sapthagiri Hospital…</div>;
  }

  if (!user) return <Login />;

  if (user.role === "patient") {
    const tab = PORTAL_TABS.some((t) => t.key === sub) ? sub : "home";
    return (
      <>
        <Portal tab={tab} onNavigate={(key) => (window.location.hash = `#/portal/${key}`)} />
        <Assistant role="patient" base="#/portal" allowed={PORTAL_TABS.map((t) => t.key)} />
      </>
    );
  }

  const allowed = NAV.filter((item) => item.roles.includes(user.role));
  const page = allowed.some((item) => item.key === sub) ? sub : "dashboard";
  const navigate = (key: string) => {
    window.location.hash = `#/staff/${key}`;
  };

  return (
    <>
      <StaffLayout active={page} onNavigate={navigate}>
        {page === "dashboard" && <Dashboard onNavigate={navigate} />}
        {page === "patients" && <Patients />}
        {page === "appointments" && <Appointments />}
        {page === "records" && <Records />}
        {page === "pharmacy" && <Pharmacy />}
        {page === "billing" && <Billing />}
        {page === "admin" && <Admin />}
      </StaffLayout>
      <Assistant role={user.role} base="#/staff" allowed={allowed.map((item) => item.key)} />
    </>
  );
}

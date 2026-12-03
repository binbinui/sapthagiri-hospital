import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useSession } from "../../session";
import type { Role } from "../../session";
import { Avatar, Icon } from "../../ui";

export interface NavItem {
  key: string;
  label: string;
  icon: string;
  roles: Role[];
}

export const NAV: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: "grid", roles: ["admin", "doctor", "nurse", "receptionist", "pharmacist"] },
  { key: "patients", label: "Patients", icon: "users", roles: ["admin", "doctor", "nurse", "receptionist"] },
  { key: "appointments", label: "Appointments", icon: "calendar", roles: ["admin", "doctor", "nurse", "receptionist"] },
  { key: "records", label: "Medical records", icon: "file", roles: ["admin", "doctor", "nurse", "receptionist"] },
  { key: "pharmacy", label: "Pharmacy", icon: "pill", roles: ["admin", "pharmacist", "doctor"] },
  { key: "billing", label: "Billing", icon: "receipt", roles: ["admin", "receptionist", "pharmacist", "doctor", "nurse"] },
  { key: "admin", label: "Administration", icon: "shield", roles: ["admin"] },
];

export function StaffLayout({
  active,
  onNavigate,
  children,
}: {
  active: string;
  onNavigate: (key: string) => void;
  children: ReactNode;
}) {
  const { user, logout, privateKey, lock } = useSession();
  const items = NAV.filter((item) => user && item.roles.includes(user.role));
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 20_000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">✚</div>
          <div className="brand-text">
            <strong>Sapthagiri</strong>
            <span>Super Speciality Hospital</span>
          </div>
        </div>
        <nav className="nav">
          {items.map((item) => (
            <button
              key={item.key}
              className={`nav-item ${active === item.key ? "active" : ""}`}
              onClick={() => onNavigate(item.key)}
            >
              <Icon name={item.icon} />
              <span>{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebar-foot">
          <div className="user-chip">
            <Avatar name={user?.fullName} />
            <div>
              <strong title={user?.fullName}>{user?.fullName}</strong>
              <span className="muted small" style={{ textTransform: "capitalize" }}>
                {user?.role}
              </span>
            </div>
          </div>
          <div className="sidebar-actions">
            {privateKey ? (
              <button className="link-btn" onClick={lock}>
                <Icon name="lock" size={14} /> Lock keys
              </button>
            ) : null}
            <button className="link-btn" onClick={logout}>
              <Icon name="logout" size={14} /> Sign out
            </button>
          </div>
        </div>
      </aside>
      <main className="main">
        <header className="topbar">
          <div className="crumbs">
            <span className="muted">{items.find((i) => i.key === active)?.label ?? "Workspace"}</span>
          </div>
          <div className="topbar-right">
            <span className="clock">
              {now.toLocaleDateString(undefined, { weekday: "short", day: "2-digit", month: "short" })} ·{" "}
              {now.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" })}
            </span>
            <span className={`key-state ${privateKey ? "ok" : "locked"}`}>
              {privateKey ? "Keys unlocked" : "Keys locked"}
            </span>
          </div>
        </header>
        <div className="page">{children}</div>
      </main>
    </div>
  );
}

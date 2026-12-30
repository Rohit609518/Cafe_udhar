import { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  BuildingIcon,
  ChartIcon,
  CloseIcon,
  CupIcon,
  DashboardIcon,
  LogoutIcon,
  MenuIcon,
  PlusIcon,
  TeaIcon,
  WalletIcon,
} from "./Icons";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard", icon: DashboardIcon, end: true },
  { to: "/companies", label: "Companies", icon: BuildingIcon },
  { to: "/entries", label: "Tea & Coffee", icon: TeaIcon },
  { to: "/payments", label: "Payments", icon: WalletIcon },
  { to: "/reports", label: "Reports", icon: ChartIcon },
];

const Layout = ({ children }) => {
  const { admin, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleLogout = async () => {
    await logout();
    toast.success("Logged out safely.");
    navigate("/login", { replace: true });
  };

  const currentTitle = (() => {
    if (location.pathname === "/") return "Dashboard";
    if (location.pathname.startsWith("/companies/")) return "Company Ledger";
    if (location.pathname.startsWith("/companies")) return "Companies";
    if (location.pathname.startsWith("/entries")) return "Tea & Coffee Entries";
    if (location.pathname.startsWith("/payments")) return "Payments & Udhaar";
    if (location.pathname.startsWith("/reports")) return "Monthly Reports";
    return "My Cafe Ledger";
  })();

  const adminInitials = (admin?.name || "A")
    .split(" ")
    .map((s) => s[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="app-shell">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="sidebar-backdrop no-print"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside className={`sidebar no-print ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <div className="brand-mark">
            <CupIcon size={22} />
          </div>
          <div className="brand-text">
            <strong>My Cafe Ledger</strong>
            <span>Udhaar Manager</span>
          </div>
          <button
            type="button"
            className="sidebar-close icon-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation menu"
          >
            <CloseIcon size={20} />
          </button>
        </div>

        <button
          type="button"
          className="sidebar-quick-add"
          onClick={() => {
            setSidebarOpen(false);
            navigate("/entries");
          }}
        >
          <PlusIcon size={18} />
          <span>Add Tea / Coffee</span>
        </button>

        <nav className="sidebar-nav" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: IconComponent, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link ${isActive ? "active" : ""}`}
              onClick={() => setSidebarOpen(false)}
            >
              <IconComponent size={19} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="admin-chip">
            <div className="admin-avatar">{adminInitials}</div>
            <div className="admin-meta">
              <strong>{admin?.name || "Admin"}</strong>
              <span title={admin?.email}>{admin?.email || "admin@cafe.local"}</span>
            </div>
          </div>
          <button type="button" className="btn-logout" onClick={handleLogout}>
            <LogoutIcon size={17} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="main-wrapper">
        <header className="topbar no-print">
          <div className="topbar-left">
            <button
              type="button"
              className="menu-toggle icon-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
            >
              <MenuIcon size={22} />
            </button>
            <div className="topbar-title-group">
              <h1 className="topbar-title">{currentTitle}</h1>
            </div>
          </div>

          <div className="topbar-right">
            <button
              type="button"
              className="btn btn-primary btn-sm hide-mobile"
              onClick={() => navigate("/entries")}
            >
              <PlusIcon size={16} />
              <span>Add Entry</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm hide-mobile"
              onClick={() => navigate("/payments")}
            >
              <WalletIcon size={16} />
              <span>Payment</span>
            </button>
            <button
              type="button"
              className="btn btn-secondary btn-sm hide-mobile"
              onClick={handleLogout}
              title="Sign out of My Cafe Ledger"
            >
              <LogoutIcon size={16} />
              <span>Logout</span>
            </button>
            <button
              type="button"
              className="icon-btn show-mobile-only"
              onClick={handleLogout}
              aria-label="Logout"
              title="Logout"
            >
              <LogoutIcon size={19} />
            </button>
          </div>
        </header>

        <main className="page-content">{children}</main>

        {/* Mobile Bottom Navigation */}
        <nav className="mobile-bottom-nav no-print" aria-label="Mobile navigation">
          {NAV_ITEMS.map(({ to, label, icon: IconComponent, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                `bottom-nav-link ${isActive ? "active" : ""}`
              }
            >
              <IconComponent size={20} />
              <span>{label === "Tea & Coffee" ? "Entries" : label}</span>
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  );
};

export default Layout;

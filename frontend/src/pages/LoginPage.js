import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  CheckCircleIcon,
  CupIcon,
  EyeIcon,
  EyeOffIcon,
} from "../components/Icons";
import { ButtonSpinner } from "../components/LoadingSpinner";

const LoginPage = () => {
  const { isAuthenticated, login, registerAdmin } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || "/";

  const [checkingSetup, setCheckingSetup] = useState(true);
  const [adminExists, setAdminExists] = useState(true);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [setupCheckFailed, setSetupCheckFailed] = useState(false);

  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  useEffect(() => {
    if (isAuthenticated) {
      navigate(redirectTo, { replace: true });
    }
  }, [isAuthenticated, navigate, redirectTo]);

  const checkStatus = async () => {
    setCheckingSetup(true);
    try {
      const { data } = await api.get("/auth/setup-status");
      if (!data || typeof data !== "object" || typeof data.adminExists !== "boolean") {
        throw new Error("Invalid API response");
      }
      setAdminExists(data.adminExists);
      setSetupCheckFailed(false);
    } catch {
      setSetupCheckFailed(true);
      setAdminExists(true);
    } finally {
      setCheckingSetup(false);
    }
  };

  useEffect(() => {
    checkStatus();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    const email = form.email.trim().toLowerCase();
    if (!email || !form.password) {
      setError("Please enter your email and password.");
      return;
    }

    if (!adminExists) {
      if (!form.name.trim() || form.name.trim().length < 2) {
        setError("Please enter the admin name (at least 2 characters).");
        return;
      }
      if (form.password.length < 8) {
        setError("Password must be at least 8 characters long.");
        return;
      }
      if (form.password !== form.confirmPassword) {
        setError("Passwords do not match.");
        return;
      }
    }

    setSubmitting(true);
    try {
      if (adminExists) {
        await login(email, form.password);
        toast.success("Welcome back to My Cafe Ledger!");
      } else {
        await registerAdmin(form.name.trim(), email, form.password);
        toast.success("Admin account created! Your cafe ledger is ready.");
      }
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div className="auth-hero-brand">
          <div className="hero-logo-box">
            <CupIcon size={28} />
          </div>
          <div>
            <h2>My Cafe Ledger</h2>
            <span>Cafe Udhaar Management</span>
          </div>
        </div>

        <div className="auth-hero-copy">
          <h1>Track every cup, bill &amp; udhaar with total clarity.</h1>
          <p>
            Manage office accounts, daily tea &amp; coffee entries, partial
            payments, and printable monthly statements — synced permanently in
            MongoDB Atlas across mobile and desktop.
          </p>

          <ul className="auth-features">
            <li>
              <CheckCircleIcon size={18} />
              <span>Automatic price-locked Tea &amp; Coffee billing</span>
            </li>
            <li>
              <CheckCircleIcon size={18} />
              <span>Real-time company udhaar &amp; overpayment guard</span>
            </li>
            <li>
              <CheckCircleIcon size={18} />
              <span>Monthly CSV/Excel reports &amp; printable statements</span>
            </li>
          </ul>
        </div>

        <div className="auth-hero-footer">
          Secured with JWT authentication &amp; bcryptjs password hashing.
        </div>
      </section>

      <section className="auth-form-side">
        <div className="auth-card">
          <div className="auth-mobile-brand">
            <div className="brand-mark">
              <CupIcon size={22} />
            </div>
            <strong>My Cafe Ledger</strong>
          </div>

          <div className="auth-card-header">
            <span className="auth-badge">
              {checkingSetup
                ? "Checking Setup..."
                : adminExists
                ? "Admin Login"
                : "One-Time Setup"}
            </span>
            <h2>
              {adminExists
                ? "Sign in to your ledger"
                : "Create your admin account"}
            </h2>
            <p>
              {adminExists
                ? "Enter your administrator credentials to access the dashboard."
                : "No admin account exists yet. Set up the single administrator account to lock down your ledger."}
            </p>
          </div>

          {setupCheckFailed && (
            <div className="alert alert-warning" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
              <span>
                Cannot reach the backend API. Set <code>VITE_API_URL</code> on Vercel (or start the local backend).
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                onClick={checkStatus}
                disabled={checkingSetup}
              >
                Retry
              </button>
            </div>
          )}

          {error && <div className="alert alert-error">{error}</div>}

          {checkingSetup ? (
            <div className="auth-checking">
              <ButtonSpinner /> Checking system setup status...
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="auth-form">
              {!adminExists && (
                <div className="form-group">
                  <label htmlFor="auth-name">Admin Name</label>
                  <input
                    id="auth-name"
                    type="text"
                    placeholder="e.g., Cafe Owner"
                    value={form.name}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, name: e.target.value }))
                    }
                    required
                    autoFocus
                  />
                </div>
              )}

              <div className="form-group">
                <label htmlFor="auth-email">Email Address</label>
                <input
                  id="auth-email"
                  type="email"
                  placeholder="admin@mycafe.com"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, email: e.target.value }))
                  }
                  required
                  autoFocus={adminExists}
                />
              </div>

              <div className="form-group">
                <label htmlFor="auth-password">Password</label>
                <div className="password-field">
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    placeholder={
                      adminExists
                        ? "Enter your password"
                        : "Minimum 8 characters"
                    }
                    autoComplete={adminExists ? "current-password" : "new-password"}
                    value={form.password}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, password: e.target.value }))
                    }
                    required
                  />
                  <button
                    type="button"
                    className="password-toggle"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                  >
                    {showPassword ? <EyeOffIcon size={18} /> : <EyeIcon size={18} />}
                  </button>
                </div>
              </div>

              {!adminExists && (
                <div className="form-group">
                  <label htmlFor="auth-confirm">Confirm Password</label>
                  <input
                    id="auth-confirm"
                    type={showPassword ? "text" : "password"}
                    placeholder="Re-enter password"
                    autoComplete="new-password"
                    value={form.confirmPassword}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, confirmPassword: e.target.value }))
                    }
                    required
                  />
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-block btn-lg"
                disabled={submitting}
              >
                {submitting && <ButtonSpinner />}
                {adminExists ? "Login" : "Create Admin & Login"}
              </button>

              {adminExists && (
                <p
                  style={{
                    marginTop: "6px",
                    fontSize: "12px",
                    color: "var(--text-muted)",
                    textAlign: "center",
                  }}
                >
                  Forgot password? Delete the document in MongoDB&apos;s{" "}
                  <code>admins</code> collection to create a fresh login.
                </p>
              )}
            </form>
          )}
        </div>
      </section>
    </div>
  );
};

export default LoginPage;

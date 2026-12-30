import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";
import { formatCurrency, formatDate, formatNumber } from "../services/format";
import {
  AlertIcon,
  BuildingIcon,
  CheckCircleIcon,
  CupIcon,
  PlusIcon,
  RefreshIcon,
  RupeeIcon,
  TeaIcon,
  TrashIcon,
  WalletIcon,
} from "../components/Icons";
import { ButtonSpinner, PageLoader } from "../components/LoadingSpinner";
import SalesChart from "../components/SalesChart";
import CompanyFormModal from "../components/CompanyFormModal";
import EntryFormModal from "../components/EntryFormModal";
import PaymentFormModal from "../components/PaymentFormModal";

const DashboardPage = () => {
  const navigate = useNavigate();
  const toast = useToast();

  const [data, setData] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [showCompanyModal, setShowCompanyModal] = useState(false);
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState("");
  const [clearingAll, setClearingAll] = useState(false);

  const handleClearAllData = async () => {
    if (clearConfirmText.trim().toUpperCase() !== "CLEAR ALL") return;
    setClearingAll(true);
    try {
      const res = await api.delete("/reports/clear-all", {
        data: { confirmText: "CLEAR ALL" },
      });
      toast.success(res.data.message || "All data cleared successfully.");
      setShowClearModal(false);
      setClearConfirmText("");
      loadDashboard(true);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setClearingAll(false);
    }
  };

  const loadDashboard = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError("");

    try {
      const [dashRes, compRes] = await Promise.all([
        api.get("/reports/dashboard"),
        api.get("/companies"),
      ]);
      setData(dashRes.data.data);
      setCompanies(compRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(false);
  }, [loadDashboard]);

  if (loading) return <PageLoader message="Loading your cafe dashboard..." />;

  if (error) {
    return (
      <div className="card empty-state">
        <AlertIcon size={32} />
        <h3>Unable to load dashboard</h3>
        <p>{error}</p>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => loadDashboard(false)}
        >
          Retry
        </button>
      </div>
    );
  }

  const cards = data?.cards || {};
  const quick = data?.quickStats || { today: {}, thisMonth: {} };
  const methods = data?.paymentMethods || { Cash: 0, UPI: 0, Bank: 0 };
  const totalMethodAmt = Math.max(
    1,
    (methods.Cash || 0) + (methods.UPI || 0) + (methods.Bank || 0)
  );
  const totalBeverageSales = Math.max(
    1,
    (cards.totalTeaSales || 0) + (cards.totalCoffeeSales || 0)
  );
  const teaPct = Math.round(((cards.totalTeaSales || 0) / totalBeverageSales) * 100);
  const coffeePct = cards.totalCoffeeSales > 0 ? 100 - teaPct : 0;

  return (
    <div className="page-stack">
      {/* Header & Quick Actions */}
      <div className="page-header-row">
        <div>
          <h2 className="page-heading">Cafe Overview</h2>
          <p className="page-subheading">
            Live summary of companies, daily cups, bills, payments, and pending udhaar.
          </p>
        </div>
        <div className="action-btn-group">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => loadDashboard(true)}
            disabled={refreshing}
          >
            <RefreshIcon size={16} />
            <span>{refreshing ? "Refreshing..." : "Refresh"}</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowCompanyModal(true)}
          >
            <BuildingIcon size={16} />
            <span>+ Company</span>
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setShowEntryModal(true)}
          >
            <PlusIcon size={16} />
            <span>Add Entry</span>
          </button>
          <button
            type="button"
            className="btn btn-success btn-sm"
            onClick={() => setShowPaymentModal(true)}
          >
            <WalletIcon size={16} />
            <span>Add Payment</span>
          </button>
          <button
            type="button"
            className="btn btn-danger btn-sm"
            onClick={() => {
              setClearConfirmText("");
              setShowClearModal(true);
            }}
          >
            <TrashIcon size={16} />
            <span>Clear All Data</span>
          </button>
        </div>
      </div>

      {/* Quick Today / This Month Strip */}
      <div className="snapshot-strip">
        <div className="snapshot-item">
          <span className="snapshot-label">Today&apos;s Cups</span>
          <strong>
            {formatNumber((quick.today?.teaCups || 0) + (quick.today?.coffeeCups || 0))} cups
          </strong>
          <small>
            {quick.today?.teaCups || 0} tea • {quick.today?.coffeeCups || 0} coffee
          </small>
        </div>
        <div className="snapshot-divider" />
        <div className="snapshot-item">
          <span className="snapshot-label">Today&apos;s Sales</span>
          <strong>{formatCurrency(quick.today?.sales || 0)}</strong>
          <small>Auto-calculated from cup rates</small>
        </div>
        <div className="snapshot-divider" />
        <div className="snapshot-item">
          <span className="snapshot-label">This Month Sales</span>
          <strong>{formatCurrency(quick.thisMonth?.sales || 0)}</strong>
          <small>
            {quick.thisMonth?.teaCups || 0} tea • {quick.thisMonth?.coffeeCups || 0} coffee
          </small>
        </div>
        <div className="snapshot-divider" />
        <div className="snapshot-item">
          <span className="snapshot-label">This Month Collected</span>
          <strong className="text-success">
            {formatCurrency(quick.thisMonth?.payments || 0)}
          </strong>
          <small>Cash, UPI &amp; Bank combined</small>
        </div>
      </div>

      {/* 6 Primary KPI Cards */}
      <div className="kpi-grid">
        <div className="kpi-card">
          <div className="kpi-icon-wrap kpi-brown">
            <BuildingIcon size={22} />
          </div>
          <div className="kpi-body">
            <span className="kpi-label">Total Companies</span>
            <strong className="kpi-value">{formatNumber(cards.totalCompanies)}</strong>
            <span className="kpi-sub">
              {formatNumber(cards.activeCompanies)} active accounts
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap kpi-amber">
            <TeaIcon size={22} />
          </div>
          <div className="kpi-body">
            <span className="kpi-label">Total Tea Cups</span>
            <strong className="kpi-value">{formatNumber(cards.totalTeaCups)}</strong>
            <span className="kpi-sub">
              {formatCurrency(cards.totalTeaSales)} tea sales
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap kpi-roast">
            <CupIcon size={22} />
          </div>
          <div className="kpi-body">
            <span className="kpi-label">Total Coffee Cups</span>
            <strong className="kpi-value">{formatNumber(cards.totalCoffeeCups)}</strong>
            <span className="kpi-sub">
              {formatCurrency(cards.totalCoffeeSales)} coffee sales
            </span>
          </div>
        </div>

        <div className="kpi-card">
          <div className="kpi-icon-wrap kpi-espresso">
            <RupeeIcon size={22} />
          </div>
          <div className="kpi-body">
            <span className="kpi-label">Total Sales</span>
            <strong className="kpi-value">{formatCurrency(cards.totalSales)}</strong>
            <span className="kpi-sub">All-time billed amount</span>
          </div>
        </div>

        <div className="kpi-card kpi-card-green">
          <div className="kpi-icon-wrap kpi-green">
            <CheckCircleIcon size={22} />
          </div>
          <div className="kpi-body">
            <span className="kpi-label">Payments Received</span>
            <strong className="kpi-value text-success">
              {formatCurrency(cards.totalPayments)}
            </strong>
            <span className="kpi-sub">Total collected amount</span>
          </div>
        </div>

        <div className="kpi-card kpi-card-red">
          <div className="kpi-icon-wrap kpi-red">
            <AlertIcon size={22} />
          </div>
          <div className="kpi-body">
            <span className="kpi-label">Pending Udhaar</span>
            <strong
              className={`kpi-value ${
                cards.totalPendingUdhaar > 0 ? "text-danger" : "text-success"
              }`}
            >
              {formatCurrency(cards.totalPendingUdhaar)}
            </strong>
            <span className="kpi-sub">
              {cards.totalPendingUdhaar > 0
                ? "Outstanding across companies"
                : "All dues settled!"}
            </span>
          </div>
        </div>
      </div>

      {/* Chart + Breakdown Row */}
      <div className="dashboard-grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Monthly Sales vs Payments</h3>
              <p className="card-subtitle">Last 6 months billing and collections</p>
            </div>
            <Link to="/reports" className="text-link">
              View Reports →
            </Link>
          </div>
          <SalesChart
            data={data?.monthlySalesChart || []}
            primaryKey="sales"
            secondaryKey="payments"
            primaryLabel="Total Sales"
            secondaryLabel="Payments Received"
          />
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <h3>Sales &amp; Collection Mix</h3>
              <p className="card-subtitle">Tea vs Coffee and payment modes</p>
            </div>
          </div>

          <div className="breakdown-section">
            <div className="breakdown-title-row">
              <span>Tea vs Coffee Revenue</span>
              <strong>{formatCurrency(cards.totalSales)}</strong>
            </div>
            <div className="split-bar">
              <div
                className="split-bar-tea"
                style={{ width: `${cards.totalSales > 0 ? teaPct : 50}%` }}
                title={`Tea: ${teaPct}%`}
              />
              <div
                className="split-bar-coffee"
                style={{ width: `${cards.totalSales > 0 ? coffeePct : 50}%` }}
                title={`Coffee: ${coffeePct}%`}
              />
            </div>
            <div className="split-legend">
              <span>
                <i className="dot-tea" /> Tea: {formatCurrency(cards.totalTeaSales)} ({teaPct}%)
              </span>
              <span>
                <i className="dot-coffee" /> Coffee: {formatCurrency(cards.totalCoffeeSales)} ({coffeePct}%)
              </span>
            </div>
          </div>

          <div className="breakdown-divider" />

          <div className="breakdown-section">
            <div className="breakdown-title-row">
              <span>Payment Methods</span>
              <strong>{formatCurrency(cards.totalPayments)}</strong>
            </div>

            {["UPI", "Cash", "Bank"].map((method) => {
              const amt = methods[method] || 0;
              const pct = cards.totalPayments > 0 ? Math.round((amt / totalMethodAmt) * 100) : 0;
              return (
                <div key={method} className="method-meter">
                  <div className="method-meter-top">
                    <span>{method}</span>
                    <span>
                      <strong>{formatCurrency(amt)}</strong> <small>({pct}%)</small>
                    </span>
                  </div>
                  <div className="meter-track">
                    <div
                      className={`meter-fill meter-${method.toLowerCase()}`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Company-wise Summary Table */}
      <div className="card">
        <div className="card-header">
          <div>
            <h3>Company-wise Udhaar Summary</h3>
            <p className="card-subtitle">Sorted by highest pending balance</p>
          </div>
          <Link to="/companies" className="text-link">
            Manage Companies →
          </Link>
        </div>

        {(data?.companySummary || []).length === 0 ? (
          <div className="empty-inline">
            <p>No companies added yet. Start by adding your first corporate client.</p>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => setShowCompanyModal(true)}
            >
              <PlusIcon size={16} />
              <span>Add First Company</span>
            </button>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th className="num">Tea Cups</th>
                  <th className="num">Coffee Cups</th>
                  <th className="num">Total Sales</th>
                  <th className="num">Paid</th>
                  <th className="num">Pending Udhaar</th>
                  <th>Status</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.companySummary.slice(0, 8).map((c) => (
                  <tr key={c._id}>
                    <td>
                      <Link to={`/companies/${c._id}`} className="company-link">
                        <strong>{c.name}</strong>
                        {c.contactPerson && <small>{c.contactPerson}</small>}
                      </Link>
                    </td>
                    <td className="num">{formatNumber(c.totalTeaCups)}</td>
                    <td className="num">{formatNumber(c.totalCoffeeCups)}</td>
                    <td className="num">{formatCurrency(c.totalSales)}</td>
                    <td className="num text-success">
                      {formatCurrency(c.totalPayments)}
                    </td>
                    <td className="num">
                      <span
                        className={`amount-pill ${
                          c.pendingBalance > 0 ? "pill-danger" : "pill-success"
                        }`}
                      >
                        {formatCurrency(c.pendingBalance)}
                      </span>
                    </td>
                    <td>
                      <span className={`status-badge status-${c.status}`}>
                        {c.status}
                      </span>
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="btn btn-secondary btn-xs"
                        onClick={() => navigate(`/companies/${c._id}`)}
                      >
                        View Ledger
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Activity */}
      <div className="dashboard-grid-2">
        <div className="card">
          <div className="card-header">
            <h3>Recent Tea &amp; Coffee Entries</h3>
            <Link to="/entries" className="text-link">
              See All →
            </Link>
          </div>
          {(data?.recentEntries || []).length === 0 ? (
            <p className="muted-empty">No entries recorded yet.</p>
          ) : (
            <div className="activity-list">
              {data.recentEntries.map((e) => (
                <div key={e._id} className="activity-row">
                  <div className="activity-icon act-cup">
                    <CupIcon size={16} />
                  </div>
                  <div className="activity-main">
                    <strong>{e.company?.name || "Unknown"}</strong>
                    <span>
                      {e.teaCups} tea, {e.coffeeCups} coffee • {formatDate(e.date)}
                    </span>
                  </div>
                  <strong className="activity-amt">
                    {formatCurrency(e.totalAmount)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <div className="card-header">
            <h3>Recent Payments Received</h3>
            <Link to="/payments" className="text-link">
              See All →
            </Link>
          </div>
          {(data?.recentPayments || []).length === 0 ? (
            <p className="muted-empty">No payments recorded yet.</p>
          ) : (
            <div className="activity-list">
              {data.recentPayments.map((p) => (
                <div key={p._id} className="activity-row">
                  <div className="activity-icon act-pay">
                    <WalletIcon size={16} />
                  </div>
                  <div className="activity-main">
                    <strong>{p.company?.name || "Unknown"}</strong>
                    <span>
                      {p.method} • {formatDate(p.date)}
                    </span>
                  </div>
                  <strong className="activity-amt text-success">
                    +{formatCurrency(p.amount)}
                  </strong>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Danger Zone: Clear All Data */}
      <div
        className="card no-print"
        style={{
          borderColor: "#f0ccc8",
          background: "linear-gradient(180deg, #ffffff 0%, #fef7f6 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "16px",
          flexWrap: "wrap",
        }}
      >
        <div>
          <h3 style={{ color: "var(--red)", marginBottom: "4px" }}>
            Data Reset / Clear All Data
          </h3>
          <p className="card-subtitle">
            Permanently delete all companies, tea &amp; coffee entries, and payments from the database. Your Admin login stays safe.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-danger btn-sm"
          onClick={() => {
            setClearConfirmText("");
            setShowClearModal(true);
          }}
        >
          <TrashIcon size={16} />
          <span>Clear All Data</span>
        </button>
      </div>

      {/* Clear All Data Confirmation Modal */}
      {showClearModal && (
        <div
          className="modal-backdrop no-print"
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget && !clearingAll) {
              setShowClearModal(false);
            }
          }}
        >
          <div className="modal-card modal-sm">
            <div className="modal-header">
              <div className="confirm-title-row">
                <span className="confirm-icon-wrap confirm-danger">
                  <AlertIcon size={20} />
                </span>
                <h3>Clear All Data Permanently?</h3>
              </div>
            </div>
            <div className="modal-body" style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              <p className="confirm-message">
                This action will <strong>permanently delete</strong> all{" "}
                <strong>{cards.totalCompanies || 0} companies</strong>, every tea
                &amp; coffee entry, and every payment record. This cannot be undone!
                (Your Admin email &amp; password will stay safe.)
              </p>
              <div className="form-group">
                <label htmlFor="clear-all-confirm">
                  Type <strong>CLEAR ALL</strong> to confirm
                </label>
                <input
                  id="clear-all-confirm"
                  type="text"
                  placeholder="CLEAR ALL"
                  value={clearConfirmText}
                  onChange={(e) => setClearConfirmText(e.target.value)}
                  autoFocus
                />
              </div>
            </div>
            <div className="modal-footer">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={clearingAll}
                onClick={() => setShowClearModal(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={
                  clearingAll ||
                  clearConfirmText.trim().toUpperCase() !== "CLEAR ALL"
                }
                onClick={handleClearAllData}
              >
                {clearingAll && <ButtonSpinner />}
                Delete All Data
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Action Modals */}
      <CompanyFormModal
        open={showCompanyModal}
        onClose={() => setShowCompanyModal(false)}
        onSaved={(_saved, msg) => {
          setShowCompanyModal(false);
          toast.success(msg || "Company added!");
          loadDashboard(true);
        }}
      />

      <EntryFormModal
        open={showEntryModal}
        companies={companies}
        onClose={() => setShowEntryModal(false)}
        onSaved={(_saved, msg) => {
          setShowEntryModal(false);
          toast.success(msg || "Entry saved!");
          loadDashboard(true);
        }}
      />

      <PaymentFormModal
        open={showPaymentModal}
        companies={companies}
        onClose={() => setShowPaymentModal(false)}
        onSaved={(_saved, msg) => {
          setShowPaymentModal(false);
          toast.success(msg || "Payment recorded!");
          loadDashboard(true);
        }}
      />
    </div>
  );
};

export default DashboardPage;

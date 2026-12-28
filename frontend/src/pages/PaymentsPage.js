import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";
import {
  formatCurrency,
  formatCurrencyFull,
  formatDate,
  getTodayInputDate,
} from "../services/format";
import { SearchIcon, TrashIcon, WalletIcon } from "../components/Icons";
import { ButtonSpinner, PageLoader } from "../components/LoadingSpinner";
import DateFilterBar from "../components/DateFilterBar";
import ConfirmModal from "../components/ConfirmModal";

const METHODS = ["Cash", "UPI", "Bank"];

const PaymentsPage = () => {
  const toast = useToast();

  const [companies, setCompanies] = useState([]);
  const [payments, setPayments] = useState([]);
  const [summary, setSummary] = useState({ totalAmount: 0, byMethod: {} });
  const [loading, setLoading] = useState(true);

  // Filters
  const [filterCompany, setFilterCompany] = useState("all");
  const [filterMethod, setFilterMethod] = useState("all");
  const [dateFilter, setDateFilter] = useState("this_month");
  const [startDate, setStartDate] = useState(getTodayInputDate());
  const [endDate, setEndDate] = useState(getTodayInputDate());
  const [search, setSearch] = useState("");

  // Add payment form
  const [form, setForm] = useState({
    company: "",
    amount: "",
    date: getTodayInputDate(),
    method: "UPI",
    reference: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);
  const [overpayConfirm, setOverpayConfirm] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCompanies = useCallback(async () => {
    try {
      const { data } = await api.get("/companies");
      setCompanies(data.data || []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  }, [toast]);

  const loadPayments = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        company: filterCompany,
        filter: dateFilter,
        search: search.trim(),
        limit: 100,
      };
      if (filterMethod !== "all") params.method = filterMethod;
      if (dateFilter === "custom") {
        params.startDate = startDate;
        params.endDate = endDate;
      }
      const { data } = await api.get("/payments", { params });
      setPayments(data.data || []);
      setSummary(data.summary || { totalAmount: 0, byMethod: {} });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filterCompany, filterMethod, dateFilter, startDate, endDate, search, toast]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  useEffect(() => {
    const timer = setTimeout(() => loadPayments(), 180);
    return () => clearTimeout(timer);
  }, [loadPayments]);

  const selectedCompany = companies.find((c) => c._id === form.company);
  const selectedPending = Number(selectedCompany?.pendingBalance ?? 0);

  const submitPayment = async (confirmOverpayment = false) => {
    const amount = Number(form.amount);
    if (!form.company) {
      toast.error("Please select a company.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error("Please enter an amount greater than 0.");
      return;
    }

    setSaving(true);
    try {
      const { data } = await api.post("/payments", {
        company: form.company,
        amount,
        date: form.date,
        method: form.method,
        reference: form.reference.trim(),
        notes: form.notes.trim(),
        confirmOverpayment,
      });
      toast.success(data.message || "Payment recorded!");
      setOverpayConfirm(null);
      setForm((prev) => ({
        ...prev,
        amount: "",
        reference: "",
        notes: "",
      }));
      await Promise.all([loadCompanies(), loadPayments()]);
    } catch (err) {
      if (
        err?.response?.status === 409 &&
        err?.response?.data?.code === "OVERPAYMENT_CONFIRMATION_REQUIRED"
      ) {
        setOverpayConfirm(err.response.data);
      } else {
        toast.error(getErrorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePayment = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { data } = await api.delete(`/payments/${deleteTarget._id}`);
      toast.success(data.message);
      setDeleteTarget(null);
      await Promise.all([loadCompanies(), loadPayments()]);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const pendingCompanies = companies
    .filter((c) => c.pendingBalance > 0)
    .sort((a, b) => b.pendingBalance - a.pendingBalance);

  return (
    <div className="page-stack">
      <div className="page-header-row">
        <div>
          <h2 className="page-heading">Payments &amp; Udhaar</h2>
          <p className="page-subheading">
            Record full or partial payments and keep every company&apos;s outstanding balance updated automatically.
          </p>
        </div>
      </div>

      <div className="dashboard-grid-2 payments-top-grid">
        {/* Record Payment Form */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Record Payment Received</h3>
              <p className="card-subtitle">
                Pending Balance = Total Sales − Total Payments Received
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitPayment(false);
            }}
            className="form-grid"
          >
            <div className="form-group span-2">
              <label htmlFor="pay-company">
                Select Company <span className="req">*</span>
              </label>
              <select
                id="pay-company"
                value={form.company}
                onChange={(e) =>
                  setForm((p) => ({ ...p, company: e.target.value }))
                }
                required
              >
                <option value="">-- Choose company --</option>
                {companies.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} (Pending: {formatCurrency(c.pendingBalance)})
                  </option>
                ))}
              </select>
            </div>

            {selectedCompany && (
              <div className="balance-banner span-2">
                <div>
                  <span className="balance-label">
                    {selectedCompany.name} — Pending Udhaar
                  </span>
                  <strong
                    className={
                      selectedPending > 0 ? "text-danger" : "text-success"
                    }
                  >
                    {formatCurrencyFull(selectedPending)}
                  </strong>
                </div>
                {selectedPending > 0 && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        amount: String(selectedPending),
                      }))
                    }
                  >
                    Fill Full Due
                  </button>
                )}
              </div>
            )}

            <div className="form-group">
              <label htmlFor="pay-amount">
                Amount Received (₹) <span className="req">*</span>
              </label>
              <input
                id="pay-amount"
                type="number"
                min="0.01"
                step="0.01"
                placeholder="e.g., 500"
                value={form.amount}
                onChange={(e) =>
                  setForm((p) => ({ ...p, amount: e.target.value }))
                }
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="pay-date">
                Payment Date <span className="req">*</span>
              </label>
              <input
                id="pay-date"
                type="date"
                value={form.date}
                onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                required
              />
            </div>

            <div className="form-group span-2">
              <label>Payment Method</label>
              <div className="method-chips">
                {METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    className={`method-chip ${form.method === m ? "active" : ""}`}
                    onClick={() => setForm((p) => ({ ...p, method: m }))}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="form-group">
              <label htmlFor="pay-ref">Reference / UTR (optional)</label>
              <input
                id="pay-ref"
                type="text"
                placeholder="UPI ID / Txn Ref"
                value={form.reference}
                onChange={(e) =>
                  setForm((p) => ({ ...p, reference: e.target.value }))
                }
              />
            </div>

            <div className="form-group">
              <label htmlFor="pay-notes">Notes (optional)</label>
              <input
                id="pay-notes"
                type="text"
                placeholder="Partial settlement"
                value={form.notes}
                onChange={(e) =>
                  setForm((p) => ({ ...p, notes: e.target.value }))
                }
              />
            </div>

            <div className="span-2">
              <button
                type="submit"
                className="btn btn-success btn-block btn-lg"
                disabled={saving}
              >
                {saving ? <ButtonSpinner /> : <WalletIcon size={18} />}
                <span>Record Payment</span>
              </button>
            </div>
          </form>
        </div>

        {/* Company-wise Outstanding Balances */}
        <div className="card">
          <div className="card-header">
            <div>
              <h3>Outstanding Balances</h3>
              <p className="card-subtitle">
                {pendingCompanies.length} compan
                {pendingCompanies.length === 1 ? "y has" : "ies have"} pending udhaar
              </p>
            </div>
          </div>

          {pendingCompanies.length === 0 ? (
            <div className="empty-inline">
              <p className="text-success">
                <strong>All company accounts are fully settled!</strong>
              </p>
            </div>
          ) : (
            <div className="outstanding-list">
              {pendingCompanies.map((c) => (
                <div key={c._id} className="outstanding-row">
                  <div>
                    <Link to={`/companies/${c._id}`} className="company-link">
                      <strong>{c.name}</strong>
                    </Link>
                    <small>
                      Sales: {formatCurrency(c.totalSales)} • Paid:{" "}
                      {formatCurrency(c.totalPayments)}
                    </small>
                  </div>
                  <div className="outstanding-right">
                    <strong className="text-danger">
                      {formatCurrency(c.pendingBalance)}
                    </strong>
                    <button
                      type="button"
                      className="btn btn-secondary btn-xs"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          company: c._id,
                          amount: String(c.pendingBalance),
                        }))
                      }
                    >
                      Settle
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Period Summary Strip */}
      <div className="mini-stats-row">
        <div className="mini-stat">
          <span>Filtered Total</span>
          <strong className="text-success">
            {formatCurrency(summary.totalAmount || 0)}
          </strong>
        </div>
        <div className="mini-stat">
          <span>Cash</span>
          <strong>{formatCurrency(summary.byMethod?.Cash || 0)}</strong>
        </div>
        <div className="mini-stat">
          <span>UPI</span>
          <strong>{formatCurrency(summary.byMethod?.UPI || 0)}</strong>
        </div>
        <div className="mini-stat">
          <span>Bank Transfer</span>
          <strong>{formatCurrency(summary.byMethod?.Bank || 0)}</strong>
        </div>
      </div>

      {/* Filters */}
      <div className="card toolbar-card-stack">
        <DateFilterBar
          includeAll
          filter={dateFilter}
          startDate={startDate}
          endDate={endDate}
          onFilterChange={setDateFilter}
          onStartDateChange={setStartDate}
          onEndDateChange={setEndDate}
        />
        <div className="toolbar-row">
          <div className="search-input-wrap">
            <SearchIcon size={17} />
            <input
              type="text"
              placeholder="Search by company, reference, or notes..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <select
            className="toolbar-select"
            value={filterCompany}
            onChange={(e) => setFilterCompany(e.target.value)}
          >
            <option value="all">All Companies</option>
            {companies.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
          <select
            className="toolbar-select"
            value={filterMethod}
            onChange={(e) => setFilterMethod(e.target.value)}
          >
            <option value="all">All Methods</option>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Payment History Table */}
      <div className="card">
        <div className="card-header">
          <h3>Payment History</h3>
        </div>
        {loading ? (
          <PageLoader message="Loading payment history..." />
        ) : payments.length === 0 ? (
          <div className="empty-state">
            <WalletIcon size={34} />
            <h3>No payments found</h3>
            <p>Record a payment using the form above to track collections.</p>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Company</th>
                  <th>Method</th>
                  <th>Reference</th>
                  <th className="num">Amount</th>
                  <th>Notes</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p._id}>
                    <td>{formatDate(p.date)}</td>
                    <td>
                      {p.company?._id ? (
                        <Link
                          to={`/companies/${p.company._id}`}
                          className="company-link"
                        >
                          <strong>{p.company.name}</strong>
                        </Link>
                      ) : (
                        "Unknown"
                      )}
                    </td>
                    <td>
                      <span
                        className={`method-badge method-${p.method.toLowerCase()}`}
                      >
                        {p.method}
                      </span>
                    </td>
                    <td>{p.reference || "—"}</td>
                    <td className="num text-success">
                      <strong>{formatCurrencyFull(p.amount)}</strong>
                      {p.overpaymentConfirmed && (
                        <small className="block-muted">Advance confirmed</small>
                      )}
                    </td>
                    <td>{p.notes || "—"}</td>
                    <td className="text-right">
                      <button
                        type="button"
                        className="icon-action icon-action-danger"
                        title="Delete Payment"
                        onClick={() => setDeleteTarget(p)}
                      >
                        <TrashIcon size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Overpayment Confirmation Modal */}
      <ConfirmModal
        open={Boolean(overpayConfirm)}
        variant="warning"
        title="Confirm Overpayment"
        message={overpayConfirm?.message || ""}
        details={
          overpayConfirm && (
            <div className="overpay-summary">
              <div>
                <span>Pending Balance:</span>{" "}
                <strong>{formatCurrencyFull(overpayConfirm.pendingBalance)}</strong>
              </div>
              <div>
                <span>Payment Entered:</span>{" "}
                <strong>{formatCurrencyFull(overpayConfirm.requestedAmount)}</strong>
              </div>
              <div>
                <span>Excess Advance:</span>{" "}
                <strong className="text-danger">
                  {formatCurrencyFull(overpayConfirm.excessAmount)}
                </strong>
              </div>
            </div>
          )
        }
        confirmText="Yes, Record Advance Payment"
        cancelText="Edit Amount"
        loading={saving}
        onConfirm={() => submitPayment(true)}
        onCancel={() => setOverpayConfirm(null)}
      />

      {/* Delete Payment Modal */}
      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Payment Record?"
        message={`Delete the ${deleteTarget?.method} payment of ${formatCurrency(deleteTarget?.amount)} from ${deleteTarget?.company?.name || "this company"}? Pending balance will increase accordingly.`}
        confirmText="Delete Payment"
        loading={deleting}
        onConfirm={handleDeletePayment}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default PaymentsPage;

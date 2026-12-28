import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";
import {
  downloadCsvBlob,
  escapeCsvCell,
  formatCurrency,
  formatCurrencyFull,
  formatDate,
  formatNumber,
  getTodayInputDate,
} from "../services/format";
import {
  ArrowLeftIcon,
  DownloadIcon,
  EditIcon,
  MapPinIcon,
  PhoneIcon,
  PlusIcon,
  PrintIcon,
  TrashIcon,
  UserIcon,
  WalletIcon,
} from "../components/Icons";
import { PageLoader } from "../components/LoadingSpinner";
import DateFilterBar from "../components/DateFilterBar";
import CompanyFormModal from "../components/CompanyFormModal";
import EntryFormModal from "../components/EntryFormModal";
import PaymentFormModal from "../components/PaymentFormModal";
import ConfirmModal from "../components/ConfirmModal";

const CompanyDetailPage = () => {
  const { id } = useParams();
  const toast = useToast();

  const [detail, setDetail] = useState(null);
  const [statement, setStatement] = useState(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState("ledger");

  const [dateFilter, setDateFilter] = useState("all");
  const [startDate, setStartDate] = useState(getTodayInputDate());
  const [endDate, setEndDate] = useState(getTodayInputDate());

  const [showEditCompany, setShowEditCompany] = useState(false);
  const [showEntryModal, setShowEntryModal] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const params = { filter: dateFilter };
      if (dateFilter === "custom") {
        params.startDate = startDate;
        params.endDate = endDate;
      }

      const [compRes, stmtRes] = await Promise.all([
        api.get(`/companies/${id}`),
        api.get(`/reports/company/${id}`, { params }),
      ]);
      setDetail(compRes.data.data);
      setStatement(stmtRes.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id, dateFilter, startDate, endDate, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDeleteRecord = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const endpoint =
        deleteTarget.type === "entry"
          ? `/entries/${deleteTarget.id}`
          : `/payments/${deleteTarget.id}`;
      const { data } = await api.delete(endpoint);
      toast.success(data.message);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const handleExportStatementCsv = () => {
    if (!statement) return;
    const { company, summary, ledger, appliedRange } = statement;
    const headers = [
      "Date",
      "Type",
      "Description",
      "Tea Cups",
      "Coffee Cups",
      "Debit / Bill (INR)",
      "Credit / Payment (INR)",
      "Running Balance (INR)",
      "Notes",
    ];
    const rows = [
      [`Statement for: ${company.name}`],
      [`Period: ${appliedRange.label}${appliedRange.startDate ? ` (${appliedRange.startDate} to ${appliedRange.endDate})` : ""}`],
      [`Opening Balance: ${summary.openingBalance.toFixed(2)}`],
      [],
      headers,
      ...ledger.map((tx) => [
        tx.date,
        tx.type === "entry" ? "Bill" : "Payment",
        tx.description,
        tx.type === "entry" ? tx.teaCups : "",
        tx.type === "entry" ? tx.coffeeCups : "",
        tx.debit ? tx.debit.toFixed(2) : "",
        tx.credit ? tx.credit.toFixed(2) : "",
        tx.runningBalance.toFixed(2),
        tx.notes || "",
      ]),
      [],
      [
        "TOTALS",
        "",
        "",
        summary.totalTeaCups,
        summary.totalCoffeeCups,
        summary.totalSales.toFixed(2),
        summary.totalPayments.toFixed(2),
        summary.closingBalance.toFixed(2),
        "",
      ],
    ];
    const csv = rows.map((r) => r.map(escapeCsvCell).join(",")).join("\r\n");
    const safeName = company.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadCsvBlob(csv, `${safeName}-statement-${appliedRange.filter}.csv`);
    toast.success("Company statement exported to CSV.");
  };

  if (loading && !detail) {
    return <PageLoader message="Loading company ledger..." />;
  }

  if (!detail) {
    return (
      <div className="card empty-state">
        <h3>Company not found</h3>
        <Link to="/companies" className="btn btn-primary">
          Back to Companies
        </Link>
      </div>
    );
  }

  const { company, summary, entries, payments } = detail;
  const stmtSummary = statement?.summary || summary;
  const stmtLedger = statement?.ledger || [];
  const companiesArr = [company];

  return (
    <div className="page-stack">
      <div className="print-only print-header">
        <h1>My Cafe Ledger — Account Statement</h1>
        <p>
          Company: <strong>{company.name}</strong> • Generated on{" "}
          {formatDate(new Date())}
        </p>
        {statement?.appliedRange && (
          <p>
            Period: {statement.appliedRange.label}
            {statement.appliedRange.startDate
              ? ` (${statement.appliedRange.startDate} to ${statement.appliedRange.endDate})`
              : ""}
          </p>
        )}
      </div>

      {/* Header */}
      <div className="page-header-row no-print">
        <div className="detail-title-group">
          <Link to="/companies" className="back-link">
            <ArrowLeftIcon size={18} />
            <span>Back to Companies</span>
          </Link>
          <div className="title-with-badge">
            <h2 className="page-heading">{company.name}</h2>
            <span className={`status-badge status-${company.status}`}>
              {company.status}
            </span>
          </div>
          <div className="company-meta-row">
            {company.contactPerson && (
              <span>
                <UserIcon size={14} /> {company.contactPerson}
              </span>
            )}
            {company.phone && (
              <span>
                <PhoneIcon size={14} /> {company.phone}
              </span>
            )}
            {company.address && (
              <span>
                <MapPinIcon size={14} /> {company.address}
              </span>
            )}
          </div>
        </div>

        <div className="action-btn-group">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setShowEditCompany(true)}
          >
            <EditIcon size={15} />
            <span>Edit</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={handleExportStatementCsv}
          >
            <DownloadIcon size={15} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => window.print()}
          >
            <PrintIcon size={15} />
            <span>Print Statement</span>
          </button>
          {company.status === "active" && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() => {
                setEditingEntry(null);
                setShowEntryModal(true);
              }}
            >
              <PlusIcon size={15} />
              <span>Add Entry</span>
            </button>
          )}
          <button
            type="button"
            className="btn btn-success btn-sm"
            onClick={() => setShowPaymentModal(true)}
          >
            <WalletIcon size={15} />
            <span>Add Payment</span>
          </button>
        </div>
      </div>

      {/* Summary Cards (shows period figures + closing udhaar) */}
      <div className="kpi-grid kpi-grid-5">
        <div className="kpi-card compact">
          <div className="kpi-body">
            <span className="kpi-label">Tea Cups</span>
            <strong className="kpi-value">{formatNumber(stmtSummary.totalTeaCups)}</strong>
            <span className="kpi-sub">{formatCurrency(stmtSummary.totalTeaSales)}</span>
          </div>
        </div>
        <div className="kpi-card compact">
          <div className="kpi-body">
            <span className="kpi-label">Coffee Cups</span>
            <strong className="kpi-value">{formatNumber(stmtSummary.totalCoffeeCups)}</strong>
            <span className="kpi-sub">{formatCurrency(stmtSummary.totalCoffeeSales)}</span>
          </div>
        </div>
        <div className="kpi-card compact">
          <div className="kpi-body">
            <span className="kpi-label">Total Sales</span>
            <strong className="kpi-value">{formatCurrency(stmtSummary.totalSales)}</strong>
            <span className="kpi-sub">
              Opening: {formatCurrency(stmtSummary.openingBalance || 0)}
            </span>
          </div>
        </div>
        <div className="kpi-card compact kpi-card-green">
          <div className="kpi-body">
            <span className="kpi-label">Payments Received</span>
            <strong className="kpi-value text-success">
              {formatCurrency(stmtSummary.totalPayments)}
            </strong>
            <span className="kpi-sub">Cash / UPI / Bank</span>
          </div>
        </div>
        <div className="kpi-card compact kpi-card-red">
          <div className="kpi-body">
            <span className="kpi-label">Pending Balance</span>
            <strong
              className={`kpi-value ${
                (stmtSummary.closingBalance ?? summary.pendingBalance) > 0
                  ? "text-danger"
                  : "text-success"
              }`}
            >
              {formatCurrency(stmtSummary.closingBalance ?? summary.pendingBalance)}
            </strong>
            <span className="kpi-sub">
              All-time due: {formatCurrency(summary.pendingBalance)}
            </span>
          </div>
        </div>
      </div>

      {/* Date Filter Bar */}
      <DateFilterBar
        includeAll
        filter={dateFilter}
        startDate={startDate}
        endDate={endDate}
        onFilterChange={setDateFilter}
        onStartDateChange={setStartDate}
        onEndDateChange={setEndDate}
      />

      {/* Tabs + Tables */}
      <div className="card">
        <div className="tab-row no-print">
          <button
            type="button"
            className={`tab-btn ${tab === "ledger" ? "active" : ""}`}
            onClick={() => setTab("ledger")}
          >
            Statement Ledger ({stmtLedger.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "entries" ? "active" : ""}`}
            onClick={() => setTab("entries")}
          >
            Tea &amp; Coffee Entries ({entries.length})
          </button>
          <button
            type="button"
            className={`tab-btn ${tab === "payments" ? "active" : ""}`}
            onClick={() => setTab("payments")}
          >
            Payments ({payments.length})
          </button>
        </div>

        {(tab === "ledger" || false) && (
          <div className="table-responsive">
            {stmtLedger.length === 0 ? (
              <p className="muted-empty">No transactions in this period.</p>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Type</th>
                    <th>Description</th>
                    <th className="num">Bill (Debit)</th>
                    <th className="num">Payment (Credit)</th>
                    <th className="num">Balance</th>
                    <th className="text-right no-print">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {dateFilter !== "all" && (
                    <tr className="opening-row">
                      <td colSpan={5}>
                        <strong>Opening Balance</strong>
                      </td>
                      <td className="num">
                        <strong>{formatCurrencyFull(stmtSummary.openingBalance || 0)}</strong>
                      </td>
                      <td className="no-print" />
                    </tr>
                  )}
                  {stmtLedger.map((tx) => (
                    <tr key={`${tx.type}-${tx._id}`}>
                      <td>{formatDate(tx.rawDate || tx.date)}</td>
                      <td>
                        <span
                          className={`type-badge ${
                            tx.type === "entry" ? "type-bill" : "type-pay"
                          }`}
                        >
                          {tx.type === "entry" ? "Bill" : "Payment"}
                        </span>
                      </td>
                      <td>
                        <div className="cell-stack">
                          <span>{tx.description}</span>
                          {tx.notes && <small>{tx.notes}</small>}
                        </div>
                      </td>
                      <td className="num">
                        {tx.debit > 0 ? formatCurrencyFull(tx.debit) : "—"}
                      </td>
                      <td className="num text-success">
                        {tx.credit > 0 ? formatCurrencyFull(tx.credit) : "—"}
                      </td>
                      <td className="num">
                        <strong
                          className={
                            tx.runningBalance > 0 ? "text-danger" : "text-success"
                          }
                        >
                          {formatCurrencyFull(tx.runningBalance)}
                        </strong>
                      </td>
                      <td className="text-right no-print">
                        <button
                          type="button"
                          className="icon-action icon-action-danger"
                          title="Delete transaction"
                          onClick={() =>
                            setDeleteTarget({
                              type: tx.type,
                              id: tx._id,
                              label: tx.description,
                            })
                          }
                        >
                          <TrashIcon size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr>
                    <td colSpan={3}>
                      <strong>Period Totals / Closing Balance</strong>
                    </td>
                    <td className="num">
                      <strong>{formatCurrencyFull(stmtSummary.totalSales)}</strong>
                    </td>
                    <td className="num text-success">
                      <strong>{formatCurrencyFull(stmtSummary.totalPayments)}</strong>
                    </td>
                    <td className="num">
                      <strong
                        className={
                          stmtSummary.closingBalance > 0 ? "text-danger" : "text-success"
                        }
                      >
                        {formatCurrencyFull(stmtSummary.closingBalance)}
                      </strong>
                    </td>
                    <td className="no-print" />
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        )}

        {tab === "entries" && (
          <div className="table-responsive no-print">
            {entries.length === 0 ? (
              <p className="muted-empty">No tea &amp; coffee entries yet.</p>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th className="num">Tea (Cups × Price)</th>
                    <th className="num">Coffee (Cups × Price)</th>
                    <th className="num">Total</th>
                    <th>Notes</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e._id}>
                      <td>{formatDate(e.date)}</td>
                      <td className="num">
                        {e.teaCups} × ₹{e.teaPrice} ={" "}
                        <strong>{formatCurrency(e.teaAmount)}</strong>
                      </td>
                      <td className="num">
                        {e.coffeeCups} × ₹{e.coffeePrice} ={" "}
                        <strong>{formatCurrency(e.coffeeAmount)}</strong>
                      </td>
                      <td className="num">
                        <strong>{formatCurrencyFull(e.totalAmount)}</strong>
                      </td>
                      <td>{e.notes || "—"}</td>
                      <td className="text-right">
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-action"
                            onClick={() => {
                              setEditingEntry(e);
                              setShowEntryModal(true);
                            }}
                          >
                            <EditIcon size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-action icon-action-danger"
                            onClick={() =>
                              setDeleteTarget({
                                type: "entry",
                                id: e._id,
                                label: `${e.teaCups} tea, ${e.coffeeCups} coffee (${formatCurrency(e.totalAmount)})`,
                              })
                            }
                          >
                            <TrashIcon size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {tab === "payments" && (
          <div className="table-responsive no-print">
            {payments.length === 0 ? (
              <p className="muted-empty">No payments recorded yet.</p>
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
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
                        <span className={`method-badge method-${p.method.toLowerCase()}`}>
                          {p.method}
                        </span>
                      </td>
                      <td>{p.reference || "—"}</td>
                      <td className="num text-success">
                        <strong>{formatCurrencyFull(p.amount)}</strong>
                      </td>
                      <td>{p.notes || "—"}</td>
                      <td className="text-right">
                        <button
                          type="button"
                          className="icon-action icon-action-danger"
                          onClick={() =>
                            setDeleteTarget({
                              type: "payment",
                              id: p._id,
                              label: `${p.method} payment of ${formatCurrency(p.amount)}`,
                            })
                          }
                        >
                          <TrashIcon size={15} />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </div>

      {/* Modals */}
      <CompanyFormModal
        open={showEditCompany}
        company={company}
        onClose={() => setShowEditCompany(false)}
        onSaved={(_saved, msg) => {
          setShowEditCompany(false);
          toast.success(msg);
          loadData();
        }}
      />

      <EntryFormModal
        open={showEntryModal}
        companies={companiesArr}
        entry={editingEntry}
        defaultCompanyId={company._id}
        onClose={() => {
          setShowEntryModal(false);
          setEditingEntry(null);
        }}
        onSaved={(_saved, msg) => {
          setShowEntryModal(false);
          setEditingEntry(null);
          toast.success(msg);
          loadData();
        }}
      />

      <PaymentFormModal
        open={showPaymentModal}
        companies={companiesArr}
        defaultCompanyId={company._id}
        defaultPendingBalance={summary.pendingBalance}
        onClose={() => setShowPaymentModal(false)}
        onSaved={(_saved, msg) => {
          setShowPaymentModal(false);
          toast.success(msg);
          loadData();
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.type === "entry" ? "Entry" : "Payment"}?`}
        message={`Remove ${deleteTarget?.label}? The company's pending balance will recalculate automatically.`}
        confirmText="Delete"
        loading={deleting}
        onConfirm={handleDeleteRecord}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default CompanyDetailPage;

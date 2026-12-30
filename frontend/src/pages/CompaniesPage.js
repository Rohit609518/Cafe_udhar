import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";
import { formatCurrency, formatNumber } from "../services/format";
import {
  ArchiveIcon,
  BuildingIcon,
  EditIcon,
  PlusIcon,
  SearchIcon,
  TeaIcon,
  TrashIcon,
  WalletIcon,
} from "../components/Icons";
import { PageLoader } from "../components/LoadingSpinner";
import CompanyFormModal from "../components/CompanyFormModal";
import EntryFormModal from "../components/EntryFormModal";
import PaymentFormModal from "../components/PaymentFormModal";
import ConfirmModal from "../components/ConfirmModal";

const CompaniesPage = () => {
  const toast = useToast();
  const navigate = useNavigate();

  const [companies, setCompanies] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editingCompany, setEditingCompany] = useState(null);
  const [entryTarget, setEntryTarget] = useState(null);
  const [paymentTarget, setPaymentTarget] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadCompanies = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/companies", {
        params: { search: search.trim(), status: statusFilter },
      });
      setCompanies(data.data || []);
      setSummary(data.summary || {});
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadCompanies();
    }, 200);
    return () => clearTimeout(timer);
  }, [loadCompanies]);

  const handleDeleteConfirm = async (permanent = true) => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const url = permanent
        ? `/companies/${deleteTarget._id}?permanent=true`
        : `/companies/${deleteTarget._id}`;
      const { data } = await api.delete(url);
      toast.success(data.message);
      setDeleteTarget(null);
      loadCompanies();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const hasHistory =
    deleteTarget &&
    ((deleteTarget.entryCount || 0) > 0 || (deleteTarget.paymentCount || 0) > 0);

  return (
    <div className="page-stack">
      <div className="page-header-row">
        <div>
          <h2 className="page-heading">Companies</h2>
          <p className="page-subheading">
            Manage corporate accounts, contact details, default cup rates, and udhaar balances.
          </p>
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setEditingCompany(null);
            setFormOpen(true);
          }}
        >
          <PlusIcon size={18} />
          <span>Add Company</span>
        </button>
      </div>

      {/* Summary Strip */}
      <div className="mini-stats-row">
        <div className="mini-stat">
          <span>Showing</span>
          <strong>{formatNumber(summary.totalCompanies || 0)} companies</strong>
        </div>
        <div className="mini-stat">
          <span>Total Billed</span>
          <strong>{formatCurrency(summary.totalSales || 0)}</strong>
        </div>
        <div className="mini-stat">
          <span>Total Collected</span>
          <strong className="text-success">
            {formatCurrency(summary.totalPayments || 0)}
          </strong>
        </div>
        <div className="mini-stat">
          <span>Pending Udhaar</span>
          <strong className="text-danger">
            {formatCurrency(summary.totalPendingUdhaar || 0)}
          </strong>
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="card toolbar-card">
        <div className="search-input-wrap">
          <SearchIcon size={18} />
          <input
            type="text"
            placeholder="Search by company name, contact person, phone, or address..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="filter-pills">
          {["all", "active", "inactive"].map((st) => (
            <button
              key={st}
              type="button"
              className={`filter-pill ${statusFilter === st ? "active" : ""}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === "all" ? "All" : st === "active" ? "Active" : "Inactive"}
            </button>
          ))}
        </div>
      </div>

      {/* List */}
      <div className="card">
        {loading ? (
          <PageLoader message="Loading companies..." />
        ) : companies.length === 0 ? (
          <div className="empty-state">
            <BuildingIcon size={34} />
            <h3>No companies found</h3>
            <p>
              {search
                ? "Try clearing your search term or status filter."
                : "Add your first company account to start tracking daily tea and coffee udhaar."}
            </p>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingCompany(null);
                setFormOpen(true);
              }}
            >
              <PlusIcon size={16} />
              <span>Add Company</span>
            </button>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Company</th>
                  <th>Contact</th>
                  <th className="num">Cups (T / C)</th>
                  <th className="num">Total Sales</th>
                  <th className="num">Paid</th>
                  <th className="num">Pending Udhaar</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {companies.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <Link to={`/companies/${c._id}`} className="company-link">
                        <strong>{c.name}</strong>
                        {c.address && <small>{c.address}</small>}
                      </Link>
                    </td>
                    <td>
                      <div className="cell-stack">
                        <span>{c.contactPerson || "—"}</span>
                        {c.phone && <small>{c.phone}</small>}
                      </div>
                    </td>
                    <td className="num">
                      {formatNumber(c.totalTeaCups)} / {formatNumber(c.totalCoffeeCups)}
                    </td>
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
                      <div className="row-actions">
                        <button
                          type="button"
                          className="btn btn-secondary btn-xs"
                          onClick={() => navigate(`/companies/${c._id}`)}
                          title="View Details & History"
                        >
                          Ledger
                        </button>
                        {c.status === "active" && (
                          <button
                            type="button"
                            className="icon-action"
                            title="Add Tea/Coffee Entry"
                            onClick={() => setEntryTarget(c)}
                          >
                            <TeaIcon size={16} />
                          </button>
                        )}
                        <button
                          type="button"
                          className="icon-action icon-action-green"
                          title="Record Payment"
                          onClick={() => setPaymentTarget(c)}
                        >
                          <WalletIcon size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-action"
                          title="Edit Company"
                          onClick={() => {
                            setEditingCompany(c);
                            setFormOpen(true);
                          }}
                        >
                          <EditIcon size={16} />
                        </button>
                        <button
                          type="button"
                          className="icon-action icon-action-danger"
                          title={
                            (c.entryCount || 0) + (c.paymentCount || 0) > 0
                              ? "Archive Company"
                              : "Delete Company"
                          }
                          onClick={() => setDeleteTarget(c)}
                        >
                          {(c.entryCount || 0) + (c.paymentCount || 0) > 0 ? (
                            <ArchiveIcon size={16} />
                          ) : (
                            <TrashIcon size={16} />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modals */}
      <CompanyFormModal
        open={formOpen}
        company={editingCompany}
        onClose={() => {
          setFormOpen(false);
          setEditingCompany(null);
        }}
        onSaved={(_saved, msg) => {
          setFormOpen(false);
          setEditingCompany(null);
          toast.success(msg);
          loadCompanies();
        }}
      />

      <EntryFormModal
        open={Boolean(entryTarget)}
        companies={companies}
        defaultCompanyId={entryTarget?._id || ""}
        onClose={() => setEntryTarget(null)}
        onSaved={(_saved, msg) => {
          setEntryTarget(null);
          toast.success(msg);
          loadCompanies();
        }}
      />

      <PaymentFormModal
        open={Boolean(paymentTarget)}
        companies={companies}
        defaultCompanyId={paymentTarget?._id || ""}
        defaultPendingBalance={paymentTarget?.pendingBalance ?? null}
        onClose={() => setPaymentTarget(null)}
        onSaved={(_saved, msg) => {
          setPaymentTarget(null);
          toast.success(msg);
          loadCompanies();
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        variant="danger"
        title="Delete Company Permanently?"
        message={
          hasHistory
            ? `"${deleteTarget?.name}" has ${deleteTarget.entryCount} entries and ${deleteTarget.paymentCount} payments. Deleting it will PERMANENTLY remove the company and ALL its transactions from the database.`
            : `Are you sure you want to permanently delete "${deleteTarget?.name}"?`
        }
        details={
          hasHistory && (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "10px", flexWrap: "wrap" }}>
              <span style={{ fontSize: "12.5px", color: "var(--text-muted)" }}>
                Want to keep history instead?
              </span>
              <button
                type="button"
                className="btn btn-secondary btn-xs"
                disabled={deleting}
                onClick={() => handleDeleteConfirm(false)}
              >
                Archive Only (Mark Inactive)
              </button>
            </div>
          )
        }
        confirmText="Delete Permanently"
        loading={deleting}
        onConfirm={() => handleDeleteConfirm(true)}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default CompaniesPage;

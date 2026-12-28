import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import {
  formatCurrency,
  formatCurrencyFull,
  formatDate,
  formatNumber,
  getTodayInputDate,
  roundMoney,
} from "../services/format";
import {
  EditIcon,
  PlusIcon,
  SearchIcon,
  TeaIcon,
  TrashIcon,
} from "../components/Icons";
import { ButtonSpinner, PageLoader } from "../components/LoadingSpinner";
import DateFilterBar from "../components/DateFilterBar";
import EntryFormModal from "../components/EntryFormModal";
import ConfirmModal from "../components/ConfirmModal";

const EntriesPage = () => {
  const { defaults } = useAuth();
  const toast = useToast();

  const [companies, setCompanies] = useState([]);
  const [entries, setEntries] = useState([]);
  const [summary, setSummary] = useState({});
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  // Filters
  const [filterCompany, setFilterCompany] = useState("all");
  const [dateFilter, setDateFilter] = useState("this_month");
  const [startDate, setStartDate] = useState(getTodayInputDate());
  const [endDate, setEndDate] = useState(getTodayInputDate());
  const [search, setSearch] = useState("");

  // Quick Add Entry inline form
  const [form, setForm] = useState({
    company: "",
    date: getTodayInputDate(),
    teaCups: "",
    coffeeCups: "",
    teaPrice: String(defaults.defaultTeaPrice ?? 10),
    coffeePrice: String(defaults.defaultCoffeePrice ?? 20),
    notes: "",
  });
  const [saving, setSaving] = useState(false);

  // Edit / Delete modals
  const [editingEntry, setEditingEntry] = useState(null);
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

  const loadEntries = useCallback(async () => {
    setLoading(true);
    try {
      const params = {
        company: filterCompany,
        filter: dateFilter,
        search: search.trim(),
        page,
        limit: 40,
      };
      if (dateFilter === "custom") {
        params.startDate = startDate;
        params.endDate = endDate;
      }
      const { data } = await api.get("/entries", { params });
      setEntries(data.data || []);
      setSummary(data.summary || {});
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [filterCompany, dateFilter, startDate, endDate, search, page, toast]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  useEffect(() => {
    const timer = setTimeout(() => loadEntries(), 180);
    return () => clearTimeout(timer);
  }, [loadEntries]);

  const teaCups = Number(form.teaCups) || 0;
  const coffeeCups = Number(form.coffeeCups) || 0;
  const teaPrice = Number(form.teaPrice) || 0;
  const coffeePrice = Number(form.coffeePrice) || 0;
  const teaAmount = roundMoney(teaCups * teaPrice);
  const coffeeAmount = roundMoney(coffeeCups * coffeePrice);
  const totalAmount = roundMoney(teaAmount + coffeeAmount);

  const handleCompanySelect = (companyId) => {
    const found = companies.find((c) => c._id === companyId);
    setForm((prev) => ({
      ...prev,
      company: companyId,
      teaPrice: String(found?.defaultTeaPrice ?? defaults.defaultTeaPrice ?? 10),
      coffeePrice: String(
        found?.defaultCoffeePrice ?? defaults.defaultCoffeePrice ?? 20
      ),
    }));
  };

  const handleAddEntry = async (e) => {
    e.preventDefault();
    if (!form.company) {
      toast.error("Please select a company.");
      return;
    }
    if (teaCups + coffeeCups <= 0) {
      toast.error("Enter at least 1 tea cup or coffee cup.");
      return;
    }

    setSaving(true);
    try {
      const { data } = await api.post("/entries", {
        company: form.company,
        date: form.date,
        teaCups,
        coffeeCups,
        teaPrice,
        coffeePrice,
        notes: form.notes.trim(),
      });
      toast.success(data.message || "Entry saved!");
      setForm((prev) => ({
        ...prev,
        teaCups: "",
        coffeeCups: "",
        notes: "",
      }));
      loadEntries();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const { data } = await api.delete(`/entries/${deleteTarget._id}`);
      toast.success(data.message);
      setDeleteTarget(null);
      loadEntries();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const activeCompanies = companies.filter((c) => c.status === "active");

  return (
    <div className="page-stack">
      <div className="page-header-row">
        <div>
          <h2 className="page-heading">Tea &amp; Coffee Entries</h2>
          <p className="page-subheading">
            Add daily cup entries with automatic billing and locked historical prices.
          </p>
        </div>
      </div>

      {/* Prominent Add Entry Form */}
      <div className="card entry-form-card">
        <div className="card-header">
          <div>
            <h3>Add Daily Entry</h3>
            <p className="card-subtitle">
              Tea Amount = Tea Cups × Price • Coffee Amount = Coffee Cups × Price
            </p>
          </div>
          {activeCompanies.length === 0 && (
            <Link to="/companies" className="btn btn-secondary btn-sm">
              + Add a Company First
            </Link>
          )}
        </div>

        <form onSubmit={handleAddEntry} className="entry-inline-form">
          <div className="form-grid form-grid-3">
            <div className="form-group">
              <label htmlFor="entry-company">
                Select Company <span className="req">*</span>
              </label>
              <select
                id="entry-company"
                value={form.company}
                onChange={(e) => handleCompanySelect(e.target.value)}
                required
              >
                <option value="">-- Choose active company --</option>
                {activeCompanies.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="entry-date">
                Date <span className="req">*</span>
              </label>
              <input
                id="entry-date"
                type="date"
                value={form.date}
                onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="entry-notes">Notes (optional)</label>
              <input
                id="entry-notes"
                type="text"
                placeholder="Morning / evening batch"
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label htmlFor="entry-tea-cups">Number of Tea Cups</label>
              <input
                id="entry-tea-cups"
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={form.teaCups}
                onChange={(e) =>
                  setForm((p) => ({ ...p, teaCups: e.target.value }))
                }
              />
            </div>

            <div className="form-group">
              <label htmlFor="entry-tea-price">Tea Price Per Cup (₹)</label>
              <input
                id="entry-tea-price"
                type="number"
                min="0"
                step="0.5"
                value={form.teaPrice}
                onChange={(e) =>
                  setForm((p) => ({ ...p, teaPrice: e.target.value }))
                }
                required
              />
            </div>

            <div className="calc-inline-box">
              <span>Tea Amount</span>
              <strong>{formatCurrencyFull(teaAmount)}</strong>
            </div>

            <div className="form-group">
              <label htmlFor="entry-coffee-cups">Number of Coffee Cups</label>
              <input
                id="entry-coffee-cups"
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={form.coffeeCups}
                onChange={(e) =>
                  setForm((p) => ({ ...p, coffeeCups: e.target.value }))
                }
              />
            </div>

            <div className="form-group">
              <label htmlFor="entry-coffee-price">Coffee Price Per Cup (₹)</label>
              <input
                id="entry-coffee-price"
                type="number"
                min="0"
                step="0.5"
                value={form.coffeePrice}
                onChange={(e) =>
                  setForm((p) => ({ ...p, coffeePrice: e.target.value }))
                }
                required
              />
            </div>

            <div className="calc-inline-box">
              <span>Coffee Amount</span>
              <strong>{formatCurrencyFull(coffeeAmount)}</strong>
            </div>
          </div>

          <div className="entry-submit-bar">
            <div className="entry-total-display">
              <span>Total Bill Amount</span>
              <strong>{formatCurrencyFull(totalAmount)}</strong>
            </div>
            <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
              {saving ? <ButtonSpinner /> : <PlusIcon size={18} />}
              <span>Save Entry</span>
            </button>
          </div>
        </form>
      </div>

      {/* Summary for filtered entries */}
      <div className="mini-stats-row">
        <div className="mini-stat">
          <span>Tea Cups</span>
          <strong>{formatNumber(summary.totalTeaCups || 0)}</strong>
        </div>
        <div className="mini-stat">
          <span>Coffee Cups</span>
          <strong>{formatNumber(summary.totalCoffeeCups || 0)}</strong>
        </div>
        <div className="mini-stat">
          <span>Tea Sales</span>
          <strong>{formatCurrency(summary.totalTeaSales || 0)}</strong>
        </div>
        <div className="mini-stat">
          <span>Coffee Sales</span>
          <strong>{formatCurrency(summary.totalCoffeeSales || 0)}</strong>
        </div>
        <div className="mini-stat">
          <span>Total Billed</span>
          <strong>{formatCurrency(summary.totalAmount || 0)}</strong>
        </div>
      </div>

      {/* Filters */}
      <div className="card toolbar-card-stack">
        <DateFilterBar
          includeAll
          filter={dateFilter}
          startDate={startDate}
          endDate={endDate}
          onFilterChange={(f) => {
            setDateFilter(f);
            setPage(1);
          }}
          onStartDateChange={(v) => {
            setStartDate(v);
            setPage(1);
          }}
          onEndDateChange={(v) => {
            setEndDate(v);
            setPage(1);
          }}
        />
        <div className="toolbar-row">
          <div className="search-input-wrap">
            <SearchIcon size={17} />
            <input
              type="text"
              placeholder="Search by company or notes..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
          <select
            className="toolbar-select"
            value={filterCompany}
            onChange={(e) => {
              setFilterCompany(e.target.value);
              setPage(1);
            }}
          >
            <option value="all">All Companies</option>
            {companies.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Entries Table */}
      <div className="card">
        {loading ? (
          <PageLoader message="Loading entries..." />
        ) : entries.length === 0 ? (
          <div className="empty-state">
            <TeaIcon size={34} />
            <h3>No entries found</h3>
            <p>Use the form above to record daily tea and coffee cups.</p>
          </div>
        ) : (
          <>
            <div className="table-responsive">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Company</th>
                    <th className="num">Tea</th>
                    <th className="num">Coffee</th>
                    <th className="num">Total</th>
                    <th>Notes</th>
                    <th className="text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((e) => (
                    <tr key={e._id}>
                      <td>{formatDate(e.date)}</td>
                      <td>
                        {e.company?._id ? (
                          <Link
                            to={`/companies/${e.company._id}`}
                            className="company-link"
                          >
                            <strong>{e.company.name}</strong>
                          </Link>
                        ) : (
                          "Unknown"
                        )}
                      </td>
                      <td className="num">
                        {e.teaCups} × ₹{e.teaPrice}
                        <small className="block-muted">
                          {formatCurrency(e.teaAmount)}
                        </small>
                      </td>
                      <td className="num">
                        {e.coffeeCups} × ₹{e.coffeePrice}
                        <small className="block-muted">
                          {formatCurrency(e.coffeeAmount)}
                        </small>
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
                            title="Edit Entry"
                            onClick={() => setEditingEntry(e)}
                          >
                            <EditIcon size={15} />
                          </button>
                          <button
                            type="button"
                            className="icon-action icon-action-danger"
                            title="Delete Entry"
                            onClick={() => setDeleteTarget(e)}
                          >
                            <TrashIcon size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="pagination-bar">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </button>
                <span>
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <EntryFormModal
        open={Boolean(editingEntry)}
        companies={companies}
        entry={editingEntry}
        onClose={() => setEditingEntry(null)}
        onSaved={(_saved, msg) => {
          setEditingEntry(null);
          toast.success(msg);
          loadEntries();
        }}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Entry?"
        message={`Delete the entry for ${deleteTarget?.company?.name || "this company"} (${deleteTarget?.teaCups} tea, ${deleteTarget?.coffeeCups} coffee = ${formatCurrency(deleteTarget?.totalAmount)})? Pending balance will update immediately.`}
        confirmText="Delete Entry"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};

export default EntriesPage;

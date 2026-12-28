import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import {
  formatCurrencyFull,
  getTodayInputDate,
  roundMoney,
  toInputDate,
} from "../services/format";
import { CloseIcon } from "./Icons";
import { ButtonSpinner } from "./LoadingSpinner";

const EntryFormModal = ({
  open,
  companies = [],
  entry = null,
  defaultCompanyId = "",
  onClose,
  onSaved,
}) => {
  const { defaults } = useAuth();
  const isEdit = Boolean(entry?._id);

  const [form, setForm] = useState({
    company: "",
    date: getTodayInputDate(),
    teaCups: "0",
    coffeeCups: "0",
    teaPrice: String(defaults.defaultTeaPrice ?? 10),
    coffeePrice: String(defaults.defaultCoffeePrice ?? 20),
    notes: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    setError("");
    if (entry) {
      setForm({
        company: entry.company?._id || entry.company || "",
        date: toInputDate(entry.date),
        teaCups: String(entry.teaCups ?? 0),
        coffeeCups: String(entry.coffeeCups ?? 0),
        teaPrice: String(entry.teaPrice ?? defaults.defaultTeaPrice ?? 10),
        coffeePrice: String(entry.coffeePrice ?? defaults.defaultCoffeePrice ?? 20),
        notes: entry.notes || "",
      });
    } else {
      const selectedCompany = companies.find((c) => c._id === defaultCompanyId);
      setForm({
        company: defaultCompanyId || "",
        date: getTodayInputDate(),
        teaCups: "",
        coffeeCups: "",
        teaPrice: String(
          selectedCompany?.defaultTeaPrice ?? defaults.defaultTeaPrice ?? 10
        ),
        coffeePrice: String(
          selectedCompany?.defaultCoffeePrice ?? defaults.defaultCoffeePrice ?? 20
        ),
        notes: "",
      });
    }
  }, [open, entry, defaultCompanyId, companies, defaults]);

  if (!open) return null;

  const teaCups = Number(form.teaCups) || 0;
  const coffeeCups = Number(form.coffeeCups) || 0;
  const teaPrice = Number(form.teaPrice) || 0;
  const coffeePrice = Number(form.coffeePrice) || 0;
  const teaAmount = roundMoney(teaCups * teaPrice);
  const coffeeAmount = roundMoney(coffeeCups * coffeePrice);
  const totalAmount = roundMoney(teaAmount + coffeeAmount);

  const handleCompanyChange = (e) => {
    const companyId = e.target.value;
    const found = companies.find((c) => c._id === companyId);
    setForm((prev) => ({
      ...prev,
      company: companyId,
      teaPrice:
        !isEdit && found?.defaultTeaPrice != null
          ? String(found.defaultTeaPrice)
          : !isEdit
          ? String(defaults.defaultTeaPrice ?? 10)
          : prev.teaPrice,
      coffeePrice:
        !isEdit && found?.defaultCoffeePrice != null
          ? String(found.defaultCoffeePrice)
          : !isEdit
          ? String(defaults.defaultCoffeePrice ?? 20)
          : prev.coffeePrice,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!form.company) {
      setError("Please select a company.");
      return;
    }
    if (teaCups + coffeeCups <= 0) {
      setError("Please enter at least 1 tea cup or coffee cup.");
      return;
    }
    if (!Number.isInteger(teaCups) || !Number.isInteger(coffeeCups) || teaCups < 0 || coffeeCups < 0) {
      setError("Cup counts must be non-negative whole numbers.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        company: form.company,
        date: form.date,
        teaCups,
        coffeeCups,
        teaPrice,
        coffeePrice,
        notes: form.notes.trim(),
      };

      const res = isEdit
        ? await api.put(`/entries/${entry._id}`, payload)
        : await api.post("/entries", payload);

      onSaved(res.data.data, res.data.message, isEdit);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const selectableCompanies = isEdit
    ? companies
    : companies.filter((c) => c.status === "active");

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div className="modal-card">
        <div className="modal-header">
          <h3>{isEdit ? "Edit Tea & Coffee Entry" : "Add Tea & Coffee Entry"}</h3>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            disabled={saving}
            aria-label="Close modal"
          >
            <CloseIcon size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="modal-body form-grid">
            {error && <div className="alert alert-error span-2">{error}</div>}

            <div className="form-group">
              <label htmlFor="modal-entry-company">
                Select Company <span className="req">*</span>
              </label>
              <select
                id="modal-entry-company"
                value={form.company}
                onChange={handleCompanyChange}
                required
              >
                <option value="">-- Choose company --</option>
                {selectableCompanies.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} {c.status === "inactive" ? "(Inactive)" : ""}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="modal-entry-date">
                Date <span className="req">*</span>
              </label>
              <input
                id="modal-entry-date"
                type="date"
                value={form.date}
                onChange={(e) => setForm((p) => ({ ...p, date: e.target.value }))}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="modal-entry-tea">Number of Tea Cups</label>
              <input
                id="modal-entry-tea"
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={form.teaCups}
                onChange={(e) => setForm((p) => ({ ...p, teaCups: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label htmlFor="modal-entry-tea-price">Tea Price / Cup (₹)</label>
              <input
                id="modal-entry-tea-price"
                type="number"
                min="0"
                step="0.5"
                value={form.teaPrice}
                onChange={(e) => setForm((p) => ({ ...p, teaPrice: e.target.value }))}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="modal-entry-coffee">Number of Coffee Cups</label>
              <input
                id="modal-entry-coffee"
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={form.coffeeCups}
                onChange={(e) => setForm((p) => ({ ...p, coffeeCups: e.target.value }))}
              />
            </div>

            <div className="form-group">
              <label htmlFor="modal-entry-coffee-price">Coffee Price / Cup (₹)</label>
              <input
                id="modal-entry-coffee-price"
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

            <div className="form-group span-2">
              <label htmlFor="modal-entry-notes">Notes (optional)</label>
              <input
                id="modal-entry-notes"
                type="text"
                placeholder="e.g., Morning batch / meeting order"
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
              />
            </div>

            <div className="calc-preview span-2">
              <div className="calc-row">
                <span>
                  Tea ({teaCups} × ₹{teaPrice})
                </span>
                <strong>{formatCurrencyFull(teaAmount)}</strong>
              </div>
              <div className="calc-row">
                <span>
                  Coffee ({coffeeCups} × ₹{coffeePrice})
                </span>
                <strong>{formatCurrencyFull(coffeeAmount)}</strong>
              </div>
              <div className="calc-row calc-total">
                <span>Total Amount</span>
                <strong>{formatCurrencyFull(totalAmount)}</strong>
              </div>
              <p className="calc-note">
                Prices are saved with this bill so future rate changes never alter past invoices.
              </p>
            </div>
          </div>

          <div className="modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={onClose}
              disabled={saving}
            >
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving && <ButtonSpinner />}
              {isEdit ? "Update Entry" : "Save Entry"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default EntryFormModal;

import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../services/api";
import { CloseIcon } from "./Icons";
import { ButtonSpinner } from "./LoadingSpinner";

const INITIAL = {
  name: "",
  contactPerson: "",
  phone: "",
  address: "",
  status: "active",
  defaultTeaPrice: "",
  defaultCoffeePrice: "",
  notes: "",
};

const CompanyFormModal = ({ open, company, onClose, onSaved }) => {
  const [form, setForm] = useState(INITIAL);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const isEdit = Boolean(company?._id);

  useEffect(() => {
    if (!open) return;
    setError("");
    if (company) {
      setForm({
        name: company.name || "",
        contactPerson: company.contactPerson || "",
        phone: company.phone || "",
        address: company.address || "",
        status: company.status || "active",
        defaultTeaPrice:
          company.defaultTeaPrice !== null && company.defaultTeaPrice !== undefined
            ? String(company.defaultTeaPrice)
            : "",
        defaultCoffeePrice:
          company.defaultCoffeePrice !== null &&
          company.defaultCoffeePrice !== undefined
            ? String(company.defaultCoffeePrice)
            : "",
        notes: company.notes || "",
      });
    } else {
      setForm(INITIAL);
    }
  }, [open, company]);

  if (!open) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");

    if (!form.name.trim() || form.name.trim().length < 2) {
      setError("Company name must be at least 2 characters.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        contactPerson: form.contactPerson.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        status: form.status,
        defaultTeaPrice: form.defaultTeaPrice === "" ? null : Number(form.defaultTeaPrice),
        defaultCoffeePrice:
          form.defaultCoffeePrice === "" ? null : Number(form.defaultCoffeePrice),
        notes: form.notes.trim(),
      };

      const res = isEdit
        ? await api.put(`/companies/${company._id}`, payload)
        : await api.post("/companies", payload);

      onSaved(res.data.data, res.data.message, isEdit);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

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
          <h3>{isEdit ? "Edit Company" : "Add New Company"}</h3>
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

            <div className="form-group span-2">
              <label htmlFor="company-name">
                Company Name <span className="req">*</span>
              </label>
              <input
                id="company-name"
                name="name"
                type="text"
                placeholder="e.g., BrightTech Solutions"
                value={form.name}
                onChange={handleChange}
                required
                autoFocus
              />
            </div>

            <div className="form-group">
              <label htmlFor="company-contact">Contact Person</label>
              <input
                id="company-contact"
                name="contactPerson"
                type="text"
                placeholder="e.g., Rahul Sharma"
                value={form.contactPerson}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label htmlFor="company-phone">Mobile Number</label>
              <input
                id="company-phone"
                name="phone"
                type="tel"
                placeholder="e.g., 9876543210"
                value={form.phone}
                onChange={handleChange}
              />
            </div>

            <div className="form-group span-2">
              <label htmlFor="company-address">Address</label>
              <input
                id="company-address"
                name="address"
                type="text"
                placeholder="Office / floor / building address"
                value={form.address}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label htmlFor="company-tea-rate">Default Tea Price (₹)</label>
              <input
                id="company-tea-rate"
                name="defaultTeaPrice"
                type="number"
                min="0"
                step="0.5"
                placeholder="Optional override"
                value={form.defaultTeaPrice}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label htmlFor="company-coffee-rate">Default Coffee Price (₹)</label>
              <input
                id="company-coffee-rate"
                name="defaultCoffeePrice"
                type="number"
                min="0"
                step="0.5"
                placeholder="Optional override"
                value={form.defaultCoffeePrice}
                onChange={handleChange}
              />
            </div>

            <div className="form-group">
              <label htmlFor="company-status">Status</label>
              <select
                id="company-status"
                name="status"
                value={form.status}
                onChange={handleChange}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive (Archived)</option>
              </select>
            </div>

            <div className="form-group">
              <label htmlFor="company-notes">Notes</label>
              <input
                id="company-notes"
                name="notes"
                type="text"
                placeholder="Optional billing notes"
                value={form.notes}
                onChange={handleChange}
              />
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
              {isEdit ? "Save Changes" : "Add Company"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CompanyFormModal;

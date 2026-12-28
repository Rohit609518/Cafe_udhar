import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../services/api";
import { formatCurrencyFull, getTodayInputDate } from "../services/format";
import ConfirmModal from "./ConfirmModal";
import { CloseIcon } from "./Icons";
import { ButtonSpinner } from "./LoadingSpinner";

const METHODS = ["Cash", "UPI", "Bank"];

const PaymentFormModal = ({
  open,
  companies = [],
  defaultCompanyId = "",
  defaultPendingBalance = null,
  onClose,
  onSaved,
}) => {
  const [form, setForm] = useState({
    company: "",
    amount: "",
    date: getTodayInputDate(),
    method: "UPI",
    reference: "",
    notes: "",
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [overpayConfirm, setOverpayConfirm] = useState(null);

  useEffect(() => {
    if (!open) return;
    setError("");
    setOverpayConfirm(null);
    setForm({
      company: defaultCompanyId || "",
      amount: "",
      date: getTodayInputDate(),
      method: "UPI",
      reference: "",
      notes: "",
    });
  }, [open, defaultCompanyId]);

  if (!open) return null;

  const selectedCompany = companies.find((c) => c._id === form.company);
  const pendingBalance =
    form.company === defaultCompanyId && defaultPendingBalance !== null
      ? Number(defaultPendingBalance)
      : Number(selectedCompany?.pendingBalance ?? 0);

  const submitPayment = async (confirmOverpayment = false) => {
    setError("");
    const amount = Number(form.amount);
    if (!form.company) {
      setError("Please select a company.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Please enter a valid payment amount greater than 0.");
      return;
    }

    setSaving(true);
    try {
      const res = await api.post("/payments", {
        company: form.company,
        amount,
        date: form.date,
        method: form.method,
        reference: form.reference.trim(),
        notes: form.notes.trim(),
        confirmOverpayment,
      });
      setOverpayConfirm(null);
      onSaved(res.data.data, res.data.message);
    } catch (err) {
      if (
        err?.response?.status === 409 &&
        err?.response?.data?.code === "OVERPAYMENT_CONFIRMATION_REQUIRED"
      ) {
        setOverpayConfirm(err.response.data);
      } else {
        setError(getErrorMessage(err));
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div
        className="modal-backdrop no-print"
        role="dialog"
        aria-modal="true"
        onClick={(e) => {
          if (e.target === e.currentTarget && !saving && !overpayConfirm) onClose();
        }}
      >
        <div className="modal-card">
          <div className="modal-header">
            <h3>Record Payment Received</h3>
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

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitPayment(false);
            }}
          >
            <div className="modal-body form-grid">
              {error && <div className="alert alert-error span-2">{error}</div>}

              <div className="form-group span-2">
                <label htmlFor="modal-pay-company">
                  Company <span className="req">*</span>
                </label>
                <select
                  id="modal-pay-company"
                  value={form.company}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, company: e.target.value }))
                  }
                  required
                >
                  <option value="">-- Choose company --</option>
                  {companies.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {form.company && (
                <div className="balance-banner span-2">
                  <div>
                    <span className="balance-label">Current Pending Udhaar</span>
                    <strong
                      className={
                        pendingBalance > 0 ? "text-danger" : "text-success"
                      }
                    >
                      {formatCurrencyFull(pendingBalance)}
                    </strong>
                  </div>
                  {pendingBalance > 0 && (
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        setForm((p) => ({
                          ...p,
                          amount: String(pendingBalance),
                        }))
                      }
                    >
                      Pay Full Balance
                    </button>
                  )}
                </div>
              )}

              <div className="form-group">
                <label htmlFor="modal-pay-amount">
                  Amount Received (₹) <span className="req">*</span>
                </label>
                <input
                  id="modal-pay-amount"
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Enter amount"
                  value={form.amount}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, amount: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label htmlFor="modal-pay-date">
                  Payment Date <span className="req">*</span>
                </label>
                <input
                  id="modal-pay-date"
                  type="date"
                  value={form.date}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, date: e.target.value }))
                  }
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
                <label htmlFor="modal-pay-ref">Reference / UTR (optional)</label>
                <input
                  id="modal-pay-ref"
                  type="text"
                  placeholder="e.g., UPI Ref / Txn ID"
                  value={form.reference}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, reference: e.target.value }))
                  }
                />
              </div>

              <div className="form-group">
                <label htmlFor="modal-pay-notes">Notes (optional)</label>
                <input
                  id="modal-pay-notes"
                  type="text"
                  placeholder="e.g., Part payment"
                  value={form.notes}
                  onChange={(e) =>
                    setForm((p) => ({ ...p, notes: e.target.value }))
                  }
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
              <button type="submit" className="btn btn-success" disabled={saving}>
                {saving && <ButtonSpinner />}
                Save Payment
              </button>
            </div>
          </form>
        </div>
      </div>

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
    </>
  );
};

export default PaymentFormModal;

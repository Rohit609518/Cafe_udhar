import { useEffect } from "react";
import { AlertIcon, CloseIcon } from "./Icons";
import { ButtonSpinner } from "./LoadingSpinner";

const ConfirmModal = ({
  open,
  title,
  message,
  details,
  confirmText = "Confirm",
  cancelText = "Cancel",
  variant = "danger",
  loading = false,
  onConfirm,
  onCancel,
}) => {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape" && !loading) onCancel();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !loading) onCancel();
      }}
    >
      <div className="modal-card modal-sm">
        <div className="modal-header">
          <div className="confirm-title-row">
            <span className={`confirm-icon-wrap confirm-${variant}`}>
              <AlertIcon size={20} />
            </span>
            <h3 id="confirm-modal-title">{title}</h3>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onCancel}
            disabled={loading}
            aria-label="Close dialog"
          >
            <CloseIcon size={18} />
          </button>
        </div>
        <div className="modal-body">
          <p className="confirm-message">{message}</p>
          {details && <div className="confirm-details">{details}</div>}
        </div>
        <div className="modal-footer">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onCancel}
            disabled={loading}
          >
            {cancelText}
          </button>
          <button
            type="button"
            className={`btn btn-${variant === "warning" ? "warning" : variant === "primary" ? "primary" : "danger"}`}
            onClick={onConfirm}
            disabled={loading}
          >
            {loading && <ButtonSpinner />}
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmModal;

import { AlertIcon, CheckCircleIcon, CloseIcon } from "./Icons";

const ToastContainer = ({ toasts, onDismiss }) => {
  if (!toasts.length) return null;

  return (
    <div className="toast-container no-print" role="region" aria-label="Notifications">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.type}`} role="alert">
          <span className="toast-icon">
            {t.type === "success" ? (
              <CheckCircleIcon size={18} />
            ) : (
              <AlertIcon size={18} />
            )}
          </span>
          <span className="toast-message">{t.message}</span>
          <button
            type="button"
            className="toast-close"
            onClick={() => onDismiss(t.id)}
            aria-label="Dismiss notification"
          >
            <CloseIcon size={16} />
          </button>
        </div>
      ))}
    </div>
  );
};

export default ToastContainer;

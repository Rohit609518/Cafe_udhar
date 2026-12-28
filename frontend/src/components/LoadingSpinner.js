import { CupIcon } from "./Icons";

export const PageLoader = ({ message = "Loading ledger data..." }) => (
  <div className="page-loader">
    <div className="loader-cup">
      <CupIcon size={28} />
    </div>
    <p>{message}</p>
  </div>
);

export const ButtonSpinner = () => (
  <span className="btn-spinner" aria-hidden="true" />
);

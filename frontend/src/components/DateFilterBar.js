import { CalendarIcon } from "./Icons";

const PRESETS = [
  { key: "today", label: "Today" },
  { key: "this_month", label: "This Month" },
  { key: "previous_month", label: "Previous Month" },
  { key: "custom", label: "Custom Range" },
];

const DateFilterBar = ({
  filter,
  startDate,
  endDate,
  onFilterChange,
  onStartDateChange,
  onEndDateChange,
  includeAll = false,
  children,
}) => {
  const presets = includeAll
    ? [{ key: "all", label: "All Time" }, ...PRESETS]
    : PRESETS;

  return (
    <div className="date-filter-bar no-print">
      <div className="filter-pills" role="tablist" aria-label="Date range presets">
        {presets.map((p) => (
          <button
            key={p.key}
            type="button"
            className={`filter-pill ${filter === p.key ? "active" : ""}`}
            onClick={() => onFilterChange(p.key)}
          >
            {p.label}
          </button>
        ))}
      </div>

      {filter === "custom" && (
        <div className="custom-date-inputs">
          <label className="inline-date-field">
            <CalendarIcon size={15} />
            <span>From</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => onStartDateChange(e.target.value)}
            />
          </label>
          <label className="inline-date-field">
            <CalendarIcon size={15} />
            <span>To</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => onEndDateChange(e.target.value)}
            />
          </label>
        </div>
      )}

      {children && <div className="filter-extra">{children}</div>}
    </div>
  );
};

export default DateFilterBar;

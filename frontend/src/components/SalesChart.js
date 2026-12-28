import { useState } from "react";
import { formatCurrency } from "../services/format";

// Responsive SVG grouped bar chart with interactive tooltip (no bloated charting library needed)
const SalesChart = ({
  data = [],
  primaryKey = "sales",
  secondaryKey = "payments",
  primaryLabel = "Sales",
  secondaryLabel = "Payments",
  labelKey = "label",
  emptyText = "No sales data recorded for this period yet.",
}) => {
  const [hoveredIdx, setHoveredIdx] = useState(null);

  if (!data || data.length === 0) {
    return <div className="chart-empty">{emptyText}</div>;
  }

  const maxVal = Math.max(
    100,
    ...data.map((d) => Math.max(Number(d[primaryKey]) || 0, Number(d[secondaryKey]) || 0))
  );
  // Round ceiling cleanly
  const niceMax = Math.ceil(maxVal / 100) * 100;

  const width = 680;
  const height = 250;
  const padLeft = 58;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 42;
  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const groupW = chartW / data.length;
  const barW = Math.min(24, Math.max(6, groupW * 0.3));
  const gap = Math.min(6, barW * 0.25);

  const yTicks = [0, 0.25, 0.5, 0.75, 1];
  const hovered = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="sales-chart-wrap">
      <div className="chart-legend">
        <span className="legend-item">
          <i className="legend-dot primary" />
          {primaryLabel}
        </span>
        <span className="legend-item">
          <i className="legend-dot secondary" />
          {secondaryLabel}
        </span>
      </div>

      <div className="chart-svg-container">
        <svg viewBox={`0 0 ${width} ${height}`} className="chart-svg" role="img" aria-label={`${primaryLabel} vs ${secondaryLabel} chart`}>
          {yTicks.map((t) => {
            const y = padTop + chartH - t * chartH;
            const val = Math.round(niceMax * t);
            return (
              <g key={t}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#E8DCCD"
                  strokeDasharray={t === 0 ? "0" : "4 4"}
                  strokeWidth="1"
                />
                <text
                  x={padLeft - 8}
                  y={y + 4}
                  textAnchor="end"
                  fontSize="11"
                  fill="#7A6658"
                >
                  {val >= 1000 ? `₹${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}k` : `₹${val}`}
                </text>
              </g>
            );
          })}

          {data.map((d, idx) => {
            const primaryVal = Number(d[primaryKey]) || 0;
            const secondaryVal = Number(d[secondaryKey]) || 0;
            const pH = (primaryVal / niceMax) * chartH;
            const sH = (secondaryVal / niceMax) * chartH;
            const centerX = padLeft + idx * groupW + groupW / 2;
            const isHovered = hoveredIdx === idx;
            const rawLabel = String(d[labelKey] || "");
            const showLabel =
              data.length <= 12 || idx % Math.ceil(data.length / 8) === 0 || idx === data.length - 1;

            return (
              <g
                key={idx}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
                style={{ cursor: "pointer" }}
              >
                {isHovered && (
                  <rect
                    x={padLeft + idx * groupW + 2}
                    y={padTop}
                    width={groupW - 4}
                    height={chartH}
                    rx="6"
                    fill="#F2EAE0"
                    opacity="0.7"
                  />
                )}
                <rect
                  x={centerX - barW - gap / 2}
                  y={padTop + chartH - pH}
                  width={barW}
                  height={Math.max(primaryVal > 0 ? 3 : 0, pH)}
                  rx="4"
                  fill={isHovered ? "#3A1F12" : "#5B3420"}
                />
                <rect
                  x={centerX + gap / 2}
                  y={padTop + chartH - sH}
                  width={barW}
                  height={Math.max(secondaryVal > 0 ? 3 : 0, sH)}
                  rx="4"
                  fill={isHovered ? "#14613B" : "#1D7A4C"}
                />
                {showLabel && (
                  <text
                    x={centerX}
                    y={height - 16}
                    textAnchor="middle"
                    fontSize="11"
                    fill={isHovered ? "#2C1A10" : "#6E5A4E"}
                    fontWeight={isHovered ? "700" : "500"}
                  >
                    {rawLabel.length > 7 ? rawLabel.slice(5) : rawLabel}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {hovered && (
          <div className="chart-tooltip">
            <strong>{hovered.fullLabel || hovered[labelKey]}</strong>
            <div>
              <span className="dot-p" /> {primaryLabel}:{" "}
              <b>{formatCurrency(hovered[primaryKey])}</b>
            </div>
            <div>
              <span className="dot-s" /> {secondaryLabel}:{" "}
              <b>{formatCurrency(hovered[secondaryKey])}</b>
            </div>
            {typeof hovered.teaCups === "number" && (
              <div className="tooltip-cups">
                Tea: {hovered.teaCups} • Coffee: {hovered.coffeeCups}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default SalesChart;

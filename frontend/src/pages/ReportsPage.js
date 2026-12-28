import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { getErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";
import {
  downloadCsvBlob,
  formatCurrency,
  formatCurrencyFull,
  formatDate,
  formatNumber,
  getCurrentMonthInput,
  getTodayInputDate,
} from "../services/format";
import { DownloadIcon, PrintIcon } from "../components/Icons";
import { PageLoader } from "../components/LoadingSpinner";
import DateFilterBar from "../components/DateFilterBar";
import SalesChart from "../components/SalesChart";

const ReportsPage = () => {
  const toast = useToast();

  const [companies, setCompanies] = useState([]);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  const [dateFilter, setDateFilter] = useState("this_month");
  const [month, setMonth] = useState(getCurrentMonthInput());
  const [startDate, setStartDate] = useState(getTodayInputDate());
  const [endDate, setEndDate] = useState(getTodayInputDate());
  const [selectedCompany, setSelectedCompany] = useState("all");

  const buildParams = useCallback(() => {
    const params = { company: selectedCompany };
    if (dateFilter === "month") {
      params.month = month;
    } else if (dateFilter === "custom") {
      params.filter = "custom";
      params.startDate = startDate;
      params.endDate = endDate;
    } else {
      params.filter = dateFilter;
    }
    return params;
  }, [dateFilter, month, startDate, endDate, selectedCompany]);

  const loadCompanies = useCallback(async () => {
    try {
      const { data } = await api.get("/companies");
      setCompanies(data.data || []);
    } catch {
      // Non-blocking
    }
  }, []);

  const loadReport = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await api.get("/reports/monthly", {
        params: buildParams(),
      });
      setReport(data.data);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [buildParams, toast]);

  useEffect(() => {
    loadCompanies();
  }, [loadCompanies]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const res = await api.get("/reports/export/csv", {
        params: buildParams(),
        responseType: "blob",
      });
      const label =
        report?.appliedRange?.startDate && report?.appliedRange?.endDate
          ? `${report.appliedRange.startDate}_to_${report.appliedRange.endDate}`
          : dateFilter;
      downloadCsvBlob(res.data, `my-cafe-ledger-report-${label}.csv`);
      toast.success("Excel/CSV report downloaded!");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to export report."));
    } finally {
      setExporting(false);
    }
  };

  const s = report?.summary || {};
  const companyWise = report?.companyWise || [];
  const dailyChart = (report?.dailyBreakdown || []).map((d) => ({
    ...d,
    label: d.date,
    fullLabel: formatDate(d.date),
  }));

  return (
    <div className="page-stack">
      <div className="print-only print-header">
        <h1>My Cafe Ledger — Monthly Report</h1>
        <p>
          Period: <strong>{report?.appliedRange?.label}</strong>
          {report?.appliedRange?.startDate
            ? ` (${report.appliedRange.startDate} to ${report.appliedRange.endDate})`
            : ""}{" "}
          • Generated {formatDate(new Date())}
        </p>
      </div>

      <div className="page-header-row no-print">
        <div>
          <h2 className="page-heading">Monthly Reports</h2>
          <p className="page-subheading">
            Analyze tea &amp; coffee consumption, sales, collections, and export Excel/CSV reports.
          </p>
        </div>
        <div className="action-btn-group">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => window.print()}
          >
            <PrintIcon size={16} />
            <span>Print Report</span>
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={handleExportCsv}
            disabled={exporting || loading}
          >
            <DownloadIcon size={16} />
            <span>{exporting ? "Exporting..." : "Export Excel / CSV"}</span>
          </button>
        </div>
      </div>

      {/* Filters Card */}
      <div className="card toolbar-card-stack no-print">
        <DateFilterBar
          filter={dateFilter}
          startDate={startDate}
          endDate={endDate}
          onFilterChange={setDateFilter}
          onStartDateChange={setStartDate}
          onEndDateChange={setEndDate}
        >
          <label className="inline-date-field">
            <span>Month</span>
            <input
              type="month"
              value={month}
              onChange={(e) => {
                setMonth(e.target.value);
                setDateFilter("month");
              }}
            />
          </label>
        </DateFilterBar>

        <div className="toolbar-row">
          <div className="range-caption">
            Showing:{" "}
            <strong>
              {report?.appliedRange?.label || "This Month"}
              {report?.appliedRange?.startDate &&
                ` (${formatDate(report.appliedRange.startDate)} – ${formatDate(report.appliedRange.endDate)})`}
            </strong>
          </div>
          <select
            className="toolbar-select"
            value={selectedCompany}
            onChange={(e) => setSelectedCompany(e.target.value)}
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

      {loading ? (
        <PageLoader message="Generating report..." />
      ) : (
        <>
          {/* Summary KPI Grid */}
          <div className="kpi-grid kpi-grid-4">
            <div className="kpi-card compact">
              <div className="kpi-body">
                <span className="kpi-label">Total Tea Cups</span>
                <strong className="kpi-value">{formatNumber(s.totalTeaCups)}</strong>
                <span className="kpi-sub">
                  Tea Sales: {formatCurrency(s.totalTeaSales)}
                </span>
              </div>
            </div>
            <div className="kpi-card compact">
              <div className="kpi-body">
                <span className="kpi-label">Total Coffee Cups</span>
                <strong className="kpi-value">{formatNumber(s.totalCoffeeCups)}</strong>
                <span className="kpi-sub">
                  Coffee Sales: {formatCurrency(s.totalCoffeeSales)}
                </span>
              </div>
            </div>
            <div className="kpi-card compact">
              <div className="kpi-body">
                <span className="kpi-label">Period Sales</span>
                <strong className="kpi-value">
                  {formatCurrency(s.totalMonthlySales)}
                </strong>
                <span className="kpi-sub">Tea + Coffee billed</span>
              </div>
            </div>
            <div className="kpi-card compact kpi-card-green">
              <div className="kpi-body">
                <span className="kpi-label">Payments Received</span>
                <strong className="kpi-value text-success">
                  {formatCurrency(s.totalPayments)}
                </strong>
                <span className="kpi-sub">Collected in selected range</span>
              </div>
            </div>
          </div>

          <div className="kpi-grid kpi-grid-2-wide">
            <div className="kpi-card compact kpi-card-red">
              <div className="kpi-body">
                <span className="kpi-label">Period Pending Udhaar (Sales − Payments)</span>
                <strong
                  className={`kpi-value ${
                    (s.totalPendingUdhaar || 0) > 0 ? "text-danger" : "text-success"
                  }`}
                >
                  {formatCurrencyFull(s.totalPendingUdhaar)}
                </strong>
                <span className="kpi-sub">Net balance added/cleared in this period</span>
              </div>
            </div>
            <div className="kpi-card compact">
              <div className="kpi-body">
                <span className="kpi-label">Cumulative Outstanding Udhaar (All-Time)</span>
                <strong
                  className={`kpi-value ${
                    (s.cumulativePendingUdhaar || 0) > 0
                      ? "text-danger"
                      : "text-success"
                  }`}
                >
                  {formatCurrencyFull(s.cumulativePendingUdhaar)}
                </strong>
                <span className="kpi-sub">Total unpaid balance across selected companies</span>
              </div>
            </div>
          </div>

          {/* Daily Trend Chart */}
          <div className="card no-print">
            <div className="card-header">
              <div>
                <h3>Daily Sales vs Payments</h3>
                <p className="card-subtitle">Activity within the selected date range</p>
              </div>
            </div>
            <SalesChart
              data={dailyChart}
              primaryKey="totalSales"
              secondaryKey="totalPayments"
              primaryLabel="Sales"
              secondaryLabel="Payments"
              labelKey="label"
              emptyText="No daily activity found for the selected range."
            />
          </div>

          {/* Company-wise Monthly Report Table */}
          <div className="card">
            <div className="card-header">
              <div>
                <h3>Company-wise Report</h3>
                <p className="card-subtitle">
                  Detailed consumption, billing, payments, and udhaar breakdown
                </p>
              </div>
            </div>

            {companyWise.length === 0 ? (
              <p className="muted-empty">No companies matched this report filter.</p>
            ) : (
              <div className="table-responsive">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Company</th>
                      <th className="num">Tea Cups</th>
                      <th className="num">Coffee Cups</th>
                      <th className="num">Tea Sales</th>
                      <th className="num">Coffee Sales</th>
                      <th className="num">Total Sales</th>
                      <th className="num">Payments</th>
                      <th className="num">Period Net</th>
                      <th className="num">All-Time Due</th>
                      <th className="text-right no-print">Statement</th>
                    </tr>
                  </thead>
                  <tbody>
                    {companyWise.map((row) => (
                      <tr key={row.companyId}>
                        <td>
                          <Link
                            to={`/companies/${row.companyId}`}
                            className="company-link"
                          >
                            <strong>{row.companyName}</strong>
                            {row.status === "inactive" && <small>Archived</small>}
                          </Link>
                        </td>
                        <td className="num">{formatNumber(row.teaCups)}</td>
                        <td className="num">{formatNumber(row.coffeeCups)}</td>
                        <td className="num">{formatCurrency(row.teaSales)}</td>
                        <td className="num">{formatCurrency(row.coffeeSales)}</td>
                        <td className="num">
                          <strong>{formatCurrency(row.totalSales)}</strong>
                        </td>
                        <td className="num text-success">
                          {formatCurrency(row.totalPayments)}
                        </td>
                        <td className="num">
                          <span
                            className={
                              row.pendingBalance > 0
                                ? "text-danger"
                                : row.pendingBalance < 0
                                ? "text-success"
                                : ""
                            }
                          >
                            {formatCurrency(row.pendingBalance)}
                          </span>
                        </td>
                        <td className="num">
                          <span
                            className={`amount-pill ${
                              row.cumulativePendingBalance > 0
                                ? "pill-danger"
                                : "pill-success"
                            }`}
                          >
                            {formatCurrency(row.cumulativePendingBalance)}
                          </span>
                        </td>
                        <td className="text-right no-print">
                          <Link
                            to={`/companies/${row.companyId}`}
                            className="btn btn-secondary btn-xs"
                          >
                            Print / View
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td>
                        <strong>TOTAL</strong>
                      </td>
                      <td className="num">
                        <strong>{formatNumber(s.totalTeaCups)}</strong>
                      </td>
                      <td className="num">
                        <strong>{formatNumber(s.totalCoffeeCups)}</strong>
                      </td>
                      <td className="num">
                        <strong>{formatCurrency(s.totalTeaSales)}</strong>
                      </td>
                      <td className="num">
                        <strong>{formatCurrency(s.totalCoffeeSales)}</strong>
                      </td>
                      <td className="num">
                        <strong>{formatCurrency(s.totalMonthlySales)}</strong>
                      </td>
                      <td className="num text-success">
                        <strong>{formatCurrency(s.totalPayments)}</strong>
                      </td>
                      <td className="num">
                        <strong>{formatCurrency(s.totalPendingUdhaar)}</strong>
                      </td>
                      <td className="num">
                        <strong className="text-danger">
                          {formatCurrency(s.cumulativePendingUdhaar)}
                        </strong>
                      </td>
                      <td className="no-print" />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default ReportsPage;

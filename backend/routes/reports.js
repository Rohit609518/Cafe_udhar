const express = require("express");
const mongoose = require("mongoose");
const Company = require("../models/Company");
const Entry = require("../models/Entry");
const Payment = require("../models/Payment");
const { protect } = require("../middleware/auth");
const {
  roundCurrency,
  calculatePendingBalance,
  getDateRangeFromFilter,
  buildDateMatch,
  getCompaniesFinancialMap,
  escapeCsvCell,
  toIsoDateString,
  isValidObjectId,
  asyncHandler,
} = require("../utils/calculations");

const router = express.Router();

router.use(protect);

const MONTH_NAMES = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

// Build last N months keys (YYYY-MM)
const getLastNMonths = (count = 6) => {
  const result = [];
  const now = new Date();
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
    const y = d.getUTCFullYear();
    const m = d.getUTCMonth();
    const key = `${y}-${String(m + 1).padStart(2, "0")}`;
    result.push({
      key,
      label: `${MONTH_NAMES[m]} ${String(y).slice(-2)}`,
      fullLabel: `${MONTH_NAMES[m]} ${y}`,
    });
  }
  return result;
};

// GET /api/reports/dashboard — Complete dashboard KPIs, charts, summaries, recent activity
router.get(
  "/dashboard",
  asyncHandler(async (_req, res) => {
    const monthsList = getLastNMonths(6);
    const [firstYear, firstMonth] = monthsList[0].key.split("-").map(Number);
    const trendStart = new Date(Date.UTC(firstYear, firstMonth - 1, 1, 0, 0, 0, 0));

    const thisMonthRange = getDateRangeFromFilter({ filter: "this_month" });
    const todayRange = getDateRangeFromFilter({ filter: "today" });

    const [
      companies,
      allTimeEntriesAgg,
      allTimePaymentsAgg,
      thisMonthEntriesAgg,
      thisMonthPaymentsAgg,
      todayEntriesAgg,
      monthlyEntriesTrend,
      monthlyPaymentsTrend,
      paymentMethodAgg,
      allTimeFinMap,
      recentEntries,
      recentPayments,
    ] = await Promise.all([
      Company.find().sort({ name: 1 }).lean(),
      Entry.aggregate([
        {
          $group: {
            _id: null,
            totalTeaCups: { $sum: "$teaCups" },
            totalCoffeeCups: { $sum: "$coffeeCups" },
            totalTeaSales: { $sum: "$teaAmount" },
            totalCoffeeSales: { $sum: "$coffeeAmount" },
            totalSales: { $sum: "$totalAmount" },
          },
        },
      ]),
      Payment.aggregate([
        {
          $group: {
            _id: null,
            totalPayments: { $sum: "$amount" },
          },
        },
      ]),
      Entry.aggregate([
        { $match: { date: buildDateMatch(thisMonthRange.start, thisMonthRange.end) } },
        {
          $group: {
            _id: null,
            teaCups: { $sum: "$teaCups" },
            coffeeCups: { $sum: "$coffeeCups" },
            sales: { $sum: "$totalAmount" },
          },
        },
      ]),
      Payment.aggregate([
        { $match: { date: buildDateMatch(thisMonthRange.start, thisMonthRange.end) } },
        { $group: { _id: null, payments: { $sum: "$amount" } } },
      ]),
      Entry.aggregate([
        { $match: { date: buildDateMatch(todayRange.start, todayRange.end) } },
        {
          $group: {
            _id: null,
            teaCups: { $sum: "$teaCups" },
            coffeeCups: { $sum: "$coffeeCups" },
            sales: { $sum: "$totalAmount" },
          },
        },
      ]),
      Entry.aggregate([
        { $match: { date: { $gte: trendStart } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$date" } },
            teaCups: { $sum: "$teaCups" },
            coffeeCups: { $sum: "$coffeeCups" },
            teaSales: { $sum: "$teaAmount" },
            coffeeSales: { $sum: "$coffeeAmount" },
            sales: { $sum: "$totalAmount" },
          },
        },
      ]),
      Payment.aggregate([
        { $match: { date: { $gte: trendStart } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m", date: "$date" } },
            payments: { $sum: "$amount" },
          },
        },
      ]),
      Payment.aggregate([
        {
          $group: {
            _id: "$method",
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]),
      getCompaniesFinancialMap(),
      Entry.find()
        .populate("company", "name")
        .sort({ date: -1, createdAt: -1 })
        .limit(6)
        .lean(),
      Payment.find()
        .populate("company", "name")
        .sort({ date: -1, createdAt: -1 })
        .limit(6)
        .lean(),
    ]);

    const entryTotals = allTimeEntriesAgg[0] || {
      totalTeaCups: 0,
      totalCoffeeCups: 0,
      totalTeaSales: 0,
      totalCoffeeSales: 0,
      totalSales: 0,
    };
    const paymentTotals = allTimePaymentsAgg[0] || { totalPayments: 0 };

    const totalSales = roundCurrency(entryTotals.totalSales);
    const totalPayments = roundCurrency(paymentTotals.totalPayments);
    const totalPendingUdhaar = calculatePendingBalance(totalSales, totalPayments);

    const activeCompanies = companies.filter((c) => c.status === "active").length;

    const eTrendMap = new Map(monthlyEntriesTrend.map((x) => [x._id, x]));
    const pTrendMap = new Map(monthlyPaymentsTrend.map((x) => [x._id, x]));

    const monthlySalesChart = monthsList.map((m) => {
      const e = eTrendMap.get(m.key) || {};
      const p = pTrendMap.get(m.key) || {};
      const sales = roundCurrency(e.sales || 0);
      const payments = roundCurrency(p.payments || 0);
      return {
        month: m.key,
        label: m.label,
        fullLabel: m.fullLabel,
        teaCups: e.teaCups || 0,
        coffeeCups: e.coffeeCups || 0,
        teaSales: roundCurrency(e.teaSales || 0),
        coffeeSales: roundCurrency(e.coffeeSales || 0),
        sales,
        payments,
        pending: calculatePendingBalance(sales, payments),
      };
    });

    const companySummary = companies
      .map((c) => {
        const fin = allTimeFinMap.get(String(c._id)) || {
          totalTeaCups: 0,
          totalCoffeeCups: 0,
          totalTeaSales: 0,
          totalCoffeeSales: 0,
          totalSales: 0,
          totalPayments: 0,
          pendingBalance: 0,
          entryCount: 0,
          paymentCount: 0,
        };
        return {
          _id: c._id,
          name: c.name,
          contactPerson: c.contactPerson,
          phone: c.phone,
          status: c.status,
          ...fin,
        };
      })
      .sort((a, b) => b.pendingBalance - a.pendingBalance || b.totalSales - a.totalSales);

    const paymentMethods = { Cash: 0, UPI: 0, Bank: 0 };
    for (const row of paymentMethodAgg) {
      if (row._id in paymentMethods) {
        paymentMethods[row._id] = roundCurrency(row.total);
      }
    }

    const thisMonthE = thisMonthEntriesAgg[0] || { teaCups: 0, coffeeCups: 0, sales: 0 };
    const thisMonthP = thisMonthPaymentsAgg[0] || { payments: 0 };
    const todayE = todayEntriesAgg[0] || { teaCups: 0, coffeeCups: 0, sales: 0 };

    return res.json({
      success: true,
      data: {
        cards: {
          totalCompanies: companies.length,
          activeCompanies,
          totalTeaCups: entryTotals.totalTeaCups,
          totalCoffeeCups: entryTotals.totalCoffeeCups,
          totalTeaSales: roundCurrency(entryTotals.totalTeaSales),
          totalCoffeeSales: roundCurrency(entryTotals.totalCoffeeSales),
          totalSales,
          totalPayments,
          totalPendingUdhaar,
        },
        quickStats: {
          today: {
            teaCups: todayE.teaCups,
            coffeeCups: todayE.coffeeCups,
            sales: roundCurrency(todayE.sales),
          },
          thisMonth: {
            teaCups: thisMonthE.teaCups,
            coffeeCups: thisMonthE.coffeeCups,
            sales: roundCurrency(thisMonthE.sales),
            payments: roundCurrency(thisMonthP.payments),
          },
        },
        monthlySalesChart,
        paymentMethods,
        companySummary,
        recentEntries,
        recentPayments,
      },
    });
  })
);

// Helper to build monthly report payload (shared by JSON and CSV export)
const buildMonthlyReportData = async ({ filter, month, startDate, endDate, company }) => {
  const range = getDateRangeFromFilter({
    filter: filter || (month ? "month" : startDate || endDate ? "custom" : "this_month"),
    month,
    startDate,
    endDate,
  });

  const companyQuery = {};
  if (company && company !== "all") {
    if (!isValidObjectId(company)) {
      const err = new Error("Invalid company filter ID.");
      err.statusCode = 400;
      throw err;
    }
    companyQuery._id = company;
  }

  const dateCond = buildDateMatch(range.start, range.end);
  const entryMatch = {};
  const paymentMatch = {};
  if (dateCond) {
    entryMatch.date = dateCond;
    paymentMatch.date = dateCond;
  }
  if (company && company !== "all") {
    const cid = new mongoose.Types.ObjectId(company);
    entryMatch.company = cid;
    paymentMatch.company = cid;
  }

  const [companies, companyEntriesAgg, companyPaymentsAgg, allTimeFinMap, dailyEntriesAgg, dailyPaymentsAgg] =
    await Promise.all([
      Company.find(companyQuery).sort({ name: 1 }).lean(),
      Entry.aggregate([
        { $match: entryMatch },
        {
          $group: {
            _id: "$company",
            teaCups: { $sum: "$teaCups" },
            coffeeCups: { $sum: "$coffeeCups" },
            teaSales: { $sum: "$teaAmount" },
            coffeeSales: { $sum: "$coffeeAmount" },
            totalSales: { $sum: "$totalAmount" },
            entryCount: { $sum: 1 },
          },
        },
      ]),
      Payment.aggregate([
        { $match: paymentMatch },
        {
          $group: {
            _id: "$company",
            totalPayments: { $sum: "$amount" },
            paymentCount: { $sum: 1 },
          },
        },
      ]),
      getCompaniesFinancialMap(),
      Entry.aggregate([
        { $match: entryMatch },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
            teaCups: { $sum: "$teaCups" },
            coffeeCups: { $sum: "$coffeeCups" },
            teaSales: { $sum: "$teaAmount" },
            coffeeSales: { $sum: "$coffeeAmount" },
            totalSales: { $sum: "$totalAmount" },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Payment.aggregate([
        { $match: paymentMatch },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$date" } },
            totalPayments: { $sum: "$amount" },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

  const eMap = new Map(companyEntriesAgg.map((r) => [String(r._id), r]));
  const pMap = new Map(companyPaymentsAgg.map((r) => [String(r._id), r]));

  const companyWise = companies.map((c) => {
    const idStr = String(c._id);
    const e = eMap.get(idStr) || {};
    const p = pMap.get(idStr) || {};
    const allTime = allTimeFinMap.get(idStr) || { pendingBalance: 0 };

    const teaCups = e.teaCups || 0;
    const coffeeCups = e.coffeeCups || 0;
    const teaSales = roundCurrency(e.teaSales || 0);
    const coffeeSales = roundCurrency(e.coffeeSales || 0);
    const totalSales = roundCurrency(e.totalSales || 0);
    const totalPayments = roundCurrency(p.totalPayments || 0);
    const periodPending = calculatePendingBalance(totalSales, totalPayments);

    return {
      companyId: c._id,
      companyName: c.name,
      contactPerson: c.contactPerson,
      phone: c.phone,
      status: c.status,
      teaCups,
      coffeeCups,
      teaSales,
      coffeeSales,
      totalSales,
      totalPayments,
      pendingBalance: periodPending,
      cumulativePendingBalance: roundCurrency(allTime.pendingBalance || 0),
      entryCount: e.entryCount || 0,
      paymentCount: p.paymentCount || 0,
    };
  });

  const totals = companyWise.reduce(
    (acc, row) => {
      acc.totalTeaCups += row.teaCups;
      acc.totalCoffeeCups += row.coffeeCups;
      acc.totalTeaSales = roundCurrency(acc.totalTeaSales + row.teaSales);
      acc.totalCoffeeSales = roundCurrency(acc.totalCoffeeSales + row.coffeeSales);
      acc.totalMonthlySales = roundCurrency(acc.totalMonthlySales + row.totalSales);
      acc.totalPayments = roundCurrency(acc.totalPayments + row.totalPayments);
      acc.cumulativePendingUdhaar = roundCurrency(
        acc.cumulativePendingUdhaar + row.cumulativePendingBalance
      );
      return acc;
    },
    {
      totalTeaCups: 0,
      totalCoffeeCups: 0,
      totalTeaSales: 0,
      totalCoffeeSales: 0,
      totalMonthlySales: 0,
      totalPayments: 0,
      totalPendingUdhaar: 0,
      cumulativePendingUdhaar: 0,
    }
  );
  totals.totalPendingUdhaar = calculatePendingBalance(
    totals.totalMonthlySales,
    totals.totalPayments
  );

  // Merge daily breakdown
  const dailyMap = new Map();
  for (const row of dailyEntriesAgg) {
    dailyMap.set(row._id, {
      date: row._id,
      teaCups: row.teaCups,
      coffeeCups: row.coffeeCups,
      teaSales: roundCurrency(row.teaSales),
      coffeeSales: roundCurrency(row.coffeeSales),
      totalSales: roundCurrency(row.totalSales),
      totalPayments: 0,
    });
  }
  for (const row of dailyPaymentsAgg) {
    const existing = dailyMap.get(row._id) || {
      date: row._id,
      teaCups: 0,
      coffeeCups: 0,
      teaSales: 0,
      coffeeSales: 0,
      totalSales: 0,
      totalPayments: 0,
    };
    existing.totalPayments = roundCurrency(row.totalPayments);
    dailyMap.set(row._id, existing);
  }
  const dailyBreakdown = Array.from(dailyMap.values()).sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  return {
    appliedRange: range,
    summary: totals,
    companyWise,
    dailyBreakdown,
  };
};

// GET /api/reports/monthly — Monthly & date-filtered report
router.get(
  "/monthly",
  asyncHandler(async (req, res) => {
    const data = await buildMonthlyReportData({
      filter: req.query.filter,
      month: req.query.month,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      company: req.query.company,
    });

    return res.json({
      success: true,
      data,
    });
  })
);

// GET /api/reports/export/csv — Download CSV/Excel-compatible monthly report
router.get(
  "/export/csv",
  asyncHandler(async (req, res) => {
    const data = await buildMonthlyReportData({
      filter: req.query.filter,
      month: req.query.month,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
      company: req.query.company,
    });

    const headers = [
      "Company Name",
      "Contact Person",
      "Mobile Number",
      "Status",
      "Tea Cups",
      "Coffee Cups",
      "Tea Sales (INR)",
      "Coffee Sales (INR)",
      "Total Sales (INR)",
      "Payments Received (INR)",
      "Period Pending (INR)",
      "Total Outstanding Udhaar (INR)",
    ];

    const lines = [headers.map(escapeCsvCell).join(",")];
    for (const row of data.companyWise) {
      lines.push(
        [
          row.companyName,
          row.contactPerson,
          row.phone,
          row.status,
          row.teaCups,
          row.coffeeCups,
          row.teaSales.toFixed(2),
          row.coffeeSales.toFixed(2),
          row.totalSales.toFixed(2),
          row.totalPayments.toFixed(2),
          row.pendingBalance.toFixed(2),
          row.cumulativePendingBalance.toFixed(2),
        ]
          .map(escapeCsvCell)
          .join(",")
      );
    }

    const s = data.summary;
    lines.push(
      [
        "TOTAL",
        "",
        "",
        "",
        s.totalTeaCups,
        s.totalCoffeeCups,
        s.totalTeaSales.toFixed(2),
        s.totalCoffeeSales.toFixed(2),
        s.totalMonthlySales.toFixed(2),
        s.totalPayments.toFixed(2),
        s.totalPendingUdhaar.toFixed(2),
        s.cumulativePendingUdhaar.toFixed(2),
      ]
        .map(escapeCsvCell)
        .join(",")
    );

    const filenameSuffix =
      data.appliedRange.startDate && data.appliedRange.endDate
        ? `${data.appliedRange.startDate}_to_${data.appliedRange.endDate}`
        : data.appliedRange.filter;

    // Prepend UTF-8 BOM so Microsoft Excel opens Rupee/Unicode text properly
    const csvContent = `\uFEFF${lines.join("\r\n")}`;
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="my-cafe-ledger-report-${filenameSuffix}.csv"`
    );
    return res.send(csvContent);
  })
);

// GET /api/reports/company/:id — Printable & exportable company statement
router.get(
  "/company/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID.",
      });
    }

    const company = await Company.findById(id).lean();
    if (!company) {
      return res.status(404).json({
        success: false,
        message: "Company not found.",
      });
    }

    const range = getDateRangeFromFilter({
      filter: req.query.filter || "all",
      month: req.query.month,
      startDate: req.query.startDate,
      endDate: req.query.endDate,
    });

    const companyObjectId = new mongoose.Types.ObjectId(id);
    const dateCond = buildDateMatch(range.start, range.end);

    const entryFilter = { company: companyObjectId };
    const paymentFilter = { company: companyObjectId };
    if (dateCond) {
      entryFilter.date = dateCond;
      paymentFilter.date = dateCond;
    }

    // Calculate opening balance if a start date is applied
    let openingBalance = 0;
    if (range.start) {
      const [prevEntries, prevPayments] = await Promise.all([
        Entry.aggregate([
          { $match: { company: companyObjectId, date: { $lt: range.start } } },
          { $group: { _id: null, total: { $sum: "$totalAmount" } } },
        ]),
        Payment.aggregate([
          { $match: { company: companyObjectId, date: { $lt: range.start } } },
          { $group: { _id: null, total: { $sum: "$amount" } } },
        ]),
      ]);
      openingBalance = calculatePendingBalance(
        prevEntries[0]?.total || 0,
        prevPayments[0]?.total || 0
      );
    }

    const [entries, payments] = await Promise.all([
      Entry.find(entryFilter).sort({ date: 1, createdAt: 1 }).lean(),
      Payment.find(paymentFilter).sort({ date: 1, createdAt: 1 }).lean(),
    ]);

    const periodSummary = entries.reduce(
      (acc, e) => {
        acc.totalTeaCups += e.teaCups;
        acc.totalCoffeeCups += e.coffeeCups;
        acc.totalTeaSales = roundCurrency(acc.totalTeaSales + e.teaAmount);
        acc.totalCoffeeSales = roundCurrency(acc.totalCoffeeSales + e.coffeeAmount);
        acc.totalSales = roundCurrency(acc.totalSales + e.totalAmount);
        return acc;
      },
      {
        totalTeaCups: 0,
        totalCoffeeCups: 0,
        totalTeaSales: 0,
        totalCoffeeSales: 0,
        totalSales: 0,
        totalPayments: 0,
        openingBalance,
        closingBalance: openingBalance,
      }
    );

    periodSummary.totalPayments = roundCurrency(
      payments.reduce((sum, p) => sum + p.amount, 0)
    );
    periodSummary.closingBalance = calculatePendingBalance(
      openingBalance + periodSummary.totalSales,
      periodSummary.totalPayments
    );

    const transactions = [
      ...entries.map((e) => ({
        _id: e._id,
        type: "entry",
        date: toIsoDateString(e.date),
        rawDate: e.date,
        createdAt: e.createdAt,
        description: `Tea: ${e.teaCups} × ₹${e.teaPrice}, Coffee: ${e.coffeeCups} × ₹${e.coffeePrice}`,
        teaCups: e.teaCups,
        coffeeCups: e.coffeeCups,
        teaPrice: e.teaPrice,
        coffeePrice: e.coffeePrice,
        debit: e.totalAmount,
        credit: 0,
        notes: e.notes || "",
      })),
      ...payments.map((p) => ({
        _id: p._id,
        type: "payment",
        date: toIsoDateString(p.date),
        rawDate: p.date,
        createdAt: p.createdAt,
        description: `Payment Received (${p.method}${p.reference ? ` • ${p.reference}` : ""})`,
        method: p.method,
        reference: p.reference || "",
        debit: 0,
        credit: p.amount,
        notes: p.notes || "",
      })),
    ].sort((a, b) => {
      const dateDiff = new Date(a.rawDate) - new Date(b.rawDate);
      if (dateDiff !== 0) return dateDiff;
      return new Date(a.createdAt) - new Date(b.createdAt);
    });

    let running = openingBalance;
    const ledger = transactions.map((tx) => {
      running = roundCurrency(running + tx.debit - tx.credit);
      return {
        ...tx,
        runningBalance: running,
      };
    });

    return res.json({
      success: true,
      data: {
        generatedAt: new Date().toISOString(),
        appliedRange: range,
        company,
        summary: periodSummary,
        ledger,
        entries,
        payments,
      },
    });
  })
);

// DELETE /api/reports/clear-all — Permanently clear all companies, entries & payments (keeps Admin account safe)
router.delete(
  "/clear-all",
  asyncHandler(async (req, res) => {
    const confirmText =
      typeof req.body?.confirmText === "string"
        ? req.body.confirmText.trim().toUpperCase()
        : "";

    if (confirmText !== "CLEAR ALL") {
      return res.status(400).json({
        success: false,
        message: 'Confirmation required. Please send { confirmText: "CLEAR ALL" }.',
      });
    }

    const [entriesRes, paymentsRes, companiesRes] = await Promise.all([
      Entry.deleteMany({}),
      Payment.deleteMany({}),
      Company.deleteMany({}),
    ]);

    return res.json({
      success: true,
      message: `Cleared all data: ${companiesRes.deletedCount} companies, ${entriesRes.deletedCount} entries, and ${paymentsRes.deletedCount} payments deleted. Admin account is safe.`,
      deleted: {
        companies: companiesRes.deletedCount,
        entries: entriesRes.deletedCount,
        payments: paymentsRes.deletedCount,
      },
    });
  })
);

module.exports = router;

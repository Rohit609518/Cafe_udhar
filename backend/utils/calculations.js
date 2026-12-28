const mongoose = require("mongoose");
const Entry = require("../models/Entry");
const Payment = require("../models/Payment");

const roundCurrency = (value) =>
  Math.round(((Number(value) || 0) + Number.EPSILON) * 100) / 100;

const calculateEntryTotals = ({
  teaCups = 0,
  coffeeCups = 0,
  teaPrice = 0,
  coffeePrice = 0,
}) => {
  const safeTeaCups = Number(teaCups) || 0;
  const safeCoffeeCups = Number(coffeeCups) || 0;
  const safeTeaPrice = Number(teaPrice) || 0;
  const safeCoffeePrice = Number(coffeePrice) || 0;

  const teaAmount = roundCurrency(safeTeaCups * safeTeaPrice);
  const coffeeAmount = roundCurrency(safeCoffeeCups * safeCoffeePrice);
  const totalAmount = roundCurrency(teaAmount + coffeeAmount);

  return { teaAmount, coffeeAmount, totalAmount };
};

const calculatePendingBalance = (totalSales = 0, totalPayments = 0) =>
  roundCurrency((Number(totalSales) || 0) - (Number(totalPayments) || 0));

const parseRecordDate = (input) => {
  if (!input) return new Date();
  if (input instanceof Date && !Number.isNaN(input.getTime())) return input;
  const str = String(input).trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (dateOnlyMatch) {
    const [, y, m, d] = dateOnlyMatch;
    // Store date-only entries at UTC noon to prevent +/- 1 day drift across timezones.
    const parsed = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), 12, 0, 0, 0));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
};

const toIsoDateString = (date) => {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
};

const getUtcDayStart = (year, monthZeroIndexed, day) =>
  new Date(Date.UTC(year, monthZeroIndexed, day, 0, 0, 0, 0));

const getUtcDayEnd = (year, monthZeroIndexed, day) =>
  new Date(Date.UTC(year, monthZeroIndexed, day, 23, 59, 59, 999));

const getDateRangeFromFilter = ({ filter, month, startDate, endDate } = {}) => {
  const now = new Date();
  const utcYear = now.getUTCFullYear();
  const utcMonth = now.getUTCMonth();
  const utcDay = now.getUTCDate();

  const normalizedFilter = (filter || "").toLowerCase();

  // If explicit YYYY-MM month is passed
  if (month && /^\d{4}-\d{2}$/.test(String(month))) {
    const [yStr, mStr] = String(month).split("-");
    const y = Number(yStr);
    const m = Number(mStr) - 1;
    const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    return {
      filter: "month",
      label: `${yStr}-${mStr}`,
      start: getUtcDayStart(y, m, 1),
      end: getUtcDayEnd(y, m, lastDay),
      startDate: toIsoDateString(getUtcDayStart(y, m, 1)),
      endDate: toIsoDateString(getUtcDayEnd(y, m, lastDay)),
    };
  }

  if (normalizedFilter === "today") {
    const start = getUtcDayStart(utcYear, utcMonth, utcDay);
    const end = getUtcDayEnd(utcYear, utcMonth, utcDay);
    return {
      filter: "today",
      label: "Today",
      start,
      end,
      startDate: toIsoDateString(start),
      endDate: toIsoDateString(end),
    };
  }

  if (normalizedFilter === "this_month" || normalizedFilter === "this-month") {
    const lastDay = new Date(Date.UTC(utcYear, utcMonth + 1, 0)).getUTCDate();
    const start = getUtcDayStart(utcYear, utcMonth, 1);
    const end = getUtcDayEnd(utcYear, utcMonth, lastDay);
    return {
      filter: "this_month",
      label: "This Month",
      start,
      end,
      startDate: toIsoDateString(start),
      endDate: toIsoDateString(end),
    };
  }

  if (
    normalizedFilter === "previous_month" ||
    normalizedFilter === "previous-month" ||
    normalizedFilter === "last_month"
  ) {
    const prevDate = new Date(Date.UTC(utcYear, utcMonth - 1, 1));
    const py = prevDate.getUTCFullYear();
    const pm = prevDate.getUTCMonth();
    const lastDay = new Date(Date.UTC(py, pm + 1, 0)).getUTCDate();
    const start = getUtcDayStart(py, pm, 1);
    const end = getUtcDayEnd(py, pm, lastDay);
    return {
      filter: "previous_month",
      label: "Previous Month",
      start,
      end,
      startDate: toIsoDateString(start),
      endDate: toIsoDateString(end),
    };
  }

  if (normalizedFilter === "custom" || startDate || endDate) {
    let start = null;
    let end = null;

    if (startDate) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(startDate));
      start = m
        ? getUtcDayStart(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
        : new Date(startDate);
      if (Number.isNaN(start.getTime())) start = null;
    }

    if (endDate) {
      const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(endDate));
      end = m
        ? getUtcDayEnd(Number(m[1]), Number(m[2]) - 1, Number(m[3]))
        : new Date(endDate);
      if (Number.isNaN(end.getTime())) end = null;
    }

    if (start && end && start > end) {
      const err = new Error("Start date cannot be after end date");
      err.statusCode = 400;
      throw err;
    }

    return {
      filter: "custom",
      label: "Custom Date Range",
      start,
      end,
      startDate: start ? toIsoDateString(start) : "",
      endDate: end ? toIsoDateString(end) : "",
    };
  }

  return {
    filter: "all",
    label: "All Time",
    start: null,
    end: null,
    startDate: "",
    endDate: "",
  };
};

const buildDateMatch = (start, end) => {
  if (!start && !end) return null;
  const condition = {};
  if (start) condition.$gte = start;
  if (end) condition.$lte = end;
  return condition;
};

const getCompanyBalance = async (companyId) => {
  const objectId = new mongoose.Types.ObjectId(companyId);

  const [entryAgg, paymentAgg] = await Promise.all([
    Entry.aggregate([
      { $match: { company: objectId } },
      {
        $group: {
          _id: null,
          totalTeaCups: { $sum: "$teaCups" },
          totalCoffeeCups: { $sum: "$coffeeCups" },
          totalTeaSales: { $sum: "$teaAmount" },
          totalCoffeeSales: { $sum: "$coffeeAmount" },
          totalSales: { $sum: "$totalAmount" },
          entryCount: { $sum: 1 },
          lastEntryDate: { $max: "$date" },
        },
      },
    ]),
    Payment.aggregate([
      { $match: { company: objectId } },
      {
        $group: {
          _id: null,
          totalPayments: { $sum: "$amount" },
          paymentCount: { $sum: 1 },
          lastPaymentDate: { $max: "$date" },
        },
      },
    ]),
  ]);

  const e = entryAgg[0] || {
    totalTeaCups: 0,
    totalCoffeeCups: 0,
    totalTeaSales: 0,
    totalCoffeeSales: 0,
    totalSales: 0,
    entryCount: 0,
    lastEntryDate: null,
  };
  const p = paymentAgg[0] || {
    totalPayments: 0,
    paymentCount: 0,
    lastPaymentDate: null,
  };

  const totalSales = roundCurrency(e.totalSales);
  const totalPayments = roundCurrency(p.totalPayments);

  return {
    totalTeaCups: e.totalTeaCups,
    totalCoffeeCups: e.totalCoffeeCups,
    totalTeaSales: roundCurrency(e.totalTeaSales),
    totalCoffeeSales: roundCurrency(e.totalCoffeeSales),
    totalSales,
    totalPayments,
    pendingBalance: calculatePendingBalance(totalSales, totalPayments),
    entryCount: e.entryCount,
    paymentCount: p.paymentCount,
    lastEntryDate: e.lastEntryDate,
    lastPaymentDate: p.lastPaymentDate,
  };
};

const getCompaniesFinancialMap = async (dateRange = null) => {
  const dateCond = dateRange ? buildDateMatch(dateRange.start, dateRange.end) : null;
  const entryMatch = dateCond ? { date: dateCond } : {};
  const paymentMatch = dateCond ? { date: dateCond } : {};

  const [entryAgg, paymentAgg] = await Promise.all([
    Entry.aggregate([
      { $match: entryMatch },
      {
        $group: {
          _id: "$company",
          totalTeaCups: { $sum: "$teaCups" },
          totalCoffeeCups: { $sum: "$coffeeCups" },
          totalTeaSales: { $sum: "$teaAmount" },
          totalCoffeeSales: { $sum: "$coffeeAmount" },
          totalSales: { $sum: "$totalAmount" },
          entryCount: { $sum: 1 },
          lastEntryDate: { $max: "$date" },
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
          lastPaymentDate: { $max: "$date" },
        },
      },
    ]),
  ]);

  const map = new Map();

  const ensure = (idStr) => {
    if (!map.has(idStr)) {
      map.set(idStr, {
        totalTeaCups: 0,
        totalCoffeeCups: 0,
        totalTeaSales: 0,
        totalCoffeeSales: 0,
        totalSales: 0,
        totalPayments: 0,
        pendingBalance: 0,
        entryCount: 0,
        paymentCount: 0,
        lastEntryDate: null,
        lastPaymentDate: null,
      });
    }
    return map.get(idStr);
  };

  for (const row of entryAgg) {
    const target = ensure(String(row._id));
    target.totalTeaCups = row.totalTeaCups;
    target.totalCoffeeCups = row.totalCoffeeCups;
    target.totalTeaSales = roundCurrency(row.totalTeaSales);
    target.totalCoffeeSales = roundCurrency(row.totalCoffeeSales);
    target.totalSales = roundCurrency(row.totalSales);
    target.entryCount = row.entryCount;
    target.lastEntryDate = row.lastEntryDate;
  }

  for (const row of paymentAgg) {
    const target = ensure(String(row._id));
    target.totalPayments = roundCurrency(row.totalPayments);
    target.paymentCount = row.paymentCount;
    target.lastPaymentDate = row.lastPaymentDate;
  }

  for (const val of map.values()) {
    val.pendingBalance = calculatePendingBalance(val.totalSales, val.totalPayments);
  }

  return map;
};

const escapeCsvCell = (value) => {
  if (value === null || value === undefined) return "";
  let str = String(value);
  // Protect against spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const isValidObjectId = (id) => mongoose.Types.ObjectId.isValid(id);

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

module.exports = {
  roundCurrency,
  calculateEntryTotals,
  calculatePendingBalance,
  parseRecordDate,
  toIsoDateString,
  getDateRangeFromFilter,
  buildDateMatch,
  getCompanyBalance,
  getCompaniesFinancialMap,
  escapeCsvCell,
  isValidObjectId,
  asyncHandler,
};

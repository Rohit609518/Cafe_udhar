const express = require("express");
const Company = require("../models/Company");
const Entry = require("../models/Entry");
const Payment = require("../models/Payment");
const { protect } = require("../middleware/auth");
const { escapeRegex } = require("../middleware/sanitize");
const {
  roundCurrency,
  getCompanyBalance,
  getCompaniesFinancialMap,
  isValidObjectId,
  asyncHandler,
} = require("../utils/calculations");

const router = express.Router();

router.use(protect);

// Helper to parse optional default price values
const parseOptionalPrice = (val, label) => {
  if (val === undefined || val === null || val === "") return null;
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) {
    const err = new Error(`${label} must be a non-negative number`);
    err.statusCode = 400;
    throw err;
  }
  return roundCurrency(num);
};

// GET /api/companies — List companies with search, status filter, and aggregated balances
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const search = typeof req.query.search === "string" ? req.query.search.trim() : "";
    const status = typeof req.query.status === "string" ? req.query.status.trim().toLowerCase() : "all";

    const filter = {};
    if (status === "active" || status === "inactive") {
      filter.status = status;
    }

    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ name: rx }, { contactPerson: rx }, { phone: rx }, { address: rx }];
    }

    const [companies, finMap] = await Promise.all([
      Company.find(filter).sort({ status: 1, name: 1 }).lean(),
      getCompaniesFinancialMap(),
    ]);

    const enriched = companies.map((company) => {
      const stats = finMap.get(String(company._id)) || {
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
      };
      return {
        ...company,
        ...stats,
        lastActivityDate:
          stats.lastEntryDate && stats.lastPaymentDate
            ? new Date(Math.max(new Date(stats.lastEntryDate), new Date(stats.lastPaymentDate)))
            : stats.lastEntryDate || stats.lastPaymentDate || null,
      };
    });

    const summary = enriched.reduce(
      (acc, c) => {
        acc.totalCompanies += 1;
        if (c.status === "active") acc.activeCompanies += 1;
        acc.totalSales = roundCurrency(acc.totalSales + c.totalSales);
        acc.totalPayments = roundCurrency(acc.totalPayments + c.totalPayments);
        acc.totalPendingUdhaar = roundCurrency(acc.totalPendingUdhaar + c.pendingBalance);
        return acc;
      },
      {
        totalCompanies: 0,
        activeCompanies: 0,
        totalSales: 0,
        totalPayments: 0,
        totalPendingUdhaar: 0,
      }
    );

    return res.json({
      success: true,
      count: enriched.length,
      summary,
      data: enriched,
    });
  })
);

// POST /api/companies — Create a new company
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const contactPerson =
      typeof req.body.contactPerson === "string" ? req.body.contactPerson.trim() : "";
    const phone = typeof req.body.phone === "string" ? req.body.phone.trim() : "";
    const address = typeof req.body.address === "string" ? req.body.address.trim() : "";
    const notes = typeof req.body.notes === "string" ? req.body.notes.trim() : "";
    const status = req.body.status === "inactive" ? "inactive" : "active";

    if (!name || name.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Company name is required (at least 2 characters).",
      });
    }

    const existing = await Company.findOne({
      name: new RegExp(`^${escapeRegex(name)}$`, "i"),
    });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: `A company named "${existing.name}" already exists.`,
      });
    }

    const defaultTeaPrice = parseOptionalPrice(req.body.defaultTeaPrice, "Default tea price");
    const defaultCoffeePrice = parseOptionalPrice(
      req.body.defaultCoffeePrice,
      "Default coffee price"
    );

    const company = await Company.create({
      name,
      contactPerson,
      phone,
      address,
      status,
      notes,
      defaultTeaPrice,
      defaultCoffeePrice,
    });

    return res.status(201).json({
      success: true,
      message: "Company added successfully.",
      data: {
        ...company.toJSON(),
        totalTeaCups: 0,
        totalCoffeeCups: 0,
        totalTeaSales: 0,
        totalCoffeeSales: 0,
        totalSales: 0,
        totalPayments: 0,
        pendingBalance: 0,
        entryCount: 0,
        paymentCount: 0,
      },
    });
  })
);

// GET /api/companies/:id — Company details + complete transaction history
router.get(
  "/:id",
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

    const [summary, entries, payments] = await Promise.all([
      getCompanyBalance(id),
      Entry.find({ company: id }).sort({ date: -1, createdAt: -1 }).lean(),
      Payment.find({ company: id }).sort({ date: -1, createdAt: -1 }).lean(),
    ]);

    // Build chronological unified ledger with running balance
    const combinedAsc = [
      ...entries.map((e) => ({
        _id: e._id,
        type: "entry",
        date: e.date,
        createdAt: e.createdAt,
        teaCups: e.teaCups,
        coffeeCups: e.coffeeCups,
        teaPrice: e.teaPrice,
        coffeePrice: e.coffeePrice,
        teaAmount: e.teaAmount,
        coffeeAmount: e.coffeeAmount,
        debit: e.totalAmount,
        credit: 0,
        notes: e.notes || "",
      })),
      ...payments.map((p) => ({
        _id: p._id,
        type: "payment",
        date: p.date,
        createdAt: p.createdAt,
        method: p.method,
        reference: p.reference || "",
        debit: 0,
        credit: p.amount,
        notes: p.notes || "",
      })),
    ].sort((a, b) => {
      const dateDiff = new Date(a.date) - new Date(b.date);
      if (dateDiff !== 0) return dateDiff;
      return new Date(a.createdAt) - new Date(b.createdAt);
    });

    let running = 0;
    const ledger = combinedAsc.map((item) => {
      running = roundCurrency(running + item.debit - item.credit);
      return { ...item, runningBalance: running };
    }).reverse();

    return res.json({
      success: true,
      data: {
        company,
        summary,
        entries,
        payments,
        ledger,
      },
    });
  })
);

// PUT /api/companies/:id — Update company details
router.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID.",
      });
    }

    const company = await Company.findById(id);
    if (!company) {
      return res.status(404).json({
        success: false,
        message: "Company not found.",
      });
    }

    if (typeof req.body.name === "string") {
      const name = req.body.name.trim();
      if (!name || name.length < 2) {
        return res.status(400).json({
          success: false,
          message: "Company name must be at least 2 characters.",
        });
      }
      const duplicate = await Company.findOne({
        _id: { $ne: id },
        name: new RegExp(`^${escapeRegex(name)}$`, "i"),
      });
      if (duplicate) {
        return res.status(409).json({
          success: false,
          message: `Another company named "${duplicate.name}" already exists.`,
        });
      }
      company.name = name;
    }

    if (typeof req.body.contactPerson === "string") {
      company.contactPerson = req.body.contactPerson.trim();
    }
    if (typeof req.body.phone === "string") {
      company.phone = req.body.phone.trim();
    }
    if (typeof req.body.address === "string") {
      company.address = req.body.address.trim();
    }
    if (typeof req.body.notes === "string") {
      company.notes = req.body.notes.trim();
    }
    if (req.body.status === "active" || req.body.status === "inactive") {
      company.status = req.body.status;
    }
    if ("defaultTeaPrice" in req.body) {
      company.defaultTeaPrice = parseOptionalPrice(
        req.body.defaultTeaPrice,
        "Default tea price"
      );
    }
    if ("defaultCoffeePrice" in req.body) {
      company.defaultCoffeePrice = parseOptionalPrice(
        req.body.defaultCoffeePrice,
        "Default coffee price"
      );
    }

    await company.save();
    const summary = await getCompanyBalance(id);

    return res.json({
      success: true,
      message: "Company updated successfully.",
      data: {
        ...company.toJSON(),
        ...summary,
      },
    });
  })
);

// DELETE /api/companies/:id — Permanently delete when ?permanent=true; otherwise archive if it has transactions
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    const permanent = String(req.query.permanent || "").toLowerCase() === "true";
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid company ID.",
      });
    }

    const company = await Company.findById(id);
    if (!company) {
      return res.status(404).json({
        success: false,
        message: "Company not found.",
      });
    }

    const [entryCount, paymentCount] = await Promise.all([
      Entry.countDocuments({ company: id }),
      Payment.countDocuments({ company: id }),
    ]);

    if (permanent) {
      await Promise.all([
        Entry.deleteMany({ company: id }),
        Payment.deleteMany({ company: id }),
        Company.deleteOne({ _id: id }),
      ]);
      return res.json({
        success: true,
        archived: false,
        deleted: true,
        message: `"${company.name}" and its ${entryCount} entries and ${paymentCount} payments were permanently deleted.`,
      });
    }

    if (entryCount > 0 || paymentCount > 0) {
      company.status = "inactive";
      await company.save();
      return res.json({
        success: true,
        archived: true,
        deleted: false,
        message: `"${company.name}" has ${entryCount} entries and ${paymentCount} payments, so it was safely archived (marked inactive) to preserve ledger history.`,
        data: company,
      });
    }

    await Company.deleteOne({ _id: id });
    return res.json({
      success: true,
      archived: false,
      deleted: true,
      message: `"${company.name}" had no transaction history and was permanently deleted.`,
    });
  })
);

module.exports = router;

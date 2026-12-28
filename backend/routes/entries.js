const express = require("express");
const Company = require("../models/Company");
const Entry = require("../models/Entry");
const { protect } = require("../middleware/auth");
const { escapeRegex } = require("../middleware/sanitize");
const {
  roundCurrency,
  calculateEntryTotals,
  parseRecordDate,
  getDateRangeFromFilter,
  buildDateMatch,
  getCompanyBalance,
  isValidObjectId,
  asyncHandler,
} = require("../utils/calculations");

const router = express.Router();

router.use(protect);

const validateEntryNumbers = (body) => {
  const teaCups = body.teaCups === "" || body.teaCups === undefined ? 0 : Number(body.teaCups);
  const coffeeCups =
    body.coffeeCups === "" || body.coffeeCups === undefined ? 0 : Number(body.coffeeCups);
  const teaPrice = body.teaPrice === "" || body.teaPrice === undefined ? 0 : Number(body.teaPrice);
  const coffeePrice =
    body.coffeePrice === "" || body.coffeePrice === undefined ? 0 : Number(body.coffeePrice);

  if (!Number.isInteger(teaCups) || teaCups < 0) {
    return { error: "Tea cups must be a non-negative whole number." };
  }
  if (!Number.isInteger(coffeeCups) || coffeeCups < 0) {
    return { error: "Coffee cups must be a non-negative whole number." };
  }
  if (teaCups + coffeeCups <= 0) {
    return { error: "Enter at least 1 tea cup or coffee cup." };
  }
  if (!Number.isFinite(teaPrice) || teaPrice < 0) {
    return { error: "Tea price per cup must be a non-negative number." };
  }
  if (!Number.isFinite(coffeePrice) || coffeePrice < 0) {
    return { error: "Coffee price per cup must be a non-negative number." };
  }

  return {
    teaCups,
    coffeeCups,
    teaPrice: roundCurrency(teaPrice),
    coffeePrice: roundCurrency(coffeePrice),
  };
};

// GET /api/entries — List entries with filters and summary totals
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { company, filter, month, startDate, endDate, search } = req.query;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit, 10) || 50));

    const match = {};

    if (company && company !== "all") {
      if (!isValidObjectId(company)) {
        return res.status(400).json({
          success: false,
          message: "Invalid company filter ID.",
        });
      }
      match.company = company;
    }

    const range = getDateRangeFromFilter({ filter, month, startDate, endDate });
    const dateCond = buildDateMatch(range.start, range.end);
    if (dateCond) match.date = dateCond;

    if (search && typeof search === "string" && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      const matchingCompanies = await Company.find({ name: rx }).select("_id").lean();
      const companyIds = matchingCompanies.map((c) => c._id);
      if (match.company) {
        match.notes = rx;
      } else {
        match.$or = [{ notes: rx }, { company: { $in: companyIds } }];
      }
    }

    // Build aggregation match with ObjectId casting for company
    const aggMatch = { ...match };
    if (typeof aggMatch.company === "string") {
      const mongoose = require("mongoose");
      aggMatch.company = new mongoose.Types.ObjectId(aggMatch.company);
    }

    const [entries, totalCount, agg] = await Promise.all([
      Entry.find(match)
        .populate("company", "name contactPerson phone status")
        .sort({ date: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Entry.countDocuments(match),
      Entry.aggregate([
        { $match: aggMatch },
        {
          $group: {
            _id: null,
            totalTeaCups: { $sum: "$teaCups" },
            totalCoffeeCups: { $sum: "$coffeeCups" },
            totalTeaSales: { $sum: "$teaAmount" },
            totalCoffeeSales: { $sum: "$coffeeAmount" },
            totalAmount: { $sum: "$totalAmount" },
          },
        },
      ]),
    ]);

    const totals = agg[0] || {
      totalTeaCups: 0,
      totalCoffeeCups: 0,
      totalTeaSales: 0,
      totalCoffeeSales: 0,
      totalAmount: 0,
    };

    return res.json({
      success: true,
      count: entries.length,
      totalCount,
      page,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      appliedRange: range,
      summary: {
        totalTeaCups: totals.totalTeaCups,
        totalCoffeeCups: totals.totalCoffeeCups,
        totalTeaSales: roundCurrency(totals.totalTeaSales),
        totalCoffeeSales: roundCurrency(totals.totalCoffeeSales),
        totalAmount: roundCurrency(totals.totalAmount),
      },
      data: entries,
    });
  })
);

// POST /api/entries — Create a new tea/coffee cup entry
router.post(
  "/",
  asyncHandler(async (req, res) => {
    const companyId = req.body.company || req.body.companyId;
    if (!companyId || !isValidObjectId(companyId)) {
      return res.status(400).json({
        success: false,
        message: "Please select a valid company.",
      });
    }

    const company = await Company.findById(companyId);
    if (!company) {
      return res.status(404).json({
        success: false,
        message: "Selected company not found.",
      });
    }
    if (company.status !== "active") {
      return res.status(400).json({
        success: false,
        message: `"${company.name}" is inactive/archived. Reactivate it before adding new entries.`,
      });
    }

    const parsedDate = parseRecordDate(req.body.date);
    if (!parsedDate) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid entry date.",
      });
    }

    const numbers = validateEntryNumbers(req.body);
    if (numbers.error) {
      return res.status(400).json({
        success: false,
        message: numbers.error,
      });
    }

    const { teaAmount, coffeeAmount, totalAmount } = calculateEntryTotals(numbers);
    const notes = typeof req.body.notes === "string" ? req.body.notes.trim() : "";

    const entry = await Entry.create({
      company: company._id,
      date: parsedDate,
      teaCups: numbers.teaCups,
      coffeeCups: numbers.coffeeCups,
      teaPrice: numbers.teaPrice,
      coffeePrice: numbers.coffeePrice,
      teaAmount,
      coffeeAmount,
      totalAmount,
      notes,
      createdBy: req.admin._id,
    });

    await entry.populate("company", "name contactPerson phone status");
    const companyBalance = await getCompanyBalance(company._id);

    return res.status(201).json({
      success: true,
      message: "Entry saved successfully.",
      data: entry,
      companyBalance,
    });
  })
);

// PUT /api/entries/:id — Update an existing entry and recalculate totals
router.put(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid entry ID.",
      });
    }

    const entry = await Entry.findById(id);
    if (!entry) {
      return res.status(404).json({
        success: false,
        message: "Entry not found.",
      });
    }

    if (req.body.company || req.body.companyId) {
      const nextCompanyId = req.body.company || req.body.companyId;
      if (!isValidObjectId(nextCompanyId)) {
        return res.status(400).json({
          success: false,
          message: "Invalid company ID.",
        });
      }
      const companyExists = await Company.findById(nextCompanyId);
      if (!companyExists) {
        return res.status(404).json({
          success: false,
          message: "Selected company not found.",
        });
      }
      entry.company = companyExists._id;
    }

    if (req.body.date !== undefined) {
      const parsedDate = parseRecordDate(req.body.date);
      if (!parsedDate) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid date.",
        });
      }
      entry.date = parsedDate;
    }

    const numbers = validateEntryNumbers({
      teaCups: req.body.teaCups !== undefined ? req.body.teaCups : entry.teaCups,
      coffeeCups:
        req.body.coffeeCups !== undefined ? req.body.coffeeCups : entry.coffeeCups,
      teaPrice: req.body.teaPrice !== undefined ? req.body.teaPrice : entry.teaPrice,
      coffeePrice:
        req.body.coffeePrice !== undefined ? req.body.coffeePrice : entry.coffeePrice,
    });
    if (numbers.error) {
      return res.status(400).json({
        success: false,
        message: numbers.error,
      });
    }

    const { teaAmount, coffeeAmount, totalAmount } = calculateEntryTotals(numbers);
    entry.teaCups = numbers.teaCups;
    entry.coffeeCups = numbers.coffeeCups;
    entry.teaPrice = numbers.teaPrice;
    entry.coffeePrice = numbers.coffeePrice;
    entry.teaAmount = teaAmount;
    entry.coffeeAmount = coffeeAmount;
    entry.totalAmount = totalAmount;

    if (typeof req.body.notes === "string") {
      entry.notes = req.body.notes.trim();
    }

    await entry.save();
    await entry.populate("company", "name contactPerson phone status");
    const companyBalance = await getCompanyBalance(entry.company._id);

    return res.json({
      success: true,
      message: "Entry updated successfully.",
      data: entry,
      companyBalance,
    });
  })
);

// DELETE /api/entries/:id — Delete an entry
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid entry ID.",
      });
    }

    const entry = await Entry.findById(id);
    if (!entry) {
      return res.status(404).json({
        success: false,
        message: "Entry not found.",
      });
    }

    const companyId = entry.company;
    await Entry.deleteOne({ _id: id });
    const companyBalance = await getCompanyBalance(companyId);

    return res.json({
      success: true,
      message: "Entry deleted successfully.",
      companyBalance,
    });
  })
);

module.exports = router;

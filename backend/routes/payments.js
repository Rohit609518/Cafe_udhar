const express = require("express");
const mongoose = require("mongoose");
const Company = require("../models/Company");
const Payment = require("../models/Payment");
const { protect } = require("../middleware/auth");
const { escapeRegex } = require("../middleware/sanitize");
const {
  roundCurrency,
  parseRecordDate,
  getDateRangeFromFilter,
  buildDateMatch,
  getCompanyBalance,
  isValidObjectId,
  asyncHandler,
} = require("../utils/calculations");

const router = express.Router();

router.use(protect);

const ALLOWED_METHODS = ["Cash", "UPI", "Bank"];

// GET /api/payments — List payments with filters and summary totals
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const { company, method, filter, month, startDate, endDate, search } = req.query;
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

    if (method && ALLOWED_METHODS.includes(method)) {
      match.method = method;
    }

    const range = getDateRangeFromFilter({ filter, month, startDate, endDate });
    const dateCond = buildDateMatch(range.start, range.end);
    if (dateCond) match.date = dateCond;

    if (search && typeof search === "string" && search.trim()) {
      const rx = new RegExp(escapeRegex(search.trim()), "i");
      const matchingCompanies = await Company.find({ name: rx }).select("_id").lean();
      const companyIds = matchingCompanies.map((c) => c._id);
      if (match.company) {
        match.$or = [{ reference: rx }, { notes: rx }];
      } else {
        match.$or = [{ reference: rx }, { notes: rx }, { company: { $in: companyIds } }];
      }
    }

    const aggMatch = { ...match };
    if (typeof aggMatch.company === "string") {
      aggMatch.company = new mongoose.Types.ObjectId(aggMatch.company);
    }

    const [payments, totalCount, methodAgg] = await Promise.all([
      Payment.find(match)
        .populate("company", "name contactPerson phone status")
        .sort({ date: -1, createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Payment.countDocuments(match),
      Payment.aggregate([
        { $match: aggMatch },
        {
          $group: {
            _id: "$method",
            total: { $sum: "$amount" },
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    const byMethod = { Cash: 0, UPI: 0, Bank: 0 };
    let totalAmount = 0;
    for (const row of methodAgg) {
      if (row._id in byMethod) {
        byMethod[row._id] = roundCurrency(row.total);
      }
      totalAmount = roundCurrency(totalAmount + row.total);
    }

    return res.json({
      success: true,
      count: payments.length,
      totalCount,
      page,
      totalPages: Math.max(1, Math.ceil(totalCount / limit)),
      appliedRange: range,
      summary: {
        totalAmount,
        byMethod,
      },
      data: payments,
    });
  })
);

// POST /api/payments — Record a payment received (guards against unconfirmed overpayment)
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

    const amount = roundCurrency(Number(req.body.amount));
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({
        success: false,
        message: "Payment amount must be greater than zero.",
      });
    }

    const method = ALLOWED_METHODS.includes(req.body.method) ? req.body.method : null;
    if (!method) {
      return res.status(400).json({
        success: false,
        message: "Payment method must be Cash, UPI, or Bank.",
      });
    }

    const parsedDate = parseRecordDate(req.body.date);
    if (!parsedDate) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid payment date.",
      });
    }

    const confirmOverpayment = Boolean(req.body.confirmOverpayment);
    const currentBalance = await getCompanyBalance(company._id);
    const pendingBalance = currentBalance.pendingBalance;

    const isOverpayment = amount > roundCurrency(Math.max(0, pendingBalance) + 0.009);
    if (isOverpayment && !confirmOverpayment) {
      const excessAmount = roundCurrency(amount - Math.max(0, pendingBalance));
      return res.status(409).json({
        success: false,
        code: "OVERPAYMENT_CONFIRMATION_REQUIRED",
        message: `Payment of ₹${amount.toFixed(2)} exceeds ${company.name}'s pending balance of ₹${pendingBalance.toFixed(2)} by ₹${excessAmount.toFixed(2)}. Please confirm to record as an advance/overpayment.`,
        pendingBalance,
        requestedAmount: amount,
        excessAmount,
      });
    }

    const reference =
      typeof req.body.reference === "string" ? req.body.reference.trim() : "";
    const notes = typeof req.body.notes === "string" ? req.body.notes.trim() : "";

    const payment = await Payment.create({
      company: company._id,
      amount,
      date: parsedDate,
      method,
      reference,
      notes,
      overpaymentConfirmed: isOverpayment && confirmOverpayment,
      createdBy: req.admin._id,
    });

    await payment.populate("company", "name contactPerson phone status");
    const updatedBalance = await getCompanyBalance(company._id);

    return res.status(201).json({
      success: true,
      message: "Payment recorded successfully.",
      data: payment,
      companyBalance: updatedBalance,
    });
  })
);

// DELETE /api/payments/:id — Remove a payment entry if entered in error
router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = req.params;
    if (!isValidObjectId(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid payment ID.",
      });
    }

    const payment = await Payment.findById(id);
    if (!payment) {
      return res.status(404).json({
        success: false,
        message: "Payment not found.",
      });
    }

    const companyId = payment.company;
    await Payment.deleteOne({ _id: id });
    const companyBalance = await getCompanyBalance(companyId);

    return res.json({
      success: true,
      message: "Payment deleted and company balance updated.",
      companyBalance,
    });
  })
);

module.exports = router;

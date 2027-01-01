const express = require("express");
const Admin = require("../models/Admin");
const { protect, signToken } = require("../middleware/auth");
const { asyncHandler } = require("../utils/calculations");

const router = express.Router();

const getAppDefaults = () => ({
  defaultTeaPrice: Number(process.env.DEFAULT_TEA_PRICE) >= 0 ? Number(process.env.DEFAULT_TEA_PRICE) : 10,
  defaultCoffeePrice:
    Number(process.env.DEFAULT_COFFEE_PRICE) >= 0 ? Number(process.env.DEFAULT_COFFEE_PRICE) : 20,
});

// Public: check whether the one-time admin account has been configured
router.get(
  "/setup-status",
  asyncHandler(async (_req, res) => {
    const count = await Admin.countDocuments();
    return res.json({
      success: true,
      adminExists: count > 0,
    });
  })
);

// POST /api/auth/register — One-time admin account setup
router.post(
  "/register",
  asyncHandler(async (req, res) => {
    const existingCount = await Admin.countDocuments();
    if (existingCount > 0) {
      return res.status(403).json({
        success: false,
        message:
          "Admin account is already set up. One-time registration is disabled.",
      });
    }

    const name = typeof req.body.name === "string" ? req.body.name.trim() : "";
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof req.body.password === "string" ? req.body.password : "";

    if (!name || name.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid name (at least 2 characters).",
      });
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({
        success: false,
        message: "Please provide a valid email address.",
      });
    }
    if (!password || password.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password must be at least 8 characters long.",
      });
    }

    const admin = await Admin.create({
      name,
      email,
      password,
      lastLoginAt: new Date(),
    });

    const token = signToken(admin._id);

    return res.status(201).json({
      success: true,
      message: "Admin account created successfully.",
      token,
      admin: admin.toJSON(),
      defaults: getAppDefaults(),
    });
  })
);

// POST /api/auth/login — Admin login
router.post(
  "/login",
  asyncHandler(async (req, res) => {
    const email =
      typeof req.body.email === "string"
        ? req.body.email.trim().toLowerCase()
        : "";
    const password =
      typeof req.body.password === "string" ? req.body.password : "";

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
    }

    const admin = await Admin.findOne({ email }).select("+password");
    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    let isMatch = await admin.comparePassword(password);
    // Allow accidental leading/trailing whitespace from copy-paste
    if (!isMatch && password.trim() !== password) {
      isMatch = await admin.comparePassword(password.trim());
    }
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password.",
      });
    }

    admin.lastLoginAt = new Date();
    await admin.save({ validateBeforeSave: false });

    const token = signToken(admin._id);

    return res.json({
      success: true,
      message: "Logged in successfully.",
      token,
      admin: admin.toJSON(),
      defaults: getAppDefaults(),
    });
  })
);

// GET /api/auth/me — Verify token & fetch current admin
router.get(
  "/me",
  protect,
  asyncHandler(async (req, res) => {
    return res.json({
      success: true,
      admin: req.admin,
      defaults: getAppDefaults(),
    });
  })
);

// POST /api/auth/logout — Stateless JWT logout confirmation
router.post("/logout", protect, (_req, res) => {
  return res.json({
    success: true,
    message: "Logged out successfully.",
  });
});

module.exports = router;

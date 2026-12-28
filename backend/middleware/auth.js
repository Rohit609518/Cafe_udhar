const jwt = require("jsonwebtoken");
const Admin = require("../models/Admin");

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 16) {
    throw new Error(
      "JWT_SECRET environment variable must be set and at least 16 characters long."
    );
  }
  return secret;
};

const signToken = (adminId) => {
  return jwt.sign({ id: adminId }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });
};

const protect = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Access denied. Please log in to continue.",
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      return res.status(401).json({
        success: false,
        message: "Authentication token missing.",
      });
    }

    let decoded;
    try {
      decoded = jwt.verify(token, getJwtSecret());
    } catch (err) {
      const message =
        err.name === "TokenExpiredError"
          ? "Your session has expired. Please log in again."
          : "Invalid authentication token. Please log in again.";
      return res.status(401).json({ success: false, message });
    }

    if (!decoded || !decoded.id) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token payload.",
      });
    }

    const admin = await Admin.findById(decoded.id).select(
      "_id name email role lastLoginAt createdAt"
    );
    if (!admin) {
      return res.status(401).json({
        success: false,
        message: "Admin account no longer exists. Please sign in again.",
      });
    }

    req.admin = admin;
    return next();
  } catch (err) {
    return next(err);
  }
};

module.exports = { protect, signToken, getJwtSecret };

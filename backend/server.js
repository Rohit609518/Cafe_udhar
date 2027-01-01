const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const { connectDB, disconnectDB } = require("./config/db");
const { sanitizeBody } = require("./middleware/sanitize");
const errorHandler = require("./middleware/errorHandler");

const authRoutes = require("./routes/auth");
const companyRoutes = require("./routes/company");
const entryRoutes = require("./routes/entries");
const paymentRoutes = require("./routes/payments");
const reportRoutes = require("./routes/reports");

const app = express();

// Trust proxy in production / Vercel serverless for accurate rate limiting
if (process.env.NODE_ENV === "production" || process.env.VERCEL) {
  app.set("trust proxy", 1);
}

// Security headers
app.use(helmet());

// Strict CORS configuration driven by ALLOWED_ORIGINS env var
const parseAllowedOrigins = () => {
  const configured = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean)
    : ["http://localhost:5173", "http://localhost:3000"];
  // Always allow the verified official production frontend origins
  configured.push(
    "https://cafe-udhar.vercel.app",
    "https://cafe-udhar-ihux.vercel.app"
  );
  return new Set(configured);
};

const allowedOrigins = parseAllowedOrigins();

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without Origin header (server-to-server, curl, mobile webview health checks)
      if (!origin) return callback(null, true);
      const normalized = origin.replace(/\/$/, "");
      if (allowedOrigins.has(normalized)) {
        return callback(null, true);
      }
      const err = new Error(`Origin ${origin} is not allowed by CORS policy.`);
      err.statusCode = 403;
      return callback(err);
    },
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
    credentials: true,
    maxAge: 86400,
  })
);

// Rate limiting
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 10000 : 600,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many requests from this IP. Please try again later.",
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 10000 : 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many authentication attempts. Please try again in 15 minutes.",
  },
});

// Body parser & MongoDB operator sanitizer
app.use(express.json({ limit: "100kb" }));
app.use(sanitizeBody);

// Cached MongoDB connector for serverless (Vercel) & lazy reconnects
let dbConnectPromise = null;
const ensureDB = async (_req, res, next) => {
  if (process.env.NODE_ENV === "test") return next();
  if (mongoose.connection.readyState === 1) return next();
  if (!process.env.MONGO_URI) {
    return res.status(503).json({
      success: false,
      message: "Database is not configured on server (MONGO_URI missing).",
    });
  }
  try {
    if (!dbConnectPromise) {
      dbConnectPromise = connectDB().catch((err) => {
        dbConnectPromise = null;
        throw err;
      });
    }
    await dbConnectPromise;
    return next();
  } catch (err) {
    console.error("Database connection error:", err.message);
    const msg = String(err.message || "");
    let code = "CONNECTION_ERROR";
    let hint = "Check MONGO_URI format and MongoDB Atlas settings.";
    if (/bad auth|authentication failed/i.test(msg)) {
      code = "AUTH_FAILED";
      hint = "Username or password in Vercel's MONGO_URI is wrong.";
    } else if (/127\.0\.0\.1|localhost/i.test(msg)) {
      code = "LOCAL_URI_ON_CLOUD";
      hint = "Vercel's MONGO_URI points to localhost/127.0.0.1 instead of MongoDB Atlas.";
    } else if (/querySrv/i.test(msg)) {
      code = "DNS_ERROR";
      hint = "Atlas cluster hostname could not be resolved.";
    } else if (/ServerSelection|ETIMEDOUT|whitelist|allowlist/i.test(msg)) {
      code = "NETWORK_BLOCKED";
      hint = "Add 0.0.0.0/0 in MongoDB Atlas -> Network Access.";
    }
    return res.status(503).json({
      success: false,
      code,
      message: `Database connection failed: ${hint}`,
    });
  }
};

// Health check endpoints (no secrets exposed)
app.get("/", (_req, res) => {
  res.json({
    success: true,
    service: "My Cafe Ledger API",
    status: "running",
    version: "1.0.0",
  });
});

app.get("/api/health", (_req, res) => {
  res.json({
    success: true,
    status: "ok",
    dbConnected: mongoose.connection.readyState === 1,
    mongoUriConfigured: Boolean(process.env.MONGO_URI),
    jwtConfigured: Boolean(process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 16),
    timestamp: new Date().toISOString(),
  });
});

// API Routes (ensureDB connects lazily on Vercel serverless cold starts)
app.use("/api", apiLimiter, ensureDB);
app.use("/api/auth", authLimiter, authRoutes);
app.use("/api/companies", companyRoutes);
app.use("/api/entries", entryRoutes);
app.use("/api/payments", paymentRoutes);
app.use("/api/reports", reportRoutes);

// 404 handler (Express 5 safe — no '*' wildcard)
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `API endpoint not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handler
app.use(errorHandler);

const PORT = Number(process.env.PORT) || 5000;
const HOST = "0.0.0.0";

const startServer = async () => {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
    console.error("FATAL: JWT_SECRET must be set (minimum 16 characters) in .env");
    process.exit(1);
  }
  if (!process.env.MONGO_URI) {
    console.error("FATAL: MONGO_URI must be set in .env");
    process.exit(1);
  }

  // Bind to 0.0.0.0 immediately so Render's port scan always succeeds
  const server = app.listen(PORT, HOST, () => {
    console.log(`My Cafe Ledger API running on http://${HOST}:${PORT}`);
  });

  connectDB().catch((error) => {
    console.error("Initial MongoDB connection error:", error.message);
  });

  const shutdown = async (signal) => {
    console.log(`\n${signal} received. Closing server gracefully...`);
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
};

if (require.main === module) {
  startServer();
}

// Export Express app directly for Vercel Serverless Functions,
// while preserving `{ app, startServer }` compatibility via properties.
app.app = app;
app.startServer = startServer;
module.exports = app;

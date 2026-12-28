const errorHandler = (err, _req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal server error";
  let errors = null;

  if (err.name === "ValidationError") {
    statusCode = 400;
    errors = Object.values(err.errors || {}).map((e) => e.message);
    message = errors[0] || "Validation failed";
  } else if (err.name === "CastError") {
    statusCode = 400;
    message = `Invalid ${err.path || "identifier"} format`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyPattern || {})[0] || "field";
    message = `A record with this ${field} already exists`;
  } else if (err.name === "JsonWebTokenError") {
    statusCode = 401;
    message = "Invalid authentication token";
  } else if (err.name === "TokenExpiredError") {
    statusCode = 401;
    message = "Session expired. Please log in again.";
  } else if (err.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Invalid JSON payload in request body";
  }

  if (statusCode >= 500 && process.env.NODE_ENV === "production") {
    message = "An unexpected server error occurred. Please try again later.";
  }

  if (process.env.NODE_ENV !== "test" && statusCode >= 500) {
    console.error(`[ERROR] ${err.stack || err.message}`);
  }

  const payload = {
    success: false,
    message,
  };
  if (errors && errors.length > 0) {
    payload.errors = errors;
  }
  if (err.code && typeof err.code === "string") {
    payload.code = err.code;
  }

  return res.status(statusCode).json(payload);
};

module.exports = errorHandler;

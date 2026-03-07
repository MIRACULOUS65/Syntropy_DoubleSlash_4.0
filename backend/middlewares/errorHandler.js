const errorHandler = (err, req, res, next) => {
  // Log error internally
  console.error("❌ Error:", {
    message: err.message,
    stack: process.env.NODE_ENV === "development" ? err.stack : undefined,
    url: req.url,
    method: req.method,
  });

  // Handle known error types
  if (err.name === "ValidationError") {
    return res.status(400).json({
      success: false,
      error: "Validation failed",
      details: err.message,
    });
  }

  if (err.name === "JsonWebTokenError") {
    return res.status(401).json({ success: false, error: "Invalid token" });
  }

  if (err.name === "TokenExpiredError") {
    return res.status(401).json({ success: false, error: "Token expired" });
  }

  // PostgreSQL errors
  if (err.code === "23505") {
    return res.status(409).json({ success: false, error: "Resource already exists" });
  }

  if (err.code === "23503") {
    return res.status(400).json({ success: false, error: "Referenced resource not found" });
  }

  // Axios (external call) errors
  if (err.isAxiosError) {
    return res.status(502).json({
      success: false,
      error: "External service error",
      service: err.config?.url || "unknown",
    });
  }

  // Default: internal server error
  return res.status(500).json({
    success: false,
    error: "Internal server error",
    ...(process.env.NODE_ENV === "development" && { details: err.message }),
  });
};

module.exports = errorHandler;

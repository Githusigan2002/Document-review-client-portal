const jwt = require("jsonwebtoken");
const ApiError = require("../utils/ApiError");

const ALLOWED_ROLES = new Set(["CLIENT", "REVIEWER"]);

function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(new ApiError(401, "Authentication token is required"));
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next(new ApiError(401, "Authentication token is required"));
  }

  if (!process.env.JWT_SECRET) {
    console.error("[CONFIG_ERROR] JWT_SECRET is not defined");
    return next(new ApiError(500, "Server configuration error"));
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (!decoded || !decoded.id || !ALLOWED_ROLES.has(decoded.role)) {
      return next(new ApiError(401, "Invalid authentication token"));
    }

    req.user = {
      id: decoded.id,
      role: decoded.role,
      email: decoded.email,
      name: decoded.name,
    };
    return next();
  } catch (err) {
    if (err.name === "TokenExpiredError") {
      return next(new ApiError(401, "Authentication token has expired"));
    }
    return next(new ApiError(401, "Invalid authentication token"));
  }
}

module.exports = authMiddleware;

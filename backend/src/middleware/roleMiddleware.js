const ApiError = require("../utils/ApiError");

function requireRole(...allowedRoles) {
  const allowed = new Set(allowedRoles);

  return (req, res, next) => {
    if (!req.user) {
      return next(new ApiError(401, "Authentication required"));
    }

    if (!allowed.has(req.user.role)) {
      return next(new ApiError(403, "Access denied"));
    }

    return next();
  };
}

module.exports = { requireRole };

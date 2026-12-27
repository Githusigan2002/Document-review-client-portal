const { validationResult } = require("express-validator");
const ApiError = require("../utils/ApiError");

function handleValidationErrors(req, res, next) {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const errors = result.array().map((err) => ({
      field: err.path || err.param || "request",
      message: err.msg,
    }));
    return next(new ApiError(400, "Validation error", errors));
  }
  return next();
}

module.exports = { handleValidationErrors };

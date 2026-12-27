const multer = require("multer");
const ApiError = require("../utils/ApiError");
const { sendError } = require("../utils/response");

function notFoundHandler(req, res, next) {
  return next(new ApiError(404, "Endpoint not found"));
}

function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  if (err instanceof ApiError) {
    return sendError(res, err.statusCode, err.message, err.errors);
  }

  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return sendError(res, 413, "File exceeds the maximum allowed size of 5 MB", [
        { field: "file", message: "Maximum file size is 5 MB (5242880 bytes)" },
      ]);
    }
    return sendError(res, 400, "File upload error", [
      { field: "file", message: "Invalid file upload request" },
    ]);
  }

  if (err && err.type === "entity.parse.failed") {
    return sendError(res, 400, "Invalid JSON payload", []);
  }

  console.error("[UNHANDLED_ERROR]", {
    name: err?.name,
    code: err?.code,
    message: err?.message,
  });

  return sendError(res, 500, "Internal server error", []);
}

module.exports = {
  notFoundHandler,
  errorHandler,
};

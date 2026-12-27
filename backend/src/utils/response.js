const path = require("path");

function sanitizeDownloadFilename(filename) {
  const base = path.basename(String(filename || "document"));
  const cleaned = base
    .replace(/[\r\n"\\/:*?<>|]/g, "_")
    .replace(/[^\x20-\x7E]/g, "_")
    .trim();
  return cleaned || "document";
}

function sendSuccess(res, statusCode, message, data = {}) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
}

function sendError(res, statusCode, message, errors = []) {
  return res.status(statusCode).json({
    success: false,
    message,
    errors,
  });
}

module.exports = {
  sanitizeDownloadFilename,
  sendSuccess,
  sendError,
};

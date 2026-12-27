const crypto = require("crypto");

function generateStorageKey(extension) {
  const safeExt = extension === ".pdf" ? ".pdf" : ".txt";
  const randomPart = crypto.randomBytes(24).toString("hex");
  return `${Date.now()}-${randomPart}${safeExt}`;
}

module.exports = { generateStorageKey };

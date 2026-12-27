const fs = require("fs/promises");
const fsSync = require("fs");
const path = require("path");
const ApiError = require("../utils/ApiError");
const { generateStorageKey } = require("../utils/generateStorageKey");
const { calculateBufferChecksum } = require("../utils/calculateChecksum");

const MAX_FILE_SIZE_BYTES =
  Number(process.env.MAX_FILE_SIZE_BYTES) || 5 * 1024 * 1024;

const UPLOAD_ROOT = path.resolve(
  process.cwd(),
  process.env.UPLOAD_DIR || "./storage/uploads"
);

async function ensureUploadDir() {
  await fs.mkdir(UPLOAD_ROOT, { recursive: true });
}

function isValidPdfBuffer(buffer) {
  if (!buffer || buffer.length < 16) return false;
  const header = buffer.subarray(0, 8).toString("latin1");
  if (!/^%PDF-\d\.\d/.test(header)) return false;
  const tailLength = Math.min(buffer.length, 2048);
  const tail = buffer.subarray(buffer.length - tailLength).toString("latin1");
  return tail.includes("%%EOF");
}

function isValidTextBuffer(buffer) {
  if (!buffer || buffer.length === 0) return false;

  if (buffer.length >= 4) {
    const sig4 = buffer.subarray(0, 4).toString("hex");
    const sig2 = buffer.subarray(0, 2).toString("hex");
    const knownBinarySigs = [
      "25504446",
      "89504e47",
      "ffd8ffe0",
      "ffd8ffe1",
      "ffd8ffe2",
      "47494638",
      "504b0304",
      "504b0506",
      "7f454c46",
      "52617221",
      "1f8b0800",
      "00000100",
    ];
    if (knownBinarySigs.includes(sig4) || sig2 === "4d5a") {
      return false;
    }
  }

  let controlCount = 0;
  for (let i = 0; i < buffer.length; i++) {
    const byte = buffer[i];
    if (byte === 0x00) return false;
    if (byte < 0x20 && byte !== 0x09 && byte !== 0x0a && byte !== 0x0b && byte !== 0x0c && byte !== 0x0d) {
      controlCount++;
    }
  }

  if (controlCount / buffer.length > 0.01) {
    return false;
  }

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    decoder.decode(buffer);
  } catch {
    return false;
  }

  return true;
}

function validateUploadedFile(file) {
  if (!file || !file.buffer) {
    throw new ApiError(400, "A PDF or TXT file is required", [
      { field: "file", message: "No file uploaded" },
    ]);
  }

  if (file.size === 0 || file.buffer.length === 0) {
    throw new ApiError(400, "Uploaded file is empty", [
      { field: "file", message: "File must not be empty" },
    ]);
  }

  if (file.size > MAX_FILE_SIZE_BYTES || file.buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(413, "File exceeds the maximum allowed size of 5 MB", [
      { field: "file", message: "Maximum file size is 5 MB (5242880 bytes)" },
    ]);
  }

  const originalName = path.basename(String(file.originalname || "document"));
  const ext = path.extname(originalName).toLowerCase();
  const declaredMime = String(file.mimetype || "").toLowerCase().split(";")[0].trim();

  const isPdfExt = ext === ".pdf";
  const isTxtExt = ext === ".txt";

  if (!isPdfExt && !isTxtExt) {
    throw new ApiError(400, "Only PDF and TXT files are allowed", [
      { field: "file", message: "Unsupported file extension" },
    ]);
  }

  if (isPdfExt) {
    const allowedPdfMimes = ["application/pdf", "application/x-pdf"];
    if (!allowedPdfMimes.includes(declaredMime)) {
      throw new ApiError(400, "File MIME type does not match PDF extension", [
        { field: "file", message: "Invalid MIME type for PDF file" },
      ]);
    }
    if (!isValidPdfBuffer(file.buffer)) {
      throw new ApiError(400, "Invalid PDF file content", [
        { field: "file", message: "File content is not a valid PDF document" },
      ]);
    }
    return {
      extension: ".pdf",
      mimeType: "application/pdf",
      originalFilename: originalName.slice(0, 255),
      fileSize: file.buffer.length,
    };
  }

  if (declaredMime !== "text/plain") {
    throw new ApiError(400, "File MIME type does not match TXT extension", [
      { field: "file", message: "Invalid MIME type for TXT file" },
    ]);
  }
  if (!isValidTextBuffer(file.buffer)) {
    throw new ApiError(400, "Invalid TXT file content", [
      { field: "file", message: "File content is not valid plain UTF-8 text" },
    ]);
  }

  return {
    extension: ".txt",
    mimeType: "text/plain",
    originalFilename: originalName.slice(0, 255),
    fileSize: file.buffer.length,
  };
}

function resolveSafeFilePath(storageKey) {
  if (!storageKey || typeof storageKey !== "string") {
    throw new ApiError(400, "Invalid storage key");
  }
  const baseName = path.basename(storageKey);
  if (baseName !== storageKey || storageKey.includes("..") || storageKey.includes("/") || storageKey.includes("\\")) {
    throw new ApiError(400, "Invalid storage key");
  }
  const resolved = path.resolve(UPLOAD_ROOT, baseName);
  const rootWithSep = UPLOAD_ROOT.endsWith(path.sep) ? UPLOAD_ROOT : `${UPLOAD_ROOT}${path.sep}`;
  if (!resolved.startsWith(rootWithSep)) {
    throw new ApiError(400, "Invalid storage path");
  }
  return resolved;
}

async function saveValidatedFile(file) {
  const meta = validateUploadedFile(file);
  await ensureUploadDir();

  const storageKey = generateStorageKey(meta.extension);
  const filePath = resolveSafeFilePath(storageKey);
  const checksum = calculateBufferChecksum(file.buffer);

  await fs.writeFile(filePath, file.buffer, { flag: "wx" });

  return {
    storageKey,
    originalFilename: meta.originalFilename,
    mimeType: meta.mimeType,
    fileSize: meta.fileSize,
    checksum,
    filePath,
  };
}

async function deleteStoredFile(storageKey, reason = "cleanup") {
  try {
    const filePath = resolveSafeFilePath(storageKey);
    await fs.unlink(filePath);
    return { deleted: true, storageKey };
  } catch (err) {
    if (err.code === "ENOENT") {
      return { deleted: false, storageKey, notFound: true };
    }
    console.error(
      `[FILE_CLEANUP_FAILURE] reason=${reason} storageKey=${storageKey} code=${err.code || "UNKNOWN"} message=${err.message}`
    );
    return { deleted: false, storageKey, error: err.message };
  }
}

function getReadableStream(storageKey) {
  const filePath = resolveSafeFilePath(storageKey);
  if (!fsSync.existsSync(filePath)) {
    throw new ApiError(404, "Stored document file not found");
  }
  return fsSync.createReadStream(filePath);
}

async function listStoredKeys() {
  await ensureUploadDir();
  const entries = await fs.readdir(UPLOAD_ROOT, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isFile() && entry.name !== ".gitkeep")
    .map((entry) => entry.name);
}

module.exports = {
  MAX_FILE_SIZE_BYTES,
  UPLOAD_ROOT,
  ensureUploadDir,
  validateUploadedFile,
  resolveSafeFilePath,
  saveValidatedFile,
  deleteStoredFile,
  getReadableStream,
  listStoredKeys,
};

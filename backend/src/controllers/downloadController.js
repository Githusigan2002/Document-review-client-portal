const submissionService = require("../services/submissionService");
const { getReadableStream } = require("../services/fileService");
const { sanitizeDownloadFilename } = require("../utils/response");

async function downloadDocument(req, res, next) {
  try {
    const submissionId = req.params.id;
    const versionParam = req.params.version || req.query.version;
    const versionIdParam = req.query.versionId;

    let versionNumber = null;
    if (versionParam !== undefined) {
      const parsed = Number(versionParam);
      if (!Number.isInteger(parsed) || parsed < 1) {
        return res.status(400).json({
          success: false,
          message: "Invalid version number",
          errors: [{ field: "version", message: "Version must be a positive integer" }],
        });
      }
      versionNumber = parsed;
    }

    const record = await submissionService.getAuthorizedDownloadRecord({
      submissionId,
      versionNumber,
      versionId: versionIdParam || null,
      user: req.user,
    });

    const stream = getReadableStream(record.storageKey);
    const safeFilename = sanitizeDownloadFilename(record.originalFilename);

    res.setHeader("Content-Type", record.mimeType);
    res.setHeader("Content-Length", String(record.fileSize));
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeFilename}"`
    );
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store, no-cache, must-revalidate, private");
    res.setHeader("X-Document-Version", String(record.versionNumber));
    res.setHeader("X-Document-Checksum-Sha256", record.checksum);

    stream.on("error", (streamErr) => {
      console.error("[DOWNLOAD_STREAM_ERROR]", streamErr.message);
      if (!res.headersSent) {
        next(streamErr);
      } else {
        res.destroy(streamErr);
      }
    });

    return stream.pipe(res);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  downloadDocument,
};

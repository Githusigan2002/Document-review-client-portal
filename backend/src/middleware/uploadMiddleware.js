const multer = require("multer");
const { MAX_FILE_SIZE_BYTES } = require("../services/fileService");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES + 1,
    files: 1,
    fields: 10,
  },
});

const uploadSingleDocument = upload.single("file");

module.exports = { uploadSingleDocument };

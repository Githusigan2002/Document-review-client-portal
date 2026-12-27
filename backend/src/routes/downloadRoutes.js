const express = require("express");
const { param, query } = require("express-validator");
const downloadController = require("../controllers/downloadController");
const authMiddleware = require("../middleware/authMiddleware");
const { handleValidationErrors } = require("../middleware/validationMiddleware");

const router = express.Router();

router.get(
  "/submissions/:id/download",
  authMiddleware,
  [
    param("id")
      .trim()
      .isUUID()
      .withMessage("Invalid submission ID format"),
    query("version")
      .optional()
      .isInt({ min: 1 })
      .withMessage("version must be a positive integer"),
    query("versionId")
      .optional()
      .isUUID()
      .withMessage("versionId must be a valid UUID"),
  ],
  handleValidationErrors,
  downloadController.downloadDocument
);

router.get(
  "/submissions/:id/versions/:version/download",
  authMiddleware,
  [
    param("id")
      .trim()
      .isUUID()
      .withMessage("Invalid submission ID format"),
    param("version")
      .isInt({ min: 1 })
      .withMessage("version must be a positive integer"),
  ],
  handleValidationErrors,
  downloadController.downloadDocument
);

module.exports = router;

const express = require("express");
const { body, param } = require("express-validator");
const submissionController = require("../controllers/submissionController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { uploadSingleDocument } = require("../middleware/uploadMiddleware");
const { handleValidationErrors } = require("../middleware/validationMiddleware");

const router = express.Router();

router.use(authMiddleware);

router.post(
  "/",
  requireRole("CLIENT"),
  uploadSingleDocument,
  [
    body("title")
      .trim()
      .notEmpty()
      .withMessage("Document title is required")
      .isLength({ min: 2, max: 200 })
      .withMessage("Title must be between 2 and 200 characters"),
    body("category")
      .trim()
      .notEmpty()
      .withMessage("Document category is required")
      .isLength({ min: 2, max: 100 })
      .withMessage("Category must be between 2 and 100 characters"),
  ],
  handleValidationErrors,
  submissionController.createSubmission
);

router.get("/", requireRole("CLIENT"), submissionController.listMySubmissions);

router.get(
  "/:id",
  [
    param("id")
      .trim()
      .isUUID()
      .withMessage("Invalid submission ID format"),
  ],
  handleValidationErrors,
  submissionController.getSubmissionById
);

router.post(
  "/:id/versions",
  requireRole("CLIENT"),
  [
    param("id")
      .trim()
      .isUUID()
      .withMessage("Invalid submission ID format"),
  ],
  handleValidationErrors,
  uploadSingleDocument,
  submissionController.uploadVersion
);

module.exports = router;

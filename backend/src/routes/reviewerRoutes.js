const express = require("express");
const { body, param, query } = require("express-validator");
const reviewerController = require("../controllers/reviewerController");
const authMiddleware = require("../middleware/authMiddleware");
const { requireRole } = require("../middleware/roleMiddleware");
const { handleValidationErrors } = require("../middleware/validationMiddleware");

const router = express.Router();

router.get(
  "/review-queue",
  authMiddleware,
  requireRole("REVIEWER"),
  [
    query("page")
      .optional()
      .isInt({ min: 1 })
      .withMessage("page must be a positive integer"),
    query("limit")
      .optional()
      .isInt({ min: 1, max: 100 })
      .withMessage("limit must be an integer between 1 and 100"),
    query("status")
      .optional()
      .isIn(["SUBMITTED", "UNDER_REVIEW", "CHANGES_REQUESTED", "APPROVED"])
      .withMessage("Invalid status filter"),
    query("search")
      .optional()
      .isString()
      .isLength({ max: 200 })
      .withMessage("search must not exceed 200 characters"),
  ],
  handleValidationErrors,
  reviewerController.getReviewQueue
);

router.post(
  "/submissions/:id/review",
  authMiddleware,
  requireRole("REVIEWER"),
  [
    param("id")
      .trim()
      .isUUID()
      .withMessage("Invalid submission ID format"),
    body("status")
      .trim()
      .notEmpty()
      .withMessage("Review status is required")
      .isIn(["UNDER_REVIEW", "CHANGES_REQUESTED", "APPROVED"])
      .withMessage("Status must be UNDER_REVIEW, CHANGES_REQUESTED, or APPROVED"),
    body("feedback")
      .optional({ nullable: true })
      .isString()
      .isLength({ max: 2000 })
      .withMessage("Feedback must be a string up to 2000 characters"),
  ],
  handleValidationErrors,
  reviewerController.reviewSubmission
);

module.exports = router;

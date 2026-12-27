const reviewerService = require("../services/reviewerService");
const { sendSuccess } = require("../utils/response");

async function getReviewQueue(req, res, next) {
  try {
    const page = req.query.page ? Number(req.query.page) : 1;
    const limit = req.query.limit ? Number(req.query.limit) : 10;
    const status = req.query.status || undefined;
    const search = req.query.search || undefined;

    const queue = await reviewerService.getReviewQueue({
      reviewerId: req.user.id,
      page,
      limit,
      status,
      search,
    });

    return sendSuccess(res, 200, "Review queue retrieved successfully", queue);
  } catch (err) {
    return next(err);
  }
}

async function reviewSubmission(req, res, next) {
  try {
    const { status, feedback } = req.body;
    const result = await reviewerService.reviewSubmission({
      submissionId: req.params.id,
      reviewerId: req.user.id,
      status,
      feedback,
    });

    return sendSuccess(res, 200, "Review action recorded successfully", result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getReviewQueue,
  reviewSubmission,
};

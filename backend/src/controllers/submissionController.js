const submissionService = require("../services/submissionService");
const { sendSuccess } = require("../utils/response");

async function createSubmission(req, res, next) {
  try {
    const { title, category } = req.body;
    const submission = await submissionService.createSubmission({
      clientId: req.user.id,
      title,
      category,
      file: req.file,
    });

    return sendSuccess(res, 201, "Submission created successfully", {
      submission,
    });
  } catch (err) {
    return next(err);
  }
}

async function listMySubmissions(req, res, next) {
  try {
    const submissions = await submissionService.getClientSubmissions(req.user.id);
    return sendSuccess(res, 200, "Submissions retrieved successfully", {
      submissions,
    });
  } catch (err) {
    return next(err);
  }
}

async function getSubmissionById(req, res, next) {
  try {
    const submission = await submissionService.getSubmissionDetails({
      submissionId: req.params.id,
      user: req.user,
    });

    return sendSuccess(res, 200, "Submission details retrieved successfully", {
      submission,
    });
  } catch (err) {
    return next(err);
  }
}

async function uploadVersion(req, res, next) {
  try {
    const result = await submissionService.uploadNewVersion({
      submissionId: req.params.id,
      clientId: req.user.id,
      file: req.file,
    });

    return sendSuccess(res, 201, "New document version uploaded successfully", result);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createSubmission,
  listMySubmissions,
  getSubmissionById,
  uploadVersion,
};

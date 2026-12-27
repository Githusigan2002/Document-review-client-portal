const crypto = require("crypto");
const pool = require("../config/db");
const ApiError = require("../utils/ApiError");

const VALID_REVIEW_STATUSES = new Set([
  "UNDER_REVIEW",
  "CHANGES_REQUESTED",
  "APPROVED",
]);

async function getReviewQueue({ reviewerId, page = 1, limit = 10, status, search }) {
  const safePage = Number(page);
  const safeLimit = Number(limit);
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = ["s.reviewer_id = ?"];
  const params = [reviewerId];

  if (status) {
    whereClauses.push("s.status = ?");
    params.push(status);
  }

  if (search && search.trim().length > 0) {
    whereClauses.push("s.title LIKE ?");
    params.push(`%${search.trim()}%`);
  }

  const whereSql = whereClauses.join(" AND ");

  const [countRows] = await pool.execute(
    `SELECT COUNT(*) AS total
     FROM submissions s
     WHERE ${whereSql}`,
    params
  );

  const total = Number(countRows[0].total || 0);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));

  const [rows] = await pool.query(
    `SELECT
       s.id,
       s.title,
       s.category,
       s.status,
       s.created_at,
       s.updated_at,
       c.id AS client_id,
       c.name AS client_name,
       c.email AS client_email,
       (
         SELECT MAX(dv.version_number)
         FROM document_versions dv
         WHERE dv.submission_id = s.id
       ) AS latest_version_number
     FROM submissions s
     INNER JOIN clients c ON c.id = s.client_id
     WHERE ${whereSql}
     ORDER BY s.created_at DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  const items = rows.map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    status: row.status,
    latestVersionNumber: Number(row.latest_version_number || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    client: {
      id: row.client_id,
      name: row.client_name,
      email: row.client_email,
    },
  }));

  return {
    items,
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages,
    },
  };
}

async function reviewSubmission({ submissionId, reviewerId, status, feedback }) {
  if (!VALID_REVIEW_STATUSES.has(status)) {
    throw new ApiError(400, "Invalid review status", [
      {
        field: "status",
        message: "Status must be UNDER_REVIEW, CHANGES_REQUESTED, or APPROVED",
      },
    ]);
  }

  const normalizedFeedback =
    typeof feedback === "string" && feedback.trim().length > 0
      ? feedback.trim()
      : null;

  if (status === "CHANGES_REQUESTED" && (!normalizedFeedback || normalizedFeedback.length < 3)) {
    throw new ApiError(
      400,
      "Meaningful feedback is required when requesting changes",
      [
        {
          field: "feedback",
          message: "Feedback must be at least 3 characters long",
        },
      ]
    );
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();

    const [rows] = await connection.execute(
      "SELECT id, reviewer_id, status FROM submissions WHERE id = ? FOR UPDATE",
      [submissionId]
    );

    if (rows.length === 0) {
      throw new ApiError(404, "Submission not found");
    }

    const submission = rows[0];
    if (submission.reviewer_id !== reviewerId) {
      throw new ApiError(403, "Access denied");
    }

    if (submission.status === "APPROVED") {
      throw new ApiError(
        409,
        "Approved submissions are immutable and cannot be reviewed again"
      );
    }

    if (status === "APPROVED") {
      const [verRows] = await connection.execute(
        "SELECT id FROM document_versions WHERE submission_id = ? ORDER BY version_number DESC LIMIT 1",
        [submissionId]
      );
      if (verRows.length === 0) {
        throw new ApiError(409, "Cannot approve a submission with no document version");
      }
    }

    const eventId = crypto.randomUUID();

    await connection.execute(
      `INSERT INTO review_events (id, submission_id, reviewer_id, status, feedback)
       VALUES (?, ?, ?, ?, ?)`,
      [eventId, submissionId, reviewerId, status, normalizedFeedback]
    );

    await connection.execute(
      "UPDATE submissions SET status = ? WHERE id = ?",
      [status, submissionId]
    );

    await connection.commit();

    return {
      submissionId,
      status,
      reviewEvent: {
        id: eventId,
        status,
        feedback: normalizedFeedback,
        reviewerId,
      },
    };
  } catch (err) {
    try {
      await connection.rollback();
    } catch {
    }
    throw err;
  } finally {
    connection.release();
  }
}

module.exports = {
  getReviewQueue,
  reviewSubmission,
};

const crypto = require("crypto");
const pool = require("../config/db");
const ApiError = require("../utils/ApiError");
const { saveValidatedFile, deleteStoredFile } = require("./fileService");

async function selectReviewerWithLeastWork(connection) {
  const [rows] = await connection.execute(
    `SELECT
       r.id,
       r.name,
       r.email,
       COUNT(CASE WHEN s.status IN ('SUBMITTED', 'UNDER_REVIEW', 'CHANGES_REQUESTED') THEN 1 END) AS active_count
     FROM reviewers r
     LEFT JOIN submissions s ON s.reviewer_id = r.id
     GROUP BY r.id, r.name, r.email, r.created_at
     ORDER BY active_count ASC, r.created_at ASC, r.id ASC
     LIMIT 1`
  );

  if (rows.length === 0) {
    throw new ApiError(409, "No reviewers are currently available for assignment");
  }

  return rows[0];
}

async function createSubmission({ clientId, title, category, file, _faultHook }) {
  const normalizedTitle = String(title || "").trim();
  const normalizedCategory = String(category || "").trim();

  const reviewerCheckConn = await pool.getConnection();
  try {
    await selectReviewerWithLeastWork(reviewerCheckConn);
  } finally {
    reviewerCheckConn.release();
  }

  const stored = await saveValidatedFile(file);

  const connection = await pool.getConnection();
  let committed = false;

  try {
    await connection.beginTransaction();

    const assignedReviewer = await selectReviewerWithLeastWork(connection);
    const submissionId = crypto.randomUUID();
    const versionId = crypto.randomUUID();

    await connection.execute(
      `INSERT INTO submissions (id, client_id, reviewer_id, title, category, status)
       VALUES (?, ?, ?, ?, ?, 'SUBMITTED')`,
      [submissionId, clientId, assignedReviewer.id, normalizedTitle, normalizedCategory]
    );

    await connection.execute(
      `INSERT INTO document_versions
         (id, submission_id, version_number, storage_key, original_filename, mime_type, file_size, checksum, uploader_type, uploader_id)
       VALUES (?, ?, 1, ?, ?, ?, ?, ?, 'CLIENT', ?)`,
      [
        versionId,
        submissionId,
        stored.storageKey,
        stored.originalFilename,
        stored.mimeType,
        stored.fileSize,
        stored.checksum,
        clientId,
      ]
    );

    if (typeof _faultHook === "function") {
      await _faultHook({ stage: "before_commit", storageKey: stored.storageKey, submissionId });
    }

    await connection.commit();
    committed = true;

    return {
      id: submissionId,
      title: normalizedTitle,
      category: normalizedCategory,
      status: "SUBMITTED",
      reviewer: {
        id: assignedReviewer.id,
        name: assignedReviewer.name,
        email: assignedReviewer.email,
      },
      latestVersion: {
        id: versionId,
        versionNumber: 1,
        originalFilename: stored.originalFilename,
        mimeType: stored.mimeType,
        fileSize: stored.fileSize,
        checksum: stored.checksum,
      },
    };
  } catch (err) {
    try {
      await connection.rollback();
    } catch {
    }
    if (!committed) {
      await deleteStoredFile(stored.storageKey, "create_submission_db_failure");
    }
    throw err;
  } finally {
    connection.release();
  }
}

async function getClientSubmissions(clientId) {
  const [rows] = await pool.execute(
    `SELECT
       s.id,
       s.title,
       s.category,
       s.status,
       s.created_at,
       s.updated_at,
       r.id AS reviewer_id,
       r.name AS reviewer_name,
       r.email AS reviewer_email,
       (
         SELECT MAX(dv.version_number)
         FROM document_versions dv
         WHERE dv.submission_id = s.id
       ) AS latest_version_number
     FROM submissions s
     INNER JOIN reviewers r ON r.id = s.reviewer_id
     WHERE s.client_id = ?
     ORDER BY s.created_at DESC`,
    [clientId]
  );

  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    category: row.category,
    status: row.status,
    latestVersionNumber: Number(row.latest_version_number || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reviewer: {
      id: row.reviewer_id,
      name: row.reviewer_name,
      email: row.reviewer_email,
    },
  }));
}

async function getSubmissionDetails({ submissionId, user }) {
  const [subRows] = await pool.execute(
    `SELECT
       s.id,
       s.client_id,
       s.reviewer_id,
       s.title,
       s.category,
       s.status,
       s.created_at,
       s.updated_at,
       c.name AS client_name,
       c.email AS client_email,
       r.name AS reviewer_name,
       r.email AS reviewer_email
     FROM submissions s
     INNER JOIN clients c ON c.id = s.client_id
     INNER JOIN reviewers r ON r.id = s.reviewer_id
     WHERE s.id = ?
     LIMIT 1`,
    [submissionId]
  );

  if (subRows.length === 0) {
    throw new ApiError(404, "Submission not found");
  }

  const sub = subRows[0];

  if (user.role === "CLIENT" && sub.client_id !== user.id) {
    throw new ApiError(403, "Access denied");
  }
  if (user.role === "REVIEWER" && sub.reviewer_id !== user.id) {
    throw new ApiError(403, "Access denied");
  }

  const [versionRows] = await pool.execute(
    `SELECT
       id,
       version_number,
       original_filename,
       mime_type,
       file_size,
       checksum,
       uploader_type,
       uploader_id,
       created_at
     FROM document_versions
     WHERE submission_id = ?
     ORDER BY version_number ASC`,
    [submissionId]
  );

  const [eventRows] = await pool.execute(
    `SELECT
       re.id,
       re.status,
       re.feedback,
       re.created_at,
       r.id AS reviewer_id,
       r.name AS reviewer_name
     FROM review_events re
     INNER JOIN reviewers r ON r.id = re.reviewer_id
     WHERE re.submission_id = ?
     ORDER BY re.created_at ASC`,
    [submissionId]
  );

  return {
    id: sub.id,
    title: sub.title,
    category: sub.category,
    status: sub.status,
    createdAt: sub.created_at,
    updatedAt: sub.updated_at,
    client: {
      id: sub.client_id,
      name: sub.client_name,
      email: sub.client_email,
    },
    reviewer: {
      id: sub.reviewer_id,
      name: sub.reviewer_name,
      email: sub.reviewer_email,
    },
    versions: versionRows.map((v) => ({
      id: v.id,
      versionNumber: v.version_number,
      originalFilename: v.original_filename,
      mimeType: v.mime_type,
      fileSize: Number(v.file_size),
      checksum: v.checksum,
      uploaderType: v.uploader_type,
      uploaderId: v.uploader_id,
      createdAt: v.created_at,
    })),
    reviewEvents: eventRows.map((e) => ({
      id: e.id,
      status: e.status,
      feedback: e.feedback,
      createdAt: e.created_at,
      reviewer: {
        id: e.reviewer_id,
        name: e.reviewer_name,
      },
    })),
  };
}

async function uploadNewVersion({ submissionId, clientId, file, _faultHook }) {
  const [preRows] = await pool.execute(
    "SELECT id, client_id, status FROM submissions WHERE id = ? LIMIT 1",
    [submissionId]
  );

  if (preRows.length === 0) {
    throw new ApiError(404, "Submission not found");
  }
  if (preRows[0].client_id !== clientId) {
    throw new ApiError(403, "Access denied");
  }
  if (preRows[0].status === "APPROVED") {
    throw new ApiError(409, "Approved submissions are immutable and cannot be modified");
  }
  if (preRows[0].status !== "CHANGES_REQUESTED") {
    throw new ApiError(
      409,
      "A new version can only be uploaded when changes have been requested"
    );
  }

  const stored = await saveValidatedFile(file);

  const connection = await pool.getConnection();
  let committed = false;

  try {
    await connection.beginTransaction();

    const [lockedRows] = await connection.execute(
      "SELECT id, client_id, status FROM submissions WHERE id = ? FOR UPDATE",
      [submissionId]
    );

    if (lockedRows.length === 0) {
      throw new ApiError(404, "Submission not found");
    }
    const sub = lockedRows[0];
    if (sub.client_id !== clientId) {
      throw new ApiError(403, "Access denied");
    }
    if (sub.status === "APPROVED") {
      throw new ApiError(409, "Approved submissions are immutable and cannot be modified");
    }
    if (sub.status !== "CHANGES_REQUESTED") {
      throw new ApiError(
        409,
        "A new version can only be uploaded when changes have been requested"
      );
    }

    const [maxRows] = await connection.execute(
      "SELECT COALESCE(MAX(version_number), 0) AS max_version FROM document_versions WHERE submission_id = ?",
      [submissionId]
    );
    const nextVersion = Number(maxRows[0].max_version) + 1;
    const versionId = crypto.randomUUID();

    await connection.execute(
      `INSERT INTO document_versions
         (id, submission_id, version_number, storage_key, original_filename, mime_type, file_size, checksum, uploader_type, uploader_id)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'CLIENT', ?)`,
      [
        versionId,
        submissionId,
        nextVersion,
        stored.storageKey,
        stored.originalFilename,
        stored.mimeType,
        stored.fileSize,
        stored.checksum,
        clientId,
      ]
    );

    await connection.execute(
      "UPDATE submissions SET status = 'SUBMITTED' WHERE id = ?",
      [submissionId]
    );

    if (typeof _faultHook === "function") {
      await _faultHook({ stage: "before_commit", storageKey: stored.storageKey, submissionId });
    }

    await connection.commit();
    committed = true;

    return {
      submissionId,
      status: "SUBMITTED",
      version: {
        id: versionId,
        versionNumber: nextVersion,
        originalFilename: stored.originalFilename,
        mimeType: stored.mimeType,
        fileSize: stored.fileSize,
        checksum: stored.checksum,
      },
    };
  } catch (err) {
    try {
      await connection.rollback();
    } catch {
    }
    if (!committed) {
      await deleteStoredFile(stored.storageKey, "upload_version_db_failure");
    }
    throw err;
  } finally {
    connection.release();
  }
}

async function getAuthorizedDownloadRecord({ submissionId, versionNumber, versionId, user }) {
  const [subRows] = await pool.execute(
    "SELECT id, client_id, reviewer_id FROM submissions WHERE id = ? LIMIT 1",
    [submissionId]
  );

  if (subRows.length === 0) {
    throw new ApiError(404, "Submission not found");
  }

  const sub = subRows[0];
  if (user.role === "CLIENT" && sub.client_id !== user.id) {
    throw new ApiError(403, "Access denied");
  }
  if (user.role === "REVIEWER" && sub.reviewer_id !== user.id) {
    throw new ApiError(403, "Access denied");
  }

  let versionRows;
  if (versionId) {
    [versionRows] = await pool.execute(
      `SELECT id, version_number, storage_key, original_filename, mime_type, file_size, checksum
       FROM document_versions
       WHERE submission_id = ? AND id = ?
       LIMIT 1`,
      [submissionId, versionId]
    );
  } else if (versionNumber !== undefined && versionNumber !== null) {
    [versionRows] = await pool.execute(
      `SELECT id, version_number, storage_key, original_filename, mime_type, file_size, checksum
       FROM document_versions
       WHERE submission_id = ? AND version_number = ?
       LIMIT 1`,
      [submissionId, Number(versionNumber)]
    );
  } else {
    [versionRows] = await pool.execute(
      `SELECT id, version_number, storage_key, original_filename, mime_type, file_size, checksum
       FROM document_versions
       WHERE submission_id = ?
       ORDER BY version_number DESC
       LIMIT 1`,
      [submissionId]
    );
  }

  if (versionRows.length === 0) {
    throw new ApiError(404, "Document version not found");
  }

  const v = versionRows[0];
  return {
    id: v.id,
    versionNumber: v.version_number,
    storageKey: v.storage_key,
    originalFilename: v.original_filename,
    mimeType: v.mime_type,
    fileSize: Number(v.file_size),
    checksum: v.checksum,
  };
}

module.exports = {
  selectReviewerWithLeastWork,
  createSubmission,
  getClientSubmissions,
  getSubmissionDetails,
  uploadNewVersion,
  getAuthorizedDownloadRecord,
};

import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Download,
  Lock,
  MessageSquare,
  Upload,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import {
  downloadDocument,
  getSubmissionById,
  reviewSubmission,
  uploadNewVersion,
} from "../services/submissionService";
import StatusBadge from "../components/StatusBadge";
import {
  formatBytes,
  formatDate,
  getApiErrorMessage,
} from "../utils/format";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function SubmissionDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const isClient = user?.role === "CLIENT";
  const isReviewer = user?.role === "REVIEWER";

  const [submission, setSubmission] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [downloadingVersion, setDownloadingVersion] = useState(null);

  const [newFile, setNewFile] = useState(null);
  const [uploadingVersion, setUploadingVersion] = useState(false);

  const [reviewStatus, setReviewStatus] = useState("UNDER_REVIEW");
  const [feedback, setFeedback] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadSubmission = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await getSubmissionById(id);
      setSubmission(data);
    } catch (err) {
      setError(getApiErrorMessage(err, "Unable to load submission details."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadSubmission();
  }, [loadSubmission]);

  async function handleDownload(versionNumber) {
    setActionError("");
    setDownloadingVersion(versionNumber);
    try {
      await downloadDocument(id, versionNumber);
    } catch (err) {
      setActionError(getApiErrorMessage(err, "Failed to download document."));
    } finally {
      setDownloadingVersion(null);
    }
  }

  async function handleUploadVersion(e) {
    e.preventDefault();
    setActionError("");
    setActionMessage("");

    if (!newFile) {
      setActionError("Please select a PDF or TXT file for the new version.");
      return;
    }

    if (newFile.size > MAX_FILE_SIZE) {
      setActionError("File exceeds the maximum allowed size of 5 MB.");
      return;
    }

    setUploadingVersion(true);
    try {
      const result = await uploadNewVersion(id, newFile);
      setActionMessage(
        `Uploaded version v${result.version.versionNumber}. Status reset to SUBMITTED.`
      );
      setNewFile(null);
      e.target.reset();
      await loadSubmission();
    } catch (err) {
      setActionError(getApiErrorMessage(err, "Failed to upload new version."));
    } finally {
      setUploadingVersion(false);
    }
  }

  async function handleReviewSubmit(e) {
    e.preventDefault();
    setActionError("");
    setActionMessage("");

    if (reviewStatus === "CHANGES_REQUESTED" && feedback.trim().length < 3) {
      setActionError("Please provide feedback when requesting changes.");
      return;
    }

    setSubmittingReview(true);
    try {
      await reviewSubmission(id, {
        status: reviewStatus,
        feedback: feedback.trim() || undefined,
      });
      setActionMessage(`Review recorded: ${reviewStatus.replace(/_/g, " ")}.`);
      setFeedback("");
      await loadSubmission();
    } catch (err) {
      setActionError(getApiErrorMessage(err, "Failed to submit review action."));
    } finally {
      setSubmittingReview(false);
    }
  }

  if (loading) {
    return (
      <div className="container">
        <div className="empty-state">Loading submission...</div>
      </div>
    );
  }

  if (error || !submission) {
    return (
      <div className="container-sm">
        <div className="alert alert-error">
          <p className="text-strong">{error || "Submission not found."}</p>
          <br />
          <Link to={isClient ? "/submissions" : "/review-queue"} className="back-link">
            <ArrowLeft size={16} />
            Go back
          </Link>
        </div>
      </div>
    );
  }

  const isApproved = submission.status === "APPROVED";
  const canUploadNewVersion = isClient && submission.status === "CHANGES_REQUESTED";

  return (
    <div className="container">
      <Link to={isClient ? "/submissions" : "/review-queue"} className="back-link">
        <ArrowLeft size={16} />
        Back to {isClient ? "My Submissions" : "Review Queue"}
      </Link>

      <div className="card">
        <div className="card-body">
          <div className="detail-title-row">
            <h1>{submission.title}</h1>
            <StatusBadge status={submission.status} />
          </div>
          <p className="page-subtitle">
            Category: <strong>{submission.category}</strong> | ID:{" "}
            <span className="mono">{submission.id}</span>
          </p>

          <div className="meta-grid">
            <div>
              <p className="meta-label">Client</p>
              <p className="text-strong">{submission.client?.name}</p>
              <p className="text-muted">{submission.client?.email}</p>
            </div>
            <div>
              <p className="meta-label">Assigned Reviewer</p>
              <p className="text-strong">{submission.reviewer?.name}</p>
              <p className="text-muted">{submission.reviewer?.email}</p>
            </div>
            <div>
              <p className="meta-label">Created</p>
              <p className="text-strong">{formatDate(submission.createdAt)}</p>
            </div>
            <div>
              <p className="meta-label">Last Updated</p>
              <p className="text-strong">{formatDate(submission.updatedAt)}</p>
            </div>
          </div>
        </div>
      </div>

      {actionError && (
        <div role="alert" className="alert alert-error">
          {actionError}
        </div>
      )}
      {actionMessage && <div className="alert alert-success">{actionMessage}</div>}

      {isApproved && (
        <div className="alert alert-lock">
          <Lock size={16} />
          <span>
            This submission is <strong>Approved</strong> and immutable. No further
            versions or review changes are permitted.
          </span>
        </div>
      )}

      <div className="detail-grid">
        <div>
          <div className="card">
            <div className="card-header">
              <h2>Document Versions ({submission.versions?.length || 0})</h2>
            </div>

            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr>
                    <th>Version</th>
                    <th>File</th>
                    <th>Size</th>
                    <th>SHA-256</th>
                    <th className="text-right">Download</th>
                  </tr>
                </thead>
                <tbody>
                  {submission.versions?.map((v) => (
                    <tr key={v.id}>
                      <td className="text-strong">v{v.versionNumber}</td>
                      <td>
                        <p className="text-strong">{v.originalFilename}</p>
                        <p className="text-muted">
                          {v.mimeType} | {formatDate(v.createdAt)}
                        </p>
                      </td>
                      <td>{formatBytes(v.fileSize)}</td>
                      <td>
                        <span title={v.checksum} className="mono">
                          {v.checksum.slice(0, 12)}...
                        </span>
                      </td>
                      <td className="text-right">
                        <button
                          type="button"
                          onClick={() => handleDownload(v.versionNumber)}
                          disabled={downloadingVersion === v.versionNumber}
                          className="btn btn-secondary btn-sm"
                        >
                          <Download size={13} />
                          {downloadingVersion === v.versionNumber
                            ? "Loading..."
                            : "Download"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="card">
            <div className="card-header">
              <h2>
                <MessageSquare size={16} />
                Review History & Feedback
              </h2>
            </div>

            {!submission.reviewEvents || submission.reviewEvents.length === 0 ? (
              <div className="empty-state">No review events recorded yet.</div>
            ) : (
              <ul className="event-list">
                {submission.reviewEvents.map((event) => (
                  <li key={event.id} className="event-item">
                    <div className="event-top">
                      <div className="event-reviewer">
                        <StatusBadge status={event.status} />
                        <span>{event.reviewer?.name}</span>
                      </div>
                      <span className="text-muted">
                        {formatDate(event.createdAt)}
                      </span>
                    </div>
                    {event.feedback && (
                      <p className="event-feedback">{event.feedback}</p>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div>
          {isClient && (
            <div className="card">
              <div className="card-body">
                <h2>Resubmit New Version</h2>
                {canUploadNewVersion ? (
                  <form onSubmit={handleUploadVersion} className="form">
                    <p className="helper-text">
                      Changes were requested. Upload a corrected PDF or TXT file (max
                      5 MB). Previous versions and feedback remain preserved.
                    </p>
                    <input
                      type="file"
                      className="file-input"
                      accept=".pdf,.txt,application/pdf,text/plain"
                      onChange={(e) => setNewFile(e.target.files?.[0] || null)}
                      required
                    />
                    <button
                      type="submit"
                      disabled={uploadingVersion}
                      className="btn btn-primary btn-block"
                    >
                      <Upload size={16} />
                      {uploadingVersion
                        ? "Uploading..."
                        : "Upload Corrected Version"}
                    </button>
                  </form>
                ) : (
                  <p className="page-subtitle">
                    {isApproved
                      ? "This document has been approved and cannot be updated."
                      : "A new version can only be uploaded when the reviewer requests changes."}
                  </p>
                )}
              </div>
            </div>
          )}

          {isReviewer && !isApproved && (
            <div className="card">
              <div className="card-body">
                <h2>Record Review Action</h2>
                <br />
                <form onSubmit={handleReviewSubmit} className="form">
                  <div className="form-group">
                    <label htmlFor="review-status">Decision / Status</label>
                    <select
                      id="review-status"
                      className="select"
                      value={reviewStatus}
                      onChange={(e) => setReviewStatus(e.target.value)}
                    >
                      <option value="UNDER_REVIEW">Under Review</option>
                      <option value="CHANGES_REQUESTED">Changes Requested</option>
                      <option value="APPROVED">Approved (Final)</option>
                    </select>
                  </div>

                  <div className="form-group">
                    <label htmlFor="review-feedback">
                      Feedback{" "}
                      {reviewStatus === "CHANGES_REQUESTED" ? (
                        <span className="required-mark">*</span>
                      ) : (
                        <span className="optional-mark">(optional)</span>
                      )}
                    </label>
                    <textarea
                      id="review-feedback"
                      className="textarea"
                      rows={4}
                      value={feedback}
                      onChange={(e) => setFeedback(e.target.value)}
                      placeholder={
                        reviewStatus === "CHANGES_REQUESTED"
                          ? "Explain the required changes clearly..."
                          : "Optional review notes..."
                      }
                      required={reviewStatus === "CHANGES_REQUESTED"}
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={submittingReview}
                    className="btn btn-primary btn-block"
                  >
                    {submittingReview ? "Submitting..." : "Submit Review"}
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

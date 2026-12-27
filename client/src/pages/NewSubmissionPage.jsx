import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, Info, Upload } from "lucide-react";
import { createSubmission } from "../services/submissionService";
import { formatBytes, getApiErrorMessage } from "../utils/format";

const MAX_FILE_SIZE = 5 * 1024 * 1024;

export default function NewSubmissionPage() {
  const navigate = useNavigate();

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("");
  const [file, setFile] = useState(null);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  function handleFileChange(e) {
    setError("");
    const selected = e.target.files?.[0] || null;
    if (!selected) {
      setFile(null);
      return;
    }

    const ext = selected.name.split(".").pop()?.toLowerCase();
    if (!["pdf", "txt"].includes(ext)) {
      setError("Only PDF (.pdf) and plain text (.txt) files are supported.");
      e.target.value = "";
      setFile(null);
      return;
    }

    if (selected.size > MAX_FILE_SIZE) {
      setError("File exceeds the maximum allowed size of 5 MB.");
      e.target.value = "";
      setFile(null);
      return;
    }

    setFile(selected);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    setFieldErrors([]);

    if (!file) {
      setError("Please select a PDF or TXT document to upload.");
      return;
    }

    setSubmitting(true);
    try {
      const submission = await createSubmission({ title, category, file });
      navigate(`/submissions/${submission.id}`);
    } catch (err) {
      const data = err.response?.data;
      setError(getApiErrorMessage(err, "Failed to submit document."));
      setFieldErrors(Array.isArray(data?.errors) ? data.errors : []);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container-sm">
      <Link to="/submissions" className="back-link">
        <ArrowLeft size={16} />
        Back to My Submissions
      </Link>

      <div className="card">
        <div className="card-body">
          <h1>New Document Submission</h1>
          <p className="page-subtitle">
            A reviewer will be automatically assigned once your document is submitted.
          </p>

          <br />

          <div className="alert alert-info">
            <Info size={18} />
            <div>
              <p className="text-strong">Upload Requirements</p>
              <p className="alert-small">
                Supported file types: <strong>PDF (.pdf)</strong> and{" "}
                <strong>Text (.txt)</strong> | Maximum file size:{" "}
                <strong>5 MB (5,242,880 bytes)</strong>. File content and MIME type
                are verified on the server.
              </p>
            </div>
          </div>

          {error && (
            <div role="alert" className="alert alert-error">
              <p className="text-strong">{error}</p>
              {fieldErrors.length > 0 && (
                <ul className="alert-list">
                  {fieldErrors.map((item, idx) => (
                    <li key={idx}>
                      {item.field}: {item.message}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <form onSubmit={handleSubmit} className="form">
            <div className="form-group">
              <label htmlFor="title">Document title</label>
              <input
                id="title"
                type="text"
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Q4 Compliance Report"
                minLength={2}
                maxLength={200}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="category">Category</label>
              <input
                id="category"
                type="text"
                className="input"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g., Compliance, Legal, Finance"
                minLength={2}
                maxLength={100}
                required
              />
            </div>

            <div className="form-group">
              <label htmlFor="file">Document file (.pdf or .txt, max 5 MB)</label>
              <input
                id="file"
                type="file"
                className="file-input"
                accept=".pdf,.txt,application/pdf,text/plain"
                onChange={handleFileChange}
                required
              />
              {file && (
                <p className="helper-text">
                  Selected: <strong>{file.name}</strong> ({formatBytes(file.size)})
                </p>
              )}
            </div>

            <div className="form-actions">
              <Link to="/submissions" className="btn btn-secondary">
                Cancel
              </Link>
              <button
                type="submit"
                disabled={submitting}
                className="btn btn-primary"
              >
                <Upload size={16} />
                {submitting ? "Uploading..." : "Submit Document"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}

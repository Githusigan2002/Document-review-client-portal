import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Upload } from "lucide-react";
import { getMySubmissions } from "../services/submissionService";
import StatusBadge from "../components/StatusBadge";
import { formatDate, getApiErrorMessage } from "../utils/format";

export default function SubmissionsPage() {
  const [submissions, setSubmissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    getMySubmissions()
      .then((list) => {
        if (active) setSubmissions(list);
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, "Failed to load submissions."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>My Submissions</h1>
          <p className="page-subtitle">
            View all documents you have submitted, their versions, and review status.
          </p>
        </div>

        <Link to="/submissions/new" className="btn btn-primary">
          <Upload size={16} />
          New Submission
        </Link>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading submissions...</div>
        ) : submissions.length === 0 ? (
          <div className="empty-state">
            <p>You have not submitted any documents yet.</p>
            <br />
            <Link to="/submissions/new">Upload your first document</Link>
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Reviewer</th>
                  <th>Version</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {submissions.map((sub) => (
                  <tr key={sub.id}>
                    <td className="text-strong">{sub.title}</td>
                    <td>{sub.category}</td>
                    <td>{sub.reviewer?.name || "-"}</td>
                    <td>v{sub.latestVersionNumber}</td>
                    <td>
                      <StatusBadge status={sub.status} />
                    </td>
                    <td className="text-muted">{formatDate(sub.createdAt)}</td>
                    <td className="text-right">
                      <Link to={`/submissions/${sub.id}`}>Open</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

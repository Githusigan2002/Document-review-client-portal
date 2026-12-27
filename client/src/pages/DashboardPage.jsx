import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  Upload,
  ClipboardList,
  CheckCircle2,
  AlertCircle,
  Clock,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { getMySubmissions, getReviewQueue } from "../services/submissionService";
import StatusBadge from "../components/StatusBadge";
import { formatDate, getApiErrorMessage } from "../utils/format";

export default function DashboardPage() {
  const { user } = useAuth();
  const isClient = user?.role === "CLIENT";

  const [items, setItems] = useState([]);
  const [totalQueue, setTotalQueue] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    const loadData = isClient
      ? getMySubmissions().then((list) => {
        if (active) setItems(list);
      })
      : getReviewQueue({ page: 1, limit: 50 }).then((data) => {
        if (active) {
          setItems(data.items || []);
          setTotalQueue(data.pagination?.total || 0);
        }
      });

    loadData
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, "Failed to load dashboard data."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isClient]);

  const counts = items.reduce(
    (acc, item) => {
      acc[item.status] = (acc[item.status] || 0) + 1;
      return acc;
    },
    { SUBMITTED: 0, UNDER_REVIEW: 0, CHANGES_REQUESTED: 0, APPROVED: 0 }
  );

  const recentItems = items.slice(0, 5);

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>Welcome back, {user?.name}</h1>
          <p className="page-subtitle">
            {isClient
              ? "Manage your document submissions and track reviewer feedback."
              : "Review assigned submissions and record approvals or change requests."}
          </p>
        </div>

        {isClient ? (
          <Link to="/submissions/new" className="btn btn-primary">
            <Upload size={16} />
            New Submission
          </Link>
        ) : (
          <Link to="/review-queue" className="btn btn-primary">
            <ClipboardList size={16} />
            Open Review Queue
          </Link>
        )}
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span>{isClient ? "Total" : "Assigned"}</span>
            <FileText size={16} color="#9ca3af" />
          </div>
          <p className="stat-value">
            {loading ? "—" : isClient ? items.length : totalQueue}
          </p>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>In Progress</span>
            <Clock size={16} color="#d97706" />
          </div>
          <p className="stat-value">
            {loading ? "—" : counts.SUBMITTED + counts.UNDER_REVIEW}
          </p>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Changes Requested</span>
            <AlertCircle size={16} color="#dc2626" />
          </div>
          <p className="stat-value">{loading ? "—" : counts.CHANGES_REQUESTED}</p>
        </div>

        <div className="stat-card">
          <div className="stat-top">
            <span>Approved</span>
            <CheckCircle2 size={16} color="#059669" />
          </div>
          <p className="stat-value">{loading ? "—" : counts.APPROVED}</p>
        </div>
      </div>

      <div className="card">
        <div className="card-header">
          <h2>{isClient ? "Recent Submissions" : "Recent Assigned Submissions"}</h2>
          <Link to={isClient ? "/submissions" : "/review-queue"}>View all</Link>
        </div>

        {loading ? (
          <div className="empty-state">Loading...</div>
        ) : recentItems.length === 0 ? (
          <div className="empty-state">
            {isClient
              ? "No submissions yet. Upload your first document to get started."
              : "No submissions are currently assigned to you."}
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Version</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {recentItems.map((item) => (
                  <tr key={item.id}>
                    <td className="text-strong">{item.title}</td>
                    <td>{item.category}</td>
                    <td>v{item.latestVersionNumber}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="text-muted">{formatDate(item.createdAt)}</td>
                    <td className="text-right">
                      <Link to={`/submissions/${item.id}`}>View</Link>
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

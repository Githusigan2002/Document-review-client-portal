import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Search } from "lucide-react";
import { getReviewQueue } from "../services/submissionService";
import StatusBadge from "../components/StatusBadge";
import { formatDate, getApiErrorMessage } from "../utils/format";

const PAGE_LIMIT = 10;

export default function ReviewQueuePage() {
  const [items, setItems] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");

    getReviewQueue({ page, limit: PAGE_LIMIT, status, search })
      .then((data) => {
        if (active) {
          setItems(data.items || []);
          setPagination(data.pagination);
        }
      })
      .catch((err) => {
        if (active) setError(getApiErrorMessage(err, "Failed to load review queue."));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, status, search]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    setPage(1);
    setSearch(searchInput);
  }

  function handleStatusChange(e) {
    setPage(1);
    setStatus(e.target.value);
  }

  return (
    <div className="container">
      <div className="page-header">
        <div>
          <h1>Review Queue</h1>
          <p className="page-subtitle">
            Submissions assigned to you. Filter by status or search by document title.
          </p>
        </div>
      </div>

      <div className="filter-bar">
        <form onSubmit={handleSearchSubmit} className="search-form">
          <div className="search-input-wrap">
            <Search size={16} className="search-icon" />
            <input
              type="text"
              className="input search-input"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by document title..."
            />
          </div>
          <button type="submit" className="btn btn-secondary">
            Search
          </button>
        </form>

        <div className="status-filter">
          <label htmlFor="status-filter">Status:</label>
          <select
            id="status-filter"
            className="select"
            value={status}
            onChange={handleStatusChange}
          >
            <option value="">All statuses</option>
            <option value="SUBMITTED">Submitted</option>
            <option value="UNDER_REVIEW">Under Review</option>
            <option value="CHANGES_REQUESTED">Changes Requested</option>
            <option value="APPROVED">Approved</option>
          </select>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <div className="card">
        {loading ? (
          <div className="empty-state">Loading queue...</div>
        ) : items.length === 0 ? (
          <div className="empty-state">
            No submissions match your current filters.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Version</th>
                  <th>Status</th>
                  <th>Submitted</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <p className="text-strong">{item.client?.name}</p>
                      <p className="text-muted">{item.client?.email}</p>
                    </td>
                    <td className="text-strong">{item.title}</td>
                    <td>{item.category}</td>
                    <td>v{item.latestVersionNumber}</td>
                    <td>
                      <StatusBadge status={item.status} />
                    </td>
                    <td className="text-muted">{formatDate(item.createdAt)}</td>
                    <td className="text-right">
                      <Link to={`/submissions/${item.id}`}>Review</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="pagination">
          <span>
            Page <strong>{pagination.page}</strong> of{" "}
            <strong>{pagination.totalPages}</strong> ({pagination.total} total)
          </span>
          <div className="pagination-buttons">
            <button
              type="button"
              disabled={pagination.page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="btn btn-secondary btn-sm"
            >
              <ChevronLeft size={14} />
              Prev
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages || loading}
              onClick={() => setPage((p) => p + 1)}
              className="btn btn-secondary btn-sm"
            >
              Next
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

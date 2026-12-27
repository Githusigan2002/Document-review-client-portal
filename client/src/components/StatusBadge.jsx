import { formatStatusLabel } from "../utils/format";

const STATUS_CLASS = {
  SUBMITTED: "badge badge-submitted",
  UNDER_REVIEW: "badge badge-under-review",
  CHANGES_REQUESTED: "badge badge-changes-requested",
  APPROVED: "badge badge-approved",
};

export default function StatusBadge({ status }) {
  const className = STATUS_CLASS[status] || "badge";

  return <span className={className}>{formatStatusLabel(status)}</span>;
}

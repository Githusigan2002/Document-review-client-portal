import api from "./api";

export async function createSubmission({ title, category, file }) {
  const formData = new FormData();
  formData.append("title", title);
  formData.append("category", category);
  formData.append("file", file);

  const res = await api.post("/submissions", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data.data.submission;
}

export async function getMySubmissions() {
  const res = await api.get("/submissions");
  return res.data.data.submissions;
}

export async function getSubmissionById(id) {
  const res = await api.get(`/submissions/${id}`);
  return res.data.data.submission;
}

export async function uploadNewVersion(submissionId, file) {
  const formData = new FormData();
  formData.append("file", file);

  const res = await api.post(`/submissions/${submissionId}/versions`, formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });
  return res.data.data;
}

export async function getReviewQueue({ page = 1, limit = 10, status = "", search = "" }) {
  const params = { page, limit };
  if (status) params.status = status;
  if (search.trim()) params.search = search.trim();

  const res = await api.get("/review-queue", { params });
  return res.data.data;
}

export async function reviewSubmission(submissionId, { status, feedback }) {
  const res = await api.post(`/submissions/${submissionId}/review`, {
    status,
    feedback,
  });
  return res.data.data;
}

export async function downloadDocument(submissionId, versionNumber = null) {
  const url = versionNumber
    ? `/submissions/${submissionId}/versions/${versionNumber}/download`
    : `/submissions/${submissionId}/download`;

  const res = await api.get(url, { responseType: "blob" });

  const disposition = res.headers["content-disposition"] || "";
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || `document-v${versionNumber || "latest"}`;

  const blobUrl = window.URL.createObjectURL(res.data);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.setAttribute("download", filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(blobUrl);
}

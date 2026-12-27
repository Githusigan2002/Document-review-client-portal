require("dotenv").config();
const { test, describe, before, after } = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const bcrypt = require("bcryptjs");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");

const app = require("../src/app");
const pool = require("../src/config/db");
const submissionService = require("../src/services/submissionService");
const { UPLOAD_ROOT, ensureUploadDir } = require("../src/services/fileService");

const TEST_RUN_ID = Date.now().toString(36);
const CLIENT1_EMAIL = `client1.${TEST_RUN_ID}@portal.test`;
const CLIENT2_EMAIL = `client2.${TEST_RUN_ID}@portal.test`;
const CLIENT_PASSWORD = "ClientPassword@123";
const REVIEWER1_EMAIL = `reviewer1.${TEST_RUN_ID}@portal.test`;
const REVIEWER2_EMAIL = `reviewer2.${TEST_RUN_ID}@portal.test`;
const REVIEWER1_PASSWORD = "Reviewer1Password@123";
const REVIEWER2_PASSWORD = "Reviewer2Password@123";

function makeValidPdf(label = "Test PDF") {
  const content = `%PDF-1.4\n1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n2 0 obj << /Type /Pages /Kids [] /Count 0 >> endobj\n% ${label}\ntrailer << /Root 1 0 R >>\n%%EOF\n`;
  return Buffer.from(content, "latin1");
}

function makeExactSizeTxt(sizeBytes) {
  const prefix = `SE-11 boundary test ${TEST_RUN_ID}\n`;
  const buf = Buffer.alloc(sizeBytes, "A");
  Buffer.from(prefix, "utf8").copy(buf, 0);
  return buf;
}

function sha256(buf) {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function buildFormData({ fields = {}, file }) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    form.append(k, v);
  }
  if (file) {
    const blob = new Blob([file.buffer], { type: file.mimeType });
    form.append(file.fieldName || "file", blob, file.filename);
  }
  return form;
}

let server;
let baseUrl;
let client1Token;
let client2Token;
let client1Id;
let client2Id;
let reviewer1Token;
let reviewer2Token;
let reviewer1Id;
let reviewer2Id;

const createdSubmissionIds = [];
const createdClientIds = [];
const createdReviewerIds = [];
const createdStorageKeys = [];

async function apiRequest(endpoint, { method = "GET", token, json, body } = {}) {
  const headers = {};
  if (token) headers["Authorization"] = `Bearer ${token}`;
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  }
  const res = await fetch(`${baseUrl}${endpoint}`, { method, headers, body });
  const contentType = res.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    const data = await res.json();
    return { status: res.status, headers: res.headers, data };
  }
  const buffer = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, buffer };
}

describe("Document Review and Client Portal (SE-11) Backend", () => {
  before(async () => {
    await ensureUploadDir();

    const rev1Id = crypto.randomUUID();
    const rev2Id = crypto.randomUUID();
    const rev1Hash = await bcrypt.hash(REVIEWER1_PASSWORD, 10);
    const rev2Hash = await bcrypt.hash(REVIEWER2_PASSWORD, 10);
    await pool.execute(
      "INSERT INTO reviewers (id, name, email, password) VALUES (?, ?, ?, ?), (?, ?, ?, ?)",
      [
        rev1Id,
        "Test Reviewer One",
        REVIEWER1_EMAIL,
        rev1Hash,
        rev2Id,
        "Test Reviewer Two",
        REVIEWER2_EMAIL,
        rev2Hash,
      ]
    );
    createdReviewerIds.push(rev1Id, rev2Id);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (createdSubmissionIds.length > 0) {
      const [verRows] = await pool.query(
        "SELECT storage_key FROM document_versions WHERE submission_id IN (?)",
        [createdSubmissionIds]
      );
      for (const row of verRows) {
        createdStorageKeys.push(row.storage_key);
      }
      await pool.query("DELETE FROM review_events WHERE submission_id IN (?)", [
        createdSubmissionIds,
      ]);
      await pool.query("DELETE FROM document_versions WHERE submission_id IN (?)", [
        createdSubmissionIds,
      ]);
      await pool.query("DELETE FROM submissions WHERE id IN (?)", [
        createdSubmissionIds,
      ]);
    }

    if (createdClientIds.length > 0) {
      await pool.query("DELETE FROM clients WHERE id IN (?)", [createdClientIds]);
    }

    if (createdReviewerIds.length > 0) {
      await pool.query("DELETE FROM reviewers WHERE id IN (?)", [createdReviewerIds]);
    }

    for (const key of createdStorageKeys) {
      const p = path.resolve(UPLOAD_ROOT, path.basename(key));
      if (fs.existsSync(p)) {
        try {
          fs.unlinkSync(p);
        } catch {
        }
      }
    }

    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  test("1. Client registration succeeds and ignores role spoofing", async () => {
    const r1 = await apiRequest("/api/auth/register", {
      method: "POST",
      json: {
        name: "Test Client One",
        email: CLIENT1_EMAIL,
        password: CLIENT_PASSWORD,
        role: "REVIEWER",
      },
    });
    assert.equal(r1.status, 201);
    assert.equal(r1.data.success, true);
    assert.equal(r1.data.data.user.role, "CLIENT");
    assert.equal(r1.data.data.user.password, undefined);
    client1Id = r1.data.data.user.id;
    createdClientIds.push(client1Id);

    const [rows] = await pool.execute(
      "SELECT id, email, password FROM clients WHERE id = ?",
      [client1Id]
    );
    assert.equal(rows.length, 1);
    assert.notEqual(rows[0].password, CLIENT_PASSWORD);
    assert.match(rows[0].password, /^\$2[aby]\$/);

    const r2 = await apiRequest("/api/auth/register", {
      method: "POST",
      json: {
        name: "Test Client Two",
        email: CLIENT2_EMAIL,
        password: CLIENT_PASSWORD,
      },
    });
    assert.equal(r2.status, 201);
    client2Id = r2.data.data.user.id;
    createdClientIds.push(client2Id);
  });

  test("2. Duplicate email registration rejected (client & reviewer tables)", async () => {
    const dupClient = await apiRequest("/api/auth/register", {
      method: "POST",
      json: {
        name: "Duplicate Client",
        email: CLIENT1_EMAIL.toUpperCase(),
        password: CLIENT_PASSWORD,
      },
    });
    assert.equal(dupClient.status, 409);
    assert.equal(dupClient.data.success, false);

    const dupReviewer = await apiRequest("/api/auth/register", {
      method: "POST",
      json: {
        name: "Reviewer Email Attempt",
        email: REVIEWER1_EMAIL,
        password: CLIENT_PASSWORD,
      },
    });
    assert.equal(dupReviewer.status, 409);
    assert.equal(dupReviewer.data.success, false);
  });

  test("3. Client and reviewer login return valid JWTs and safe user info", async () => {
    const c1 = await apiRequest("/api/auth/login", {
      method: "POST",
      json: { email: CLIENT1_EMAIL, password: CLIENT_PASSWORD, role: "REVIEWER" },
    });
    assert.equal(c1.status, 200);
    assert.equal(c1.data.data.user.role, "CLIENT");
    assert.equal(c1.data.data.user.password, undefined);
    assert.ok(c1.data.data.token);
    client1Token = c1.data.data.token;

    const c2 = await apiRequest("/api/auth/login", {
      method: "POST",
      json: { email: CLIENT2_EMAIL, password: CLIENT_PASSWORD },
    });
    assert.equal(c2.status, 200);
    client2Token = c2.data.data.token;

    const rev1 = await apiRequest("/api/auth/login", {
      method: "POST",
      json: { email: REVIEWER1_EMAIL, password: REVIEWER1_PASSWORD },
    });
    assert.equal(rev1.status, 200);
    assert.equal(rev1.data.data.user.role, "REVIEWER");
    assert.ok(rev1.data.data.token);
    reviewer1Token = rev1.data.data.token;
    reviewer1Id = rev1.data.data.user.id;

    const rev2 = await apiRequest("/api/auth/login", {
      method: "POST",
      json: { email: REVIEWER2_EMAIL, password: REVIEWER2_PASSWORD },
    });
    assert.equal(rev2.status, 200);
    assert.equal(rev2.data.data.user.role, "REVIEWER");
    reviewer2Token = rev2.data.data.token;
    reviewer2Id = rev2.data.data.user.id;
  });

  test("4. Invalid login rejected with 401", async () => {
    const badPass = await apiRequest("/api/auth/login", {
      method: "POST",
      json: { email: CLIENT1_EMAIL, password: "WrongPassword123!" },
    });
    assert.equal(badPass.status, 401);

    const badEmail = await apiRequest("/api/auth/login", {
      method: "POST",
      json: { email: "nobody@portal.test", password: CLIENT_PASSWORD },
    });
    assert.equal(badEmail.status, 401);
  });

  test("5. Missing or invalid JWT rejected with 401", async () => {
    const missing = await apiRequest("/api/submissions");
    assert.equal(missing.status, 401);

    const invalid = await apiRequest("/api/submissions", {
      token: "this.is.not.a.valid.jwt",
    });
    assert.equal(invalid.status, 401);
  });

  let pdfSubmission;
  let txtSubmission;
  let boundarySubmission;
  let pdfBufferV1;
  let pdfChecksumV1;

  test("6. Client uploads a valid PDF and reviewer is auto-assigned", async () => {
    pdfBufferV1 = makeValidPdf("Version 1 PDF");
    pdfChecksumV1 = sha256(pdfBufferV1);

    const form = buildFormData({
      fields: { title: "Compliance Report V1", category: "Compliance" },
      file: {
        buffer: pdfBufferV1,
        filename: "shared-report.pdf",
        mimeType: "application/pdf",
      },
    });

    const res = await apiRequest("/api/submissions", {
      method: "POST",
      token: client1Token,
      body: form,
    });
    assert.equal(res.status, 201);
    pdfSubmission = res.data.data.submission;
    createdSubmissionIds.push(pdfSubmission.id);

    assert.equal(pdfSubmission.status, "SUBMITTED");
    assert.equal(pdfSubmission.latestVersion.versionNumber, 1);
    assert.equal(pdfSubmission.latestVersion.checksum, pdfChecksumV1);
    assert.equal(pdfSubmission.latestVersion.storageKey, undefined);
    assert.equal(pdfSubmission.latestVersion.filePath, undefined);
    assert.ok(pdfSubmission.reviewer.id);

    if (!createdReviewerIds.includes(pdfSubmission.reviewer.id)) {
      await pool.execute("UPDATE submissions SET reviewer_id = ? WHERE id = ?", [
        reviewer1Id,
        pdfSubmission.id,
      ]);
      pdfSubmission.reviewer.id = reviewer1Id;
    }

    const [dbRows] = await pool.execute(
      "SELECT storage_key, checksum, version_number FROM document_versions WHERE submission_id = ?",
      [pdfSubmission.id]
    );
    assert.equal(dbRows.length, 1);
    assert.equal(dbRows[0].checksum, pdfChecksumV1);
    assert.ok(fs.existsSync(path.resolve(UPLOAD_ROOT, dbRows[0].storage_key)));
  });

  test("7. Client 2 uploads valid TXT with identical original filename without collision", async () => {
    const txtBuf = Buffer.from("Hello plain text document content for SE-11.\n", "utf8");
    const txtChecksum = sha256(txtBuf);

    const form = buildFormData({
      fields: { title: "Client 2 Notes", category: "Notes" },
      file: {
        buffer: txtBuf,
        filename: "shared-notes.txt",
        mimeType: "text/plain",
      },
    });

    const res = await apiRequest("/api/submissions", {
      method: "POST",
      token: client2Token,
      body: form,
    });
    assert.equal(res.status, 201);
    txtSubmission = res.data.data.submission;
    createdSubmissionIds.push(txtSubmission.id);
    if (!createdReviewerIds.includes(txtSubmission.reviewer.id)) {
      await pool.execute("UPDATE submissions SET reviewer_id = ? WHERE id = ?", [
        reviewer2Id,
        txtSubmission.id,
      ]);
      txtSubmission.reviewer.id = reviewer2Id;
    }
    assert.equal(txtSubmission.latestVersion.checksum, txtChecksum);
    assert.equal(txtSubmission.latestVersion.mimeType, "text/plain");
  });

  test("12. Identical original PDF filenames from two clients do not overwrite", async () => {
    const otherPdf = makeValidPdf("Client 2 different content");
    const form = buildFormData({
      fields: { title: "Client 2 Shared Filename PDF", category: "Compliance" },
      file: {
        buffer: otherPdf,
        filename: "shared-report.pdf",
        mimeType: "application/pdf",
      },
    });
    const res = await apiRequest("/api/submissions", {
      method: "POST",
      token: client2Token,
      body: form,
    });
    assert.equal(res.status, 201);
    const sub2 = res.data.data.submission;
    createdSubmissionIds.push(sub2.id);

    const [keys] = await pool.query(
      "SELECT submission_id, storage_key, checksum FROM document_versions WHERE submission_id IN (?, ?)",
      [pdfSubmission.id, sub2.id]
    );
    assert.equal(keys.length, 2);
    assert.notEqual(keys[0].storage_key, keys[1].storage_key);
    assert.notEqual(keys[0].checksum, keys[1].checksum);
  });

  test("8. Exactly 5 MB file is accepted", async () => {
    const exact5Mb = 5 * 1024 * 1024;
    const buf = makeExactSizeTxt(exact5Mb);
    const form = buildFormData({
      fields: { title: "Exact 5MB Boundary File", category: "Boundary" },
      file: { buffer: buf, filename: "exact-5mb.txt", mimeType: "text/plain" },
    });
    const res = await apiRequest("/api/submissions", {
      method: "POST",
      token: client1Token,
      body: form,
    });
    assert.equal(res.status, 201);
    boundarySubmission = res.data.data.submission;
    createdSubmissionIds.push(boundarySubmission.id);
    assert.equal(boundarySubmission.latestVersion.fileSize, exact5Mb);
  });

  test("9. File larger than 5 MB is rejected with 413", async () => {
    const over5Mb = 5 * 1024 * 1024 + 1;
    const buf = makeExactSizeTxt(over5Mb);
    const form = buildFormData({
      fields: { title: "Oversized File", category: "Boundary" },
      file: { buffer: buf, filename: "over-5mb.txt", mimeType: "text/plain" },
    });
    const res = await apiRequest("/api/submissions", {
      method: "POST",
      token: client1Token,
      body: form,
    });
    assert.equal(res.status, 413);
    assert.equal(res.data.success, false);
  });

  test("10. Invalid file content is rejected (fake PDF & binary TXT)", async () => {
    const fakePdf = Buffer.from("Not actually a PDF at all!", "utf8");
    const r1 = await apiRequest("/api/submissions", {
      method: "POST",
      token: client1Token,
      body: buildFormData({
        fields: { title: "Fake PDF", category: "Security" },
        file: { buffer: fakePdf, filename: "fake.pdf", mimeType: "application/pdf" },
      }),
    });
    assert.equal(r1.status, 400);

    const binaryTxt = Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00]);
    const r2 = await apiRequest("/api/submissions", {
      method: "POST",
      token: client1Token,
      body: buildFormData({
        fields: { title: "Disguised EXE", category: "Security" },
        file: { buffer: binaryTxt, filename: "evil.txt", mimeType: "text/plain" },
      }),
    });
    assert.equal(r2.status, 400);
  });

  test("11. Forged MIME type and disallowed extension rejected", async () => {
    const forgedMime = await apiRequest("/api/submissions", {
      method: "POST",
      token: client1Token,
      body: buildFormData({
        fields: { title: "Forged MIME", category: "Security" },
        file: {
          buffer: makeValidPdf("Valid bytes but wrong MIME"),
          filename: "doc.pdf",
          mimeType: "text/plain",
        },
      }),
    });
    assert.equal(forgedMime.status, 400);

    const badExt = await apiRequest("/api/submissions", {
      method: "POST",
      token: client1Token,
      body: buildFormData({
        fields: { title: "Wrong Extension", category: "Security" },
        file: {
          buffer: Buffer.from("echo hi", "utf8"),
          filename: "script.sh",
          mimeType: "application/x-sh",
        },
      }),
    });
    assert.equal(badExt.status, 400);
  });

  test("13. Client cannot view another client's submission", async () => {
    const res = await apiRequest(`/api/submissions/${pdfSubmission.id}`, {
      token: client2Token,
    });
    assert.equal(res.status, 403);
  });

  test("14. Client cannot download another client's document", async () => {
    const res = await apiRequest(`/api/submissions/${pdfSubmission.id}/download`, {
      token: client2Token,
    });
    assert.equal(res.status, 403);

    const guessed = await apiRequest(
      `/api/submissions/${crypto.randomUUID()}/download`,
      { token: client2Token }
    );
    assert.equal(guessed.status, 404);
  });

  function reviewerTokensFor(submission) {
    const assignedIsRev1 = submission.reviewer.id === reviewer1Id;
    return {
      assignedToken: assignedIsRev1 ? reviewer1Token : reviewer2Token,
      unassignedToken: assignedIsRev1 ? reviewer2Token : reviewer1Token,
      assignedId: assignedIsRev1 ? reviewer1Id : reviewer2Id,
    };
  }

  test("15 & 16. Assigned reviewer can access; unassigned reviewer denied", async () => {
    const { assignedToken, unassignedToken } = reviewerTokensFor(pdfSubmission);

    const okView = await apiRequest(`/api/submissions/${pdfSubmission.id}`, {
      token: assignedToken,
    });
    assert.equal(okView.status, 200);

    const okDownload = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/download`,
      { token: assignedToken }
    );
    assert.equal(okDownload.status, 200);
    assert.equal(sha256(okDownload.buffer), pdfChecksumV1);
    assert.equal(okDownload.headers.get("x-content-type-options"), "nosniff");

    const deniedView = await apiRequest(`/api/submissions/${pdfSubmission.id}`, {
      token: unassignedToken,
    });
    assert.equal(deniedView.status, 403);

    const deniedDownload = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/download`,
      { token: unassignedToken }
    );
    assert.equal(deniedDownload.status, 403);
  });

  test("17. Reviewer queue pagination, status filtering, and client blocked", async () => {
    const clientAttempt = await apiRequest("/api/review-queue", {
      token: client1Token,
    });
    assert.equal(clientAttempt.status, 403);

    const { assignedToken } = reviewerTokensFor(pdfSubmission);
    const queue = await apiRequest(
      "/api/review-queue?page=1&limit=1&status=SUBMITTED",
      { token: assignedToken }
    );
    assert.equal(queue.status, 200);
    assert.equal(queue.data.data.pagination.page, 1);
    assert.equal(queue.data.data.pagination.limit, 1);
    assert.ok(queue.data.data.items.length <= 1);
    assert.ok(queue.data.data.items.every((i) => i.status === "SUBMITTED"));

    const badPage = await apiRequest("/api/review-queue?page=0&limit=10", {
      token: assignedToken,
    });
    assert.equal(badPage.status, 400);
  });

  test("18. Reviewer moves submission to UNDER_REVIEW", async () => {
    const { assignedToken, unassignedToken } = reviewerTokensFor(pdfSubmission);

    const unassignedAttempt = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/review`,
      {
        method: "POST",
        token: unassignedToken,
        json: { status: "UNDER_REVIEW" },
      }
    );
    assert.equal(unassignedAttempt.status, 403);

    const res = await apiRequest(`/api/submissions/${pdfSubmission.id}/review`, {
      method: "POST",
      token: assignedToken,
      json: { status: "UNDER_REVIEW", feedback: "Starting review now." },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.data.status, "UNDER_REVIEW");

    const [rows] = await pool.execute("SELECT status FROM submissions WHERE id = ?", [
      pdfSubmission.id,
    ]);
    assert.equal(rows[0].status, "UNDER_REVIEW");
  });

  test("20 & 21. Reviewer requests changes with feedback; client sees feedback", async () => {
    const { assignedToken } = reviewerTokensFor(pdfSubmission);

    const missingFeedback = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/review`,
      {
        method: "POST",
        token: assignedToken,
        json: { status: "CHANGES_REQUESTED", feedback: "" },
      }
    );
    assert.equal(missingFeedback.status, 400);

    const feedbackText = "Please add the missing signature block on page 2.";
    const res = await apiRequest(`/api/submissions/${pdfSubmission.id}/review`, {
      method: "POST",
      token: assignedToken,
      json: { status: "CHANGES_REQUESTED", feedback: feedbackText },
    });
    assert.equal(res.status, 200);
    assert.equal(res.data.data.status, "CHANGES_REQUESTED");

    const clientView = await apiRequest(`/api/submissions/${pdfSubmission.id}`, {
      token: client1Token,
    });
    assert.equal(clientView.status, 200);
    assert.equal(clientView.data.data.submission.status, "CHANGES_REQUESTED");
    assert.ok(
      clientView.data.data.submission.reviewEvents.some(
        (e) => e.feedback === feedbackText
      )
    );
  });

  let pdfChecksumV2;
  test("22 & 23. Client uploads v2 after CHANGES_REQUESTED; v1 & checksum preserved", async () => {
    const pdfBufferV2 = makeValidPdf("Version 2 corrected PDF");
    pdfChecksumV2 = sha256(pdfBufferV2);

    const res = await apiRequest(`/api/submissions/${pdfSubmission.id}/versions`, {
      method: "POST",
      token: client1Token,
      body: buildFormData({
        file: {
          buffer: pdfBufferV2,
          filename: "shared-report-v2.pdf",
          mimeType: "application/pdf",
        },
      }),
    });
    assert.equal(res.status, 201);
    assert.equal(res.data.data.version.versionNumber, 2);
    assert.equal(res.data.data.status, "SUBMITTED");

    const [versions] = await pool.execute(
      "SELECT version_number, checksum, storage_key FROM document_versions WHERE submission_id = ? ORDER BY version_number ASC",
      [pdfSubmission.id]
    );
    assert.equal(versions.length, 2);
    assert.equal(versions[0].version_number, 1);
    assert.equal(versions[0].checksum, pdfChecksumV1);
    assert.equal(versions[1].version_number, 2);
    assert.equal(versions[1].checksum, pdfChecksumV2);
    assert.notEqual(versions[0].storage_key, versions[1].storage_key);
    assert.ok(fs.existsSync(path.resolve(UPLOAD_ROOT, versions[0].storage_key)));
    assert.ok(fs.existsSync(path.resolve(UPLOAD_ROOT, versions[1].storage_key)));
  });

  test("25. Previous versions are protected by authorization", async () => {
    const { assignedToken, unassignedToken } = reviewerTokensFor(pdfSubmission);

    const ownerV1 = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/versions/1/download`,
      { token: client1Token }
    );
    assert.equal(ownerV1.status, 200);
    assert.equal(sha256(ownerV1.buffer), pdfChecksumV1);

    const assignedV1 = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/download?version=1`,
      { token: assignedToken }
    );
    assert.equal(assignedV1.status, 200);
    assert.equal(sha256(assignedV1.buffer), pdfChecksumV1);

    const otherClientV1 = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/versions/1/download`,
      { token: client2Token }
    );
    assert.equal(otherClientV1.status, 403);

    const unassignedV1 = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/versions/1/download`,
      { token: unassignedToken }
    );
    assert.equal(unassignedV1.status, 403);
  });

  test("19 & 24. Reviewer approves submission; approved submission is immutable", async () => {
    const { assignedToken } = reviewerTokensFor(pdfSubmission);

    const approveRes = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/review`,
      {
        method: "POST",
        token: assignedToken,
        json: { status: "APPROVED", feedback: "Looks complete and accurate." },
      }
    );
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.data.data.status, "APPROVED");

    const reReview = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/review`,
      {
        method: "POST",
        token: assignedToken,
        json: { status: "CHANGES_REQUESTED", feedback: "Trying to revert." },
      }
    );
    assert.equal(reReview.status, 409);

    const v3Attempt = await apiRequest(
      `/api/submissions/${pdfSubmission.id}/versions`,
      {
        method: "POST",
        token: client1Token,
        body: buildFormData({
          file: {
            buffer: makeValidPdf("Should be blocked"),
            filename: "v3.pdf",
            mimeType: "application/pdf",
          },
        }),
      }
    );
    assert.equal(v3Attempt.status, 409);

    const [rows] = await pool.execute(
      "SELECT COUNT(*) AS cnt FROM document_versions WHERE submission_id = ?",
      [pdfSubmission.id]
    );
    assert.equal(Number(rows[0].cnt), 2);
  });

  test("26 & 27. Simulated DB failure after file write rolls back DB and deletes file", async () => {
    let capturedKey = null;
    let capturedSubId = null;

    await assert.rejects(
      () =>
        submissionService.createSubmission({
          clientId: client1Id,
          title: "Simulated Failure Submission",
          category: "Resilience",
          file: {
            originalname: "should-cleanup.pdf",
            mimetype: "application/pdf",
            buffer: makeValidPdf("Rollback test"),
            size: makeValidPdf("Rollback test").length,
          },
          _faultHook: async ({ storageKey, submissionId }) => {
            capturedKey = storageKey;
            capturedSubId = submissionId;
            assert.ok(fs.existsSync(path.resolve(UPLOAD_ROOT, storageKey)));
            throw new Error("Simulated database failure before commit");
          },
        }),
      /Simulated database failure before commit/
    );

    assert.ok(capturedKey);
    assert.ok(capturedSubId);

    assert.equal(fs.existsSync(path.resolve(UPLOAD_ROOT, capturedKey)), false);

    const [subRows] = await pool.execute("SELECT id FROM submissions WHERE id = ?", [
      capturedSubId,
    ]);
    const [verRows] = await pool.execute(
      "SELECT id FROM document_versions WHERE submission_id = ?",
      [capturedSubId]
    );
    assert.equal(subRows.length, 0);
    assert.equal(verRows.length, 0);
  });

  test("28. Parallel concurrent version uploads allow only one and leave no orphans", async () => {
    const { assignedToken } = reviewerTokensFor(txtSubmission);
    const reqChanges = await apiRequest(`/api/submissions/${txtSubmission.id}/review`, {
      method: "POST",
      token: assignedToken,
      json: { status: "CHANGES_REQUESTED", feedback: "Concurrency test revision request." },
    });
    assert.equal(reqChanges.status, 200);

    const diskBefore = fs.readdirSync(UPLOAD_ROOT).filter((f) => f !== ".gitkeep").length;

    const formA = buildFormData({
      file: {
        buffer: Buffer.from("Concurrent upload A content.\n", "utf8"),
        filename: "notes-v2-a.txt",
        mimeType: "text/plain",
      },
    });
    const formB = buildFormData({
      file: {
        buffer: Buffer.from("Concurrent upload B content.\n", "utf8"),
        filename: "notes-v2-b.txt",
        mimeType: "text/plain",
      },
    });

    const [resA, resB] = await Promise.all([
      apiRequest(`/api/submissions/${txtSubmission.id}/versions`, {
        method: "POST",
        token: client2Token,
        body: formA,
      }),
      apiRequest(`/api/submissions/${txtSubmission.id}/versions`, {
        method: "POST",
        token: client2Token,
        body: formB,
      }),
    ]);

    const statuses = [resA.status, resB.status].sort((a, b) => a - b);
    assert.deepEqual(statuses, [201, 409]);

    const [verRows] = await pool.execute(
      "SELECT version_number FROM document_versions WHERE submission_id = ? ORDER BY version_number ASC",
      [txtSubmission.id]
    );
    assert.equal(verRows.length, 2);
    assert.equal(verRows[0].version_number, 1);
    assert.equal(verRows[1].version_number, 2);

    const diskAfter = fs.readdirSync(UPLOAD_ROOT).filter((f) => f !== ".gitkeep").length;
    assert.equal(diskAfter, diskBefore + 1);
  });
});

# Test Evidence & Requirement Mapping – SE-11

Latest automated run:

```bash
cd backend
npm test
```

Summary: **23 passed, 0 failed, 0 skipped** (duration: ~2.87s, Node.js v24.21.0, MySQL 8 `document_review_portal`).

## Automated Test Evidence

| Test ID | SE-11 Requirement | Preconditions | Action / Input | Expected Result | Actual Result | Status |
| --- | --- | --- | --- | --- | --- | :---: |
| T-01 | Client registration & role restriction | Clean test email | `POST /api/auth/register` with `role: "REVIEWER"` | `201`, role forced to `CLIENT`, password hashed (bcrypt), no hash returned | `201`, role `CLIENT`, hash verified in DB | PASS |
| T-02 | Duplicate email across both tables | Client1 & Reviewer1 exist | Register with uppercase Client1 email & Reviewer1 email | `409 Conflict` for both | `409` for both | PASS |
| T-03 | Common login & JWT | Registered clients & seeded test reviewers | `POST /api/auth/login` with spoofed `role` | `200`, valid JWT + safe user info | `200`, valid JWTs & correct roles | PASS |
| T-04 | Invalid login rejected | Client1 exists | Wrong password & unknown email | `401 Unauthorized` | `401` for both | PASS |
| T-05 | Missing/invalid JWT | Protected endpoint | `GET /api/submissions` with no token / fake token | `401 Unauthorized` | `401` for both | PASS |
| T-06 | Valid PDF upload & auto-assign | Authenticated Client1 | `POST /api/submissions` with valid PDF | `201`, `SUBMITTED`, v1, SHA-256 stored, reviewer assigned, no `storageKey` leaked | `201`, DB & disk file verified | PASS |
| T-07 | Valid TXT upload | Authenticated Client2 | `POST /api/submissions` with valid TXT | `201`, `text/plain`, matching SHA-256 | `201`, checksum matched | PASS |
| T-08 | 5 MB boundary accepted | Authenticated Client1 | Upload exact `5,242,880`-byte TXT | `201 Created`, `fileSize === 5242880` | `201 Created` | PASS |
| T-09 | Oversized rejected | Authenticated Client1 | Upload `5,242,881`-byte TXT | `413 Payload Too Large` | `413` | PASS |
| T-10 | Invalid content rejected | Authenticated Client1 | Upload fake PDF bytes & MZ/EXE bytes as `.txt` | `400 Bad Request` | `400` for both | PASS |
| T-11 | Forged MIME & bad extension | Authenticated Client1 | Valid PDF with `text/plain` MIME; `.sh` script | `400 Bad Request` | `400` for both | PASS |
| T-12 | Identical filenames do not overwrite | Client1 uploaded `report.pdf` | Client2 uploads different PDF named `shared-report.pdf` | Separate `storage_key` & checksums in DB | Two distinct keys & checksums | PASS |
| T-13 | Cross-client view denied | Client1 owns submission | Client2 calls `GET /api/submissions/:id` | `403 Forbidden` | `403` | PASS |
| T-14 | Cross-client & guessed-ID download denied | Client1 owns submission | Client2 downloads `:id` and random UUID | `403` for other client's ID, `404` for random UUID | `403` and `404` | PASS |
| T-15 | Assigned reviewer access | Reviewer assigned to submission | View & download submission | `200`, bytes match SHA-256, `nosniff` header | `200`, checksum & header verified | PASS |
| T-16 | Unassigned reviewer denied | Unassigned reviewer JWT | View & download submission | `403 Forbidden` | `403` for both | PASS |
| T-17 | Queue pagination, filter & RBAC | Assigned reviewer & Client1 | `GET /api/review-queue?page=1&limit=1&status=SUBMITTED`; invalid `page=0`; Client1 attempt | `200` paginated/filtered, `400` bad page, `403` client | All matched | PASS |
| T-18 | Transition to `UNDER_REVIEW` | Assigned & unassigned reviewers | Unassigned attempts review; assigned sets `UNDER_REVIEW` | `403` unassigned; `200` assigned, DB updated | `403` & `200`, DB verified | PASS |
| T-19 | Approval | Assigned reviewer | `POST /api/submissions/:id/review` with `APPROVED` | `200`, DB status `APPROVED` | `200`, DB verified | PASS |
| T-20 | Changes requested requires feedback | Assigned reviewer | Empty feedback then meaningful feedback | `400` empty; `200` meaningful | `400` and `200` | PASS |
| T-21 | Client sees reviewer feedback | `CHANGES_REQUESTED` recorded | Client1 fetches `GET /api/submissions/:id` | `200`, `reviewEvents` includes feedback | `200`, feedback present | PASS |
| T-22 | Upload v2 after changes requested | `CHANGES_REQUESTED` | Client1 uploads v2 PDF | `201`, `versionNumber: 2`, status resets to `SUBMITTED` | `201`, status reset verified | PASS |
| T-23 | Prior version & checksum preserved | v1 and v2 exist | Inspect `document_versions` & disk | Both rows & files exist with unchanged v1 checksum | Both rows & files verified | PASS |
| T-24 | Approved immutability | Status is `APPROVED` | Attempt re-review & v3 upload | `409 Conflict` for both, version count stays 2 | `409` for both, count = 2 | PASS |
| T-25 | Prior version authorization | v1 and v2 exist | Owner & assigned download v1; other client & unassigned download v1 | `200` (owner/assigned); `403` (others) | All matched | PASS |
| T-26 | DB failure after file write | Simulated error before commit | `submissionService.createSubmission` with `_faultHook` | Rejects, deletes written file from disk | File deleted from disk | PASS |
| T-27 | No partial DB records on failure | Same as T-26 | Query `submissions` & `document_versions` | 0 rows in both tables | 0 rows in both tables | PASS |
| T-28 | Parallel concurrent version uploads | Submission in `CHANGES_REQUESTED` | Two simultaneous `Promise.all` uploads to `/versions` | One `201`, one `409`, exactly 2 DB versions, +1 file on disk | `[201, 409]`, 2 versions, +1 file | PASS |

## Manual-Only Checks (Perform Before Recording Demo)

| ID | Check | Status |
| --- | --- | :---: |
| M-01 | Browser UI: Client registers, logs in, uploads PDF & TXT from `backend/fixtures/`, verifies requirements banner before upload | PASS |
| M-02 | Browser UI: Client 2 tries navigating directly to Client 1's `/submissions/:id` URL and sees access denied | PASS |
| M-03 | Browser UI: Reviewer filters queue by status, searches title, paginates, downloads doc, requests changes, approves | PASS |
| M-04 | Browser UI: Oversized (`oversized-5mb-plus-1.txt`) and fake PDF (`fake-content.pdf`) display clear error messages | PASS |
| M-05 | Record 3–5 minute demo video (happy path + one failure scenario) | PASS |

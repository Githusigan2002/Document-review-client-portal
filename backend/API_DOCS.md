# API Documentation – Document Review and Client Portal

Base URL: `http://localhost:5000/api`

## Standard Response Format

**Success:**
```json
{
  "success": true,
  "message": "Operation completed successfully",
  "data": {}
}
```

**Error:**
```json
{
  "success": false,
  "message": "Access denied",
  "errors": []
}
```

---

## Health

### `GET /health`
Check API availability.

---

## Authentication

### `POST /auth/register` *(Public)*
Registers a new **CLIENT** account. Any `role` field in the request body is ignored.

```json
{
  "name": "Client One",
  "email": "client1@portal.test",
  "password": "ClientPassword@123"
}
```

**201 Created**
```json
{
  "success": true,
  "message": "Client registered successfully",
  "data": {
    "user": {
      "id": "<uuid>",
      "name": "Client One",
      "email": "client1@portal.test",
      "role": "CLIENT"
    }
  }
}
```

### `POST /auth/login` *(Public)*
Common login endpoint for both `CLIENT` and `REVIEWER`. Any `role` field in the request body is ignored.

```json
{
  "email": "client1@portal.test",
  "password": "ClientPassword@123"
}
```

**200 OK**
```json
{
  "success": true,
  "message": "Login successful",
  "data": {
    "token": "<jwt>",
    "user": {
      "id": "<uuid>",
      "name": "Client One",
      "email": "client1@portal.test",
      "role": "CLIENT"
    }
  }
}
```

### `GET /auth/me` *(Authenticated)*
Returns the authenticated user decoded from the JWT.

---

## Client Submissions

All endpoints below require `Authorization: Bearer <token>`.

### `POST /submissions` *(CLIENT only)*
`multipart/form-data`:
- `title` (string, 2–200 chars)
- `category` (string, 2–100 chars)
- `file` (`.pdf` or `.txt`, max 5 MB / `5242880` bytes)

**201 Created** returns the created submission (`status: "SUBMITTED"`), assigned reviewer, and `latestVersion` (with `checksum`, `fileSize`, `mimeType`, `originalFilename` — never `storageKey` or filesystem path).

### `GET /submissions` *(CLIENT only)*
Returns only the authenticated client's submissions with `latestVersionNumber`, `status`, dates, and assigned reviewer info.

### `GET /submissions/:id` *(Owner CLIENT or Assigned REVIEWER)*
Returns submission details, full `versions` history (checksums & metadata, no storage keys), and full `reviewEvents` history (feedback).

### `POST /submissions/:id/versions` *(Owner CLIENT only)*
`multipart/form-data` with field `file`.
- Allowed only when submission status is `CHANGES_REQUESTED`.
- Returns `409 Conflict` for `APPROVED` (immutable) or any other status.
- Increments `version_number`, preserves previous versions and review events, and sets status back to `SUBMITTED`.

---

## Reviewer Queue & Actions

### `GET /review-queue?page=1&limit=10&status=SUBMITTED&search=report` *(REVIEWER only)*
Returns only submissions assigned to the authenticated reviewer, paginated and optionally filtered by `status` and `search` (title substring).

### `POST /submissions/:id/review` *(Assigned REVIEWER only)*
```json
{
  "status": "CHANGES_REQUESTED",
  "feedback": "Please add the missing signature block on page 2."
}
```
Supported statuses: `UNDER_REVIEW`, `CHANGES_REQUESTED` (requires feedback >= 3 chars), `APPROVED`.
- Creates a `review_events` record and updates `submissions.status` atomically.
- Returns `409 Conflict` if the submission is already `APPROVED`.

---

## Protected Downloads

### `GET /submissions/:id/download` *(Owner CLIENT or Assigned REVIEWER)*
Streams the latest version securely with `Content-Disposition: attachment` (sanitized original filename), `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`, `X-Document-Version`, and `X-Document-Checksum-Sha256`.

Optional query parameters:
- `?version=1` — download a specific version number
- `?versionId=<uuid>` — download a specific version ID

### `GET /submissions/:id/versions/:version/download` *(Owner CLIENT or Assigned REVIEWER)*
Alternate path-based route to download a specific version number with identical authorization checks.

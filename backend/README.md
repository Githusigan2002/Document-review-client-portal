# Document Review and Client Portal – Backend (SE-11)

Secure, modular Node.js/Express REST API backed by MySQL 8 (`mysql2/promise`) for the SE-11 Document Review and Client Portal technical assessment.

## Technology Stack

- **Runtime:** Node.js (CommonJS)
- **Framework:** Express 4
- **Database:** MySQL 8 via `mysql2/promise` (connection pooling + prepared/parameterized queries + transactions)
- **Authentication:** JWT (`jsonwebtoken`) + `bcryptjs`
- **File Uploads:** Multer (memory storage + server-side content & byte validation)
- **Security:** Helmet, CORS allowlist, path-traversal protection, private storage outside web root
- **Validation:** `express-validator`
- **Configuration:** `dotenv`
- **Testing:** Node built-in test runner (`node:test`, `node:assert`)

> No ORM (Prisma/Sequelize/Mongoose) is used. All queries target the existing `document_review_portal` MySQL schema directly.

## Existing Database Schema (`document_review_portal`)

The backend inspects and uses the 5 pre-existing tables without dropping or altering them:

| Table | Primary Key | Key Columns |
| --- | --- | --- |
| `clients` | `id` (`CHAR(36)` UUID) | `name`, `email` (UNIQUE), `password`, `created_at` |
| `reviewers` | `id` (`CHAR(36)` UUID) | `name`, `email` (UNIQUE), `password`, `created_at` |
| `submissions` | `id` (`CHAR(36)` UUID) | `client_id` (FK), `reviewer_id` (FK), `title`, `category`, `status` ENUM(`SUBMITTED`,`UNDER_REVIEW`,`CHANGES_REQUESTED`,`APPROVED`), `created_at`, `updated_at` |
| `document_versions` | `id` (`CHAR(36)` UUID) | `submission_id` (FK), `version_number`, `storage_key` (UNIQUE), `original_filename`, `mime_type`, `file_size`, `checksum` (`CHAR(64)` SHA-256), `uploader_type` ENUM(`CLIENT`,`REVIEWER`), `uploader_id`, `created_at` |
| `review_events` | `id` (`CHAR(36)` UUID) | `submission_id` (FK), `reviewer_id` (FK), `status` ENUM(`UNDER_REVIEW`,`CHANGES_REQUESTED`,`APPROVED`), `feedback`, `created_at` |

## Prerequisites

- Node.js 18+ (tested on Node.js 24.21.0)
- MySQL 8.0 running with the `document_review_portal` database and tables created

## Installation & Setup

```bash
cd backend
npm install
cp .env.example .env
```

Edit `.env` with your local MySQL credentials and a strong random `JWT_SECRET`:

```env
PORT=5000
NODE_ENV=development

DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=document_review_portal
DB_CONNECTION_LIMIT=10

JWT_SECRET=replace_with_a_long_random_secret_at_least_32_chars
JWT_EXPIRES_IN=1d

UPLOAD_DIR=./storage/uploads
MAX_FILE_SIZE_BYTES=5242880

CORS_ORIGIN=http://localhost:5173
```

## Seed Reviewers (Idempotent)

Reviewer accounts are created only through the seed script (never via public registration):

```bash
npm run seed
```

### Sample Reviewer Credentials (Local Development Only)

| Name | Email | Password |
| --- | --- | --- |
| Alice Reviewer | `reviewer1@portal.test` | `Reviewer1@123` |
| Bob Reviewer | `reviewer2@portal.test` | `Reviewer2@123` |

*(Override passwords using `SEED_REVIEWER1_PASSWORD` and `SEED_REVIEWER2_PASSWORD` in `.env` if desired.)*

### Creating Two Client Test Accounts

Register clients via the public registration endpoint:

```bash
curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Client One","email":"client1@portal.test","password":"ClientPassword@123"}'

curl -X POST http://localhost:5000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{"name":"Client Two","email":"client2@portal.test","password":"ClientPassword@123"}'
```

## Start the Server

```bash
# Production
npm start

# Development (auto-restart via nodemon)
npm run dev
```

Health check: `GET http://localhost:5000/api/health`

## Core Architecture & Workflows

### Reviewer Auto-Assignment
On `POST /api/submissions`, the backend selects the reviewer with the **fewest active (non-`APPROVED`) submissions**. Ties are broken deterministically by `reviewers.created_at ASC, reviewers.id ASC`.

### File Storage & Validation
- Files are stored in `UPLOAD_DIR` (`./storage/uploads`), outside any public static route.
- Multer uses `memoryStorage()` so invalid, oversized, or forged files are **never written to disk**.
- Allowed types:
  - `.pdf` (`application/pdf` / `application/x-pdf`) — verified by `%PDF-x.y` magic header and `%%EOF` trailer.
  - `.txt` (`text/plain`) — verified as valid UTF-8 with no null bytes, no known binary headers (EXE/PDF/PNG/JPEG/ZIP/etc.), and minimal control bytes.
- Size limit: strictly `<= 5,242,880` bytes (5 MB). Larger files return `413 Payload Too Large`.
- Storage keys: `${Date.now()}-${48-hex-random-chars}.${ext}` — completely decoupled from original filenames, written with `{ flag: "wx" }` to prevent collisions or silent overwrites.
- SHA-256 checksums are computed from the validated bytes and stored in `document_versions.checksum`.
- Physical paths and `storage_key` values are **never** exposed in API responses.

### File / Database Consistency & Orphan Cleanup Strategy
1. **Before disk write:** Reviewer availability (or ownership & `CHANGES_REQUESTED` status for new versions) is checked.
2. **File write:** Validated buffer is written using an exclusive random storage key.
3. **Transaction:** `submissions` + `document_versions` writes occur inside a single MySQL transaction (with `SELECT ... FOR UPDATE` on updates).
4. **Compensating rollback:** If the DB transaction fails for any reason, the transaction is rolled back and `deleteStoredFile()` immediately deletes the newly written file. Cleanup failures are logged with `[FILE_CLEANUP_FAILURE]` and the storage key.
5. **Orphan reconciliation script:** Run periodically or after unexpected crashes to detect and optionally remove files on disk not referenced by `document_versions.storage_key`:

```bash
# Dry run (report only)
npm run cleanup:orphans

# Delete orphaned files
npm run cleanup:orphans -- --delete
```

## Automated Testing

Run the full integration test suite against MySQL:

```bash
npm test
```

The suite uses 2 clients and 2 reviewers, checks both HTTP status codes and persisted MySQL state / files on disk, and cleans up all test-created submissions, versions, review events, clients, and files afterward (leaving seeded reviewers intact).

See [API_DOCS.md](./API_DOCS.md) for endpoint examples and [PERMISSIONS.md](./PERMISSIONS.md) for the access-control matrix.

## Known Limitations

- Rate limiting is not yet enabled on `/api/auth/login` or `/api/auth/register` (recommended for production deployment).
- Email uniqueness across `clients` and `reviewers` is enforced in application logic within a transaction because MySQL does not natively support cross-table UNIQUE constraints.
- Uploads use `multer.memoryStorage()` for the 5 MB limit; if the limit is ever raised significantly, switch to temp-disk streaming before validation.
- No password reset or email verification flow is included (out of scope for SE-11 prototype).
- Multer v1 emits an npm deprecation notice recommending v2; pinning `multer@1.4.5-lts.1` keeps CommonJS Express 4 compatibility stable here.

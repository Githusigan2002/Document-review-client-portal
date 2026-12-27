# Document Review and Client Portal (SE-11)

Full-stack prototype for the **SE-11 Document Review and Client Portal** technical assessment. Clients register, sign in, and submit PDF/TXT documents (up to 5 MB). Submissions are automatically assigned to the least-loaded reviewer, who can filter/paginate their queue, download documents securely, move submissions to `UNDER_REVIEW`, request changes with feedback, or approve them. Approved submissions are immutable, and every prior version, checksum, and review event is preserved.

## Project Structure

```text
Project/
  backend/                  # Node.js + Express (CommonJS) + mysql2/promise API
    sql/schema.sql          # MySQL 8 schema (IF NOT EXISTS)
    scripts/
      seedReviewers.js      # Idempotent reviewer seed script
      cleanupOrphans.js     # Disk vs DB orphan reconciliation script
      generateFixtures.js   # Synthetic SE-11 test fixture generator
    src/                    # config, controllers, middleware, routes, services, utils
    storage/uploads/        # Private upload directory (outside web root)
    tests/portal.test.js    # Self-contained automated integration & concurrency tests
    erd.puml                # Black-and-white PlantUML ERD
    file-lifecycle.puml     # Black-and-white PlantUML File Lifecycle diagram
    API_DOCS.md             # Endpoint documentation with examples
    PERMISSIONS.md          # Authorization matrix
  client/                   # React 19 + Vite 8 + Plain CSS SPA
    src/                    # components, context, pages, services, utils
  TEST_EVIDENCE.md          # Requirement-to-test mapping & actual test results
  README.md                 # This file
```

## Technology Stack & Dependency Versions

| Layer | Key Packages |
| --- | --- |
| **Backend** | Node.js (CommonJS, tested on v24.21.0), `express ^4.21.2`, `mysql2 ^3.12.0`, `jsonwebtoken ^9.0.2`, `bcryptjs ^2.4.3`, `multer ^1.4.5-lts.1`, `helmet ^8.0.0`, `express-validator ^7.2.1`, `cors ^2.8.5`, `dotenv ^16.4.7` |
| **Frontend** | `react ^19.3.1`, `react-dom ^19.3.1`, `react-router-dom ^7.18.8`, `axios ^1.23.0`, `lucide-react ^1.96.0`, `vite ^8.4.5` (Plain CSS) |
| **Database** | MySQL 8.0 (`document_review_portal`) |

## Fresh Setup Instructions

### 1. Database Setup
Import the schema into MySQL 8:
```bash
mysql -u root -p < backend/sql/schema.sql
```

### 2. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
# Edit .env with your MySQL credentials and a strong random JWT_SECRET
npm run seed
npm run dev
```
Backend runs at `http://localhost:5000` (health check: `GET /api/health`).

### 3. Frontend Setup
```bash
cd client
npm install
npm run dev
```
Frontend runs at `http://localhost:5173`.

## Sample Credentials (Local Development Only)

Reviewer accounts are created by `npm run seed` (never via public registration):

| Role | Name | Email | Password |
| --- | --- | --- | --- |
| REVIEWER | Alice Reviewer | `reviewer1@portal.test` | `Reviewer1@123` |
| REVIEWER | Bob Reviewer | `reviewer2@portal.test` | `Reviewer2@123` |

Create client accounts via the UI (`/register`) or `POST /api/auth/register`.

## Synthetic Test Fixtures & Demo Reset

Generate synthetic fixture files (two identical filenames `report.pdf`, `report-v2.pdf`, `notes.txt`, exact 5 MB boundary file, 5 MB + 1 byte oversized file, wrong extension `.sh`, and fake `.pdf`):

```bash
cd backend
npm run generate:fixtures
```
Files are written to `backend/fixtures/` (gitignored so 5 MB files are not committed).

### Resetting the Demo Environment
To reset submissions and uploaded files while keeping seeded reviewers:
```sql
USE document_review_portal;
DELETE FROM review_events;
DELETE FROM document_versions;
DELETE FROM submissions;
DELETE FROM clients;
```
Then remove uploaded files and re-verify:
```bash
cd backend
npm run cleanup:orphans -- --delete
npm run seed
```

## Automated Tests

```bash
cd backend
npm test
```
The suite creates isolated temporary clients and reviewers, verifies HTTP responses, persisted MySQL state, files on disk, and cleans up after itself without touching your existing accounts. See [TEST_EVIDENCE.md](./TEST_EVIDENCE.md) for the full requirement-to-test mapping and latest results (**23/23 passed**).

## Diagrams

### Entity Relationship Diagram (ERD)
*(Also available as black-and-white PlantUML in [backend/erd.puml](./backend/erd.puml).)*

```mermaid
erDiagram
    clients ||--o{ submissions : "submits"
    reviewers ||--o{ submissions : "assigned to"
    submissions ||--o{ document_versions : "has versions"
    submissions ||--o{ review_events : "has review history"
    reviewers ||--o{ review_events : "creates"

    clients {
        char_36 id PK
        varchar_100 name
        varchar_150 email UK
        varchar_255 password
        timestamp created_at
    }
    reviewers {
        char_36 id PK
        varchar_100 name
        varchar_150 email UK
        varchar_255 password
        timestamp created_at
    }
    submissions {
        char_36 id PK
        char_36 client_id FK
        char_36 reviewer_id FK
        varchar_200 title
        varchar_100 category
        enum status
        timestamp created_at
        timestamp updated_at
    }
    document_versions {
        char_36 id PK
        char_36 submission_id FK
        int version_number
        varchar_255 storage_key UK
        varchar_255 original_filename
        varchar_100 mime_type
        bigint file_size
        char_64 checksum
        enum uploader_type
        char_36 uploader_id
        timestamp created_at
    }
    review_events {
        char_36 id PK
        char_36 submission_id FK
        char_36 reviewer_id FK
        enum status
        text feedback
        timestamp created_at
    }
```

### File Lifecycle & Failure Recovery
*(Also available as black-and-white PlantUML in [backend/file-lifecycle.puml](./backend/file-lifecycle.puml).)*

```mermaid
flowchart TD
    A["Client uploads PDF/TXT (<= 5 MB)"] --> B{"Server validates size,\nextension, MIME & bytes"}
    B -- Invalid --> C["Reject 400 / 413\nNothing written to disk or DB"]
    B -- Valid --> D["Generate random storage_key\nCompute SHA-256 checksum\nWrite to private storage (wx)"]
    D --> E["MySQL Transaction:\nAuto-assign reviewer\nInsert submission + version"]
    E -- DB Error --> F["ROLLBACK + deleteStoredFile()\nLog [FILE_CLEANUP_FAILURE] if unlink fails\nRecoverable via cleanup:orphans"]
    E -- Commit --> G["Assigned Reviewer views queue\n& downloads via authorized stream"]
    G --> H["UNDER_REVIEW recorded"]
    H --> I{"Decision"}
    I -- CHANGES_REQUESTED --> J["Feedback saved in review_events\nOwner uploads v2 (new key + SHA-256)\nPrior versions preserved -> SUBMITTED"]
    J --> G
    I -- APPROVED --> K["Status = APPROVED\nImmutable (409 on further edits/versions)"]
```

## Documentation Links
- [API Documentation](./backend/API_DOCS.md)
- [Permission Matrix](./backend/PERMISSIONS.md)
- [Test Evidence & Requirement Mapping](./TEST_EVIDENCE.md)
- [Backend Technical README](./backend/README.md)

## Assumptions & Known Limitations
- **Cross-table email uniqueness:** MySQL cannot enforce a single UNIQUE constraint across `clients` and `reviewers`, so uniqueness is checked in application logic inside a transaction.
- **No rate limiting:** Auth endpoints do not currently include rate limiting (recommended before production deployment).
- **Upload buffering:** Uses `multer.memoryStorage()` for the 5 MB limit; if larger limits are introduced, switch to temp-disk streaming before validation.
- **Multer deprecation notice:** `multer@1.4.5-lts.1` is pinned for stable CommonJS Express 4 compatibility.
- **Out of scope:** Password reset, email verification, and admin dashboards are intentionally omitted per the SE-11 brief.

## AI / Tool Assistance Disclosure
As required by SE-11 Section 12:
- **Antigravity** helped build the backend API, React/CSS frontend, automated tests and documentation.
- **Claude** helped with planning, design guidance and manual test cases.

I ran the application and tests locally against a MySQL 8 database
(`document_review_portal`) and checked the database schema.
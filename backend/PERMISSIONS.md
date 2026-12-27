# Permission Matrix – Document Review and Client Portal (SE-11)

| Endpoint | Method | Unauthenticated | CLIENT (Owner) | CLIENT (Non-Owner) | REVIEWER (Assigned) | REVIEWER (Unassigned) |
| --- | --- | :---: | :---: | :---: | :---: | :---: |
| `/api/health` | `GET` | Allow | Allow | Allow | Allow | Allow |
| `/api/auth/register` | `POST` | Allow (CLIENT only) | Allow (CLIENT only) | Allow (CLIENT only) | Allow (CLIENT only) | Allow (CLIENT only) |
| `/api/auth/login` | `POST` | Allow | Allow | Allow | Allow | Allow |
| `/api/auth/me` | `GET` | 401 | 200 | 200 | 200 | 200 |
| `/api/submissions` | `POST` | 401 | 201 | N/A | 403 | 403 |
| `/api/submissions` | `GET` | 401 | 200 (own only) | 200 (own only) | 403 | 403 |
| `/api/submissions/:id` | `GET` | 401 | 200 | 403 | 200 | 403 |
| `/api/submissions/:id/versions` | `POST` | 401 | 201* | 403 | 403 | 403 |
| `/api/review-queue` | `GET` | 401 | 403 | 403 | 200 (assigned only) | 200 (assigned only) |
| `/api/submissions/:id/review` | `POST` | 401 | 403 | 403 | 200* | 403 |
| `/api/submissions/:id/download` | `GET` | 401 | 200 | 403 | 200 | 403 |
| `/api/submissions/:id/versions/:v/download` | `GET` | 401 | 200 | 403 | 200 | 403 |

\* Business-rule constraints apply:
- `POST /api/submissions/:id/versions` is allowed only when status is `CHANGES_REQUESTED`; returns `409` if `APPROVED` or any other status.
- `POST /api/submissions/:id/review` returns `409` if submission is already `APPROVED` (immutable).
- Requesting a nonexistent UUID on authorized endpoints returns `404`.
- Files are never served via a public static route.

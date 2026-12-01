# BugTracker — Team Issue & Bug Tracking Portal

A collaborative issue tracker for small teams: file tickets, triage them by priority, move them
through **Open → In Review → Resolved**, assign owners, and discuss each ticket in threaded
comments. Managers and developers get different permissions.

- **Live app:** https://bug-tracker-web-omega.vercel.app
- **API health:** https://bug-tracker-api-nine.vercel.app/api/health

## Demo accounts

The database is seeded with sample tickets and two ready-to-use accounts. The login screen also
has one-click buttons for both.

| Role | Email | Password |
| --- | --- | --- |
| Manager | `manager@bugtracker.dev` | `Demo1234!` |
| Developer | `developer@bugtracker.dev` | `Demo1234!` |

A third developer, `aisha@bugtracker.dev`, uses the same password and appears in the assignee list.

## What it does

- **Full ticket CRUD** — create, read, update and delete issues, with a human-readable key
  (`BUG-101`) generated from an atomic counter so keys are never reused.
- **Nested comments (threads)** — reply to any comment; replies nest inside the parent and
  deleting a comment removes its replies too.
- **Server-side list handling** — pagination (`page`, `limit`), free-text search across title,
  description and key, and status/priority/assignee filters all run in MongoDB, not in the browser.
- **Role-aware views** — the UI hides actions a user may not perform, and the API enforces the
  same rules independently.
- **Dashboard UI** — status badges, colour-coded priority dots, assignee avatars, counters per
  status, a responsive layout down to 390 px, and a detail drawer with inline editing.

## Roles

| Action | Developer | Manager |
| --- | --- | --- |
| Create a ticket | yes (may assign to self) | yes (may assign anyone) |
| Edit / move a ticket | if reporter or assignee | any ticket |
| Reassign to someone else | no | yes |
| Delete a ticket | own tickets | any ticket |
| Comment / reply | yes | yes |
| Delete a comment | own comments | any comment |

## Stack

- **Frontend:** React 18 + Vite 5, hand-written CSS (no UI framework, no chart libraries)
- **Backend:** Node + Express 4, Mongoose 8, JWT auth, bcrypt password hashing
- **Database:** MongoDB Atlas
- **Hosting:** Vercel — the API as a single Express function, the SPA as a static build

## Project structure

```
backend/
  server.js            Express app, CORS allow-list, lazy DB connection
  models/              User, Issue, Comment, Counter
  routes/              auth, issues, comments, meta (users + stats)
  middleware/auth.js   JWT middleware + permission helpers
  seed.js              demo accounts, sample tickets and comments
frontend/
  src/api.js           fetch wrapper + token storage
  src/Dashboard.jsx    filters, stats, paginated list, new-ticket modal
  src/IssueDetail.jsx  detail drawer, status/priority/assignee controls, threads
  src/styles.css       all styling
```

## Run locally

```bash
# 1. API
cd backend
cp .env.example .env        # then set MONGO_URI and JWT_SECRET
npm install
npm run seed                # optional: demo accounts + sample tickets
npm run dev                 # http://localhost:5000

# 2. Web
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

`VITE_API_URL` defaults to `http://localhost:5000/api`; copy `frontend/.env.example` to
`frontend/.env` to point it elsewhere.

## API

All routes except `/api/health` need `Authorization: Bearer <token>`.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/api/health` | `{ status, db }` — 503 when the database is unreachable |
| POST | `/api/auth/register` | name, email, password, role (`manager`/`developer`) |
| POST | `/api/auth/login` | returns `{ token, user }` |
| GET | `/api/auth/me` | validates a stored token |
| GET | `/api/issues` | `?q=&status=&priority=&kind=&assignee=&mine=1&page=&limit=&sort=` |
| POST | `/api/issues` | title, description, kind, priority, assignee |
| GET | `/api/issues/:id` | ticket + nested comment tree |
| PUT | `/api/issues/:id` | edit fields; reporter, assignee or manager |
| PATCH | `/api/issues/:id/status` | `{ status }` → open / in_review / resolved |
| DELETE | `/api/issues/:id` | reporter or manager |
| POST | `/api/comments` | `{ issueId, body, parentId? }` |
| DELETE | `/api/comments/:id` | author or manager; removes replies |
| GET | `/api/meta/users` | assignee options |
| GET | `/api/meta/stats` | counts by status and priority |

List responses are `{ items, meta: { page, limit, total, pages, hasNext, hasPrev } }`.

## Deployment

Live on Vercel as two projects from this repo. Both tiers need these settings:

1. **Database** — MongoDB Atlas cluster with network access allowed (`0.0.0.0/0` for cloud hosts).
2. **API (`backend/`)** — Vercel detects the Express app exported by `server.js` and serves it as
   a single function. Environment variables: `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`,
   `CLIENT_URL` (comma-separated allowed origins) and optionally `DNS_SERVERS`.
   When `process.env.VERCEL` is set the server skips `app.listen` and connects per request,
   because a serverless instance is frozen between invocations.
3. **Web (`frontend/`)** — build `npm run build`, output `dist` (`frontend/vercel.json` already
   encodes this), with `VITE_API_URL=https://<api-host>/api` set **at build time** — Vite inlines it.
4. Redeploy the API after the frontend URL is known so CORS allows it.

After deploying, run `npm run seed` once against the deployed database so the demo accounts exist
on the live site.

## Notes and limitations

- No automated test suite is committed; behaviour was verified with an end-to-end API script
  (auth, permissions, pagination, search, filters, threaded comments, CORS) that cleaned up after
  itself, plus a manual pass through the dashboard.
- JWT sessions last 7 days with no refresh token, so an expired token means signing in again.
- Comments are capped at 2,000 characters and ticket descriptions at 4,000.

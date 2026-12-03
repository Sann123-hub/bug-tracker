# BugTracker — Team Issue & Bug Tracking Portal

A collaborative issue tracker for small teams: file tickets, triage them by priority, move them
through **Open → In Review → Resolved**, assign owners, and discuss each ticket in threaded
comments. Managers and developers get separate dashboards and different permissions.

- **Live app:** https://bug-tracker-web-omega.vercel.app
- **API health:** https://bug-tracker-api-nine.vercel.app/api/health

## Demo accounts

The database is seeded with sample tickets and ready-to-use accounts. The login screen also has
one-click buttons for both.

| Role | Email | Password | Lands on |
| --- | --- | --- | --- |
| Manager | `manager@bugtracker.dev` | `Demo1234!` | Triage queue, team workload, all tickets |
| Developer | `developer@bugtracker.dev` | `Demo1234!` | Own queue, reported tickets, full board |

A third developer, `aisha@bugtracker.dev`, uses the same password and appears in the assignee list.

## What it does

- **Separate dashboards per role.** Managers land on a triage desk: four counters, the unassigned
  queue with inline assignment, per-person workload, and the full ticket list. Developers land on a
  personal queue with one-control status moves, the tickets they reported, and the shared board.
- **Full ticket CRUD** — human-readable keys (`BUG-101`) from an atomic counter, so keys are never
  reused.
- **Nested comments (threads)** — reply to any comment; deleting a comment removes its whole reply
  subtree in one aggregation and recounts the ticket, so the stored counter cannot drift.
- **Server-side list handling** — pagination (`page`, `limit`), search across title/description/key,
  and status/priority/kind/assignee filters all run in MongoDB.
- **Role-aware views** — the UI hides actions a user may not perform; the API enforces the same
  rules independently.

## Roles

| Action | Developer | Manager |
| --- | --- | --- |
| Create a ticket | yes (may assign to self) | yes (may assign anyone) |
| Edit / move a ticket | if reporter or assignee | any ticket |
| Reassign to someone else | no | yes |
| Delete a ticket | own tickets | any ticket |
| Comment / reply | yes | yes |
| Delete a comment | own comments | any comment |

## Security

- **Registration creates developers only.** The role is assigned server-side and is never read from
  the request body, so nobody can sign themselves up as a manager. Manager accounts come from the
  seed (or an existing manager), and the API returns `403` on manager-only routes for developers.
- **Password policy** — 8–72 characters, at least one letter and one digit, common passwords
  rejected. Applying the same rule to registration and password changes keeps the two in sync.
- **Login throttling** — a fixed-window limiter caps attempts per IP and per IP+email, and the
  account itself locks for 15 minutes after 6 consecutive failures. Lockout state lives in the
  `User` document, so it survives a restart; the limiter handles the fast bursts.
- **Revocable sessions** — tokens carry a `sessionVersion` that is compared with the database on
  every request. Signing out or changing the password increments it, which invalidates every token
  issued before that moment. Sessions last 12 hours, and the UI signs out exactly when the token
  expires instead of failing on the next click.
- **Input handling** — one validation module for every field (type, length, format), Mongo operator
  keys (`$ne`, dotted paths) stripped from bodies and query strings, escaped regex search, and a
  100 kB JSON body limit.
- **Responses** — `no-store` on auth and list endpoints, `X-Content-Type-Options`, `X-Frame-Options`,
  `Referrer-Policy`, a CORS allow-list from `CLIENT_URL`, and private (non-secret) fields excluded
  from user documents with `select: false`.

## Indexes

List and detail queries are backed by compound indexes rather than collection scans:

| Collection | Index | Serves |
| --- | --- | --- |
| Issue | `{ createdAt: -1 }` | default list |
| Issue | `{ status, createdAt: -1 }` | status filter + paging |
| Issue | `{ status, priorityRank, createdAt: -1 }` | priority sort |
| Issue | `{ assignee, status, updatedAt: -1 }` | developer queue |
| Issue | `{ reporter, status }` | reported-by-me |
| Issue | `{ assignee, priorityRank }` | workload aggregation |
| Issue | text on title/description | search |
| Comment | `{ issue, createdAt: 1 }` | thread load |
| Comment | `{ parent }` | reply lookups |

Dashboard counters are computed in a single `$facet` aggregation instead of five round trips.

## Stack

- **Frontend:** React 18 + Vite 5, hand-written CSS (no UI framework, no chart libraries)
- **Backend:** Node + Express 4, Mongoose 8, JWT auth, bcrypt password hashing
- **Database:** MongoDB Atlas
- **Hosting:** Vercel — the API as a single Express function, the SPA as a static build

## Project structure

```
backend/
  server.js              Express app, security headers, CORS, lazy DB connection
  models/                User, Issue, Comment, Counter
  routes/                auth, issues, comments, meta (users, stats, workload)
  middleware/            auth, rateLimit, sanitize
  utils/validate.js      shared field validation + password policy
  seed.js                demo accounts, sample tickets and comments
frontend/
  src/App.jsx            session bootstrap, expiry timer, sign-out
  src/Auth.jsx           sign-in / register, demo accounts, password rules
  src/Dashboard.jsx      role router → ManagerDashboard | DeveloperDashboard
  src/Shell.jsx          frame, section nav, user menu, change password
  src/TicketTable.jsx    shared table, filter bar, empty states
  src/useTickets.js      pagination / filter / debounced search hook
  src/IssueDetail.jsx    ticket drawer, properties, threads
  src/styles.css         all styling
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
| POST | `/api/auth/register` | name, email, password — always creates a developer |
| POST | `/api/auth/login` | returns `{ token, user }`; throttled and locked after repeated failures |
| GET | `/api/auth/me` | validates a stored token |
| POST | `/api/auth/logout` | revokes every token for the account |
| POST | `/api/auth/password` | current + new password; returns a fresh token |
| GET | `/api/issues` | `?q=&status=&priority=&kind=&assignee=&reportedBy=me&page=&limit=&sort=` |
| POST | `/api/issues` | title, description, kind, priority, assignee, labels |
| GET | `/api/issues/:id` | ticket + nested comment tree |
| PUT | `/api/issues/:id` | edit fields; reporter, assignee or manager |
| PATCH | `/api/issues/:id/status` | `{ status }` → open / in_review / resolved |
| DELETE | `/api/issues/:id` | reporter or manager |
| POST | `/api/comments` | `{ issueId, body, parentId? }` |
| DELETE | `/api/comments/:id` | author or manager; removes the reply subtree |
| GET | `/api/meta/users` | assignee options |
| GET | `/api/meta/stats` | all dashboard counters in one aggregation |
| GET | `/api/meta/workload` | open tickets per person — managers only |

List responses are `{ items, meta: { page, limit, total, pages, hasNext, hasPrev } }`.

## Deployment

Live on Vercel as two projects from this repo.

1. **Database** — MongoDB Atlas cluster with network access allowed (`0.0.0.0/0` for cloud hosts).
2. **API (`backend/`)** — Vercel detects the Express app exported by `server.js`. Environment
   variables: `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN` (`12h`), `CLIENT_URL` (comma-separated
   allowed origins) and optionally `DNS_SERVERS`. When `process.env.VERCEL` is set the server skips
   `app.listen` and connects per request.
3. **Web (`frontend/`)** — build `npm run build`, output `dist`, with `VITE_API_URL=https://<api-host>/api`
   set **at build time** — Vite inlines it.
4. Redeploy the API after the frontend URL is known so CORS allows it, then run `npm run seed` once
   against the deployed database so the demo accounts exist on the live site.

## Notes and limitations

- No automated test suite is committed; behaviour was verified with an end-to-end API script
  (registration role, password policy, lockout, logout/rotation, permissions, pagination, filters,
  comment subtree deletion, workload access, CORS) plus a dashboard pass.
- Sessions are 12-hour JWTs with no refresh token; the UI signs out when the token expires.
- The rate limiter keeps state in memory per serverless instance; the durable protection is the
  account lockout stored in MongoDB.
- Comments are capped at 2,000 characters and ticket descriptions at 4,000.

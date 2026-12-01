# Task Submission — Team Issue & Bug Tracking Portal

- **Live project / deployment URL:** https://bug-tracker-web-omega.vercel.app
- **API (health check):** https://bug-tracker-api-nine.vercel.app/api/health
- **GitHub repo or PR link:** https://github.com/Sann123-hub/bug-tracker
- **Demo accounts (also in the README):**
  - Manager — `manager@bugtracker.dev` / `Demo1234!`
  - Developer — `developer@bugtracker.dev` / `Demo1234!`

---

## Written response & implementation summary

I built a collaborative bug-tracking portal on the MERN stack: an Express 4 + Mongoose 8 REST API
with JWT authentication, and a React 18 + Vite dashboard. Data lives in MongoDB Atlas.

**Approach.** The brief is about collaboration, so I modelled the team itself: users have a role
(`manager` or `developer`), and each ticket records both a **reporter** and an **assignee**.
Permissions follow from that model rather than from which screen you happen to be on — developers
file tickets, move the ones they reported or own, and comment; managers can assign anyone, move any
ticket, and delete anything. The API enforces all of it; the UI simply hides what would fail.

**Deliverables.**
- *Full CRUD plus nested comments.* Tickets have a human key (`BUG-101`) generated from an atomic
  MongoDB counter so deleting the newest ticket can never make the next one reuse its key. Comments
  support replies to replies, returned as a tree for the detail view; deleting a comment deletes its
  replies in one query and decrements the ticket's comment count.
- *Server-side pagination, search and filtering.* `page`/`limit` (capped at 50), `q` across title,
  description and key, and status/priority/assignee filters all execute in MongoDB, with the total
  count returned alongside the page so the UI can page through thousands of rows without loading them.
- *Responsive dashboard.* Status badges, colour-coded priority dots, assignee avatars, per-status
  counters, a debounced search box, and a detail drawer with inline editing and the comment thread.
  The layout collapses to a two-column list on tablets and a single column under 620 px.
- *Demo credentials.* `seed.js` creates two demo accounts and 16 realistic sample tickets with
  threaded comments; the credentials are in the README and the login screen has one-click buttons.

**Challenges resolved.**
- *Search crashing on punctuation.* The search term was passed straight into a regular expression, so
  a query like `login (` produced a 500. Metacharacters are escaped before the pattern is built and
  the term is length-capped.
- *Role checks that trusted the token.* The JWT only carries a user id; roles are loaded from the
  database on every request, so a demoted or deleted account cannot keep old privileges for a week.
- *Permission bugs hiding in the UI only.* When I wrote the end-to-end checks I found populated user
  references serialised with `_id` while the client compared against `id`, which silently disabled the
  reporter/assignee checks in the browser. Fixed at the model with a JSON transform, and re-tested.
- *Deployment and the database.* The API originally connected at boot and exited on failure, which
  kills a serverless function and made `/api/health` answer 503 on Vercel. It now connects per
  request with a cached promise, retrying instead of exiting, and skips `app.listen` on Vercel.

**How to test.** Open the live URL, sign in with either demo account, filter by status or priority,
search for a word such as "sidebar", open a ticket, move its status, and post a reply inside an
existing comment thread. Sign in as the developer and confirm the assignee dropdown is locked, then
as the manager and confirm it is not.

**Known limitations.** No automated test suite is committed; verification was an end-to-end API
script plus a manual dashboard pass. Sessions are 7-day JWTs with no refresh token, and the seeded
sample tickets are marked `demo: true` so reseeding never touches tickets created by real users.

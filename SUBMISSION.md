# Task Submission — Team Issue & Bug Tracking Portal (revised)

- **Live project / deployment URL:** https://bug-tracker-web-omega.vercel.app
- **API (health check):** https://bug-tracker-api-nine.vercel.app/api/health
- **GitHub repo or PR link:** https://github.com/Sann123-hub/bug-tracker
- **Demo accounts (also in the README):**
  - Manager — `manager@bugtracker.dev` / `Demo1234!`
  - Developer — `developer@bugtracker.dev` / `Demo1234!`

---

## What changed after the review

**1. Registration can no longer create managers.** The role is set on the server and the request
body is ignored, so a public sign-up always creates a developer. Manager accounts are provisioned by
the seed or by an existing manager, and manager-only API routes return `403` for developers.

**2. Separate dashboards by role.** Managers get a triage desk: four counters (open, in review,
resolved, unassigned), the unassigned queue with inline assignment, per-person workload, and the
full ticket list. Developers get a personal workspace: their own queue with one-control status moves,
the tickets they reported, and the shared board for searching before filing a duplicate.

**3. Mobile responsiveness.** The sidebar becomes an off-canvas drawer below 980 px, ticket rows drop
the columns that do not fit instead of scrolling sideways, the metric strip and filter bar reflow to
two columns, forms stack to one column, and the detail drawer becomes a full-width sheet. Every
control stays at least 32 px tall on touch screens.

**4. Design and UX.** The generic indigo dashboard was replaced by an editorial issue-desk look:
warm paper background, rust accent, serif headings and ticket counters, hairline rules in place of
card shadows, monospace ticket references, and a split-panel sign-in screen with the demo accounts
built in. Spacing follows one rhythm, focus states and labels are consistent, empty states explain
what to do next, and destructive actions confirm first.

**5. Authentication.** Password policy is 8–72 characters with a letter and a digit, common passwords
are rejected, and the same rules apply to registration and password changes. Login is throttled per
IP and per IP+email, and an account locks for 15 minutes after six consecutive failures. Sessions are
12-hour JWTs carrying a session version that is checked against the database on every request, so
signing out or changing the password revokes every older token; the change-password form returns a
fresh token so the current tab stays signed in. The UI also signs out exactly when the token expires.

**6. Database.** Added compound indexes for the list, status filter, priority sort, developer queue,
reported-by-me, workload aggregation and comment threads. Dashboard counters now come from one
`$facet` aggregation instead of five queries, list responses omit descriptions, and comment deletion
walks the reply subtree with `$graphLookup` in a single round trip and then recounts the comment
count, so the stored counter cannot drift.

**Also:** centralized validation for every field, Mongo operator keys stripped from bodies and query
strings, escaped regex search, a 100 kB body limit, security headers, `no-store` on auth responses,
and a CORS allow-list.

## How to test

Open the live URL and sign in as the manager: the triage queue lets you assign an unassigned ticket
and the team-load panel updates. Sign out, sign in as the developer: the queue shows only their
tickets with a status control, and the owner dropdown in a ticket is locked. Try the register tab —
there is no role choice, and a weak password is rejected with the rule that failed. Narrow the window
below 400 px to see the mobile layout and the navigation drawer.

**Known limitations.** No automated test suite is committed; verification was an end-to-end API
script (47 checks covering role enforcement, password policy, lockout, token revocation, permissions,
pagination, filters, comment subtree deletion, workload access and CORS) plus a dashboard pass. The
rate limiter keeps per-instance memory state; the durable protection is the account lockout in
MongoDB. Seeded sample tickets are marked `demo: true`, so reseeding never touches real tickets.

require('dotenv').config();
const dns = require('dns');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const User = require('./models/User');
const Issue = require('./models/Issue');
const Comment = require('./models/Comment');

// Printed by this script and documented in the README: reviewers must be able to
// log in without creating an account.
const DEMO_PASSWORD = 'Demo1234!';
const PEOPLE = [
  { name: 'Maya Raman', email: 'manager@bugtracker.dev', role: 'manager' },
  { name: 'Dev Patel', email: 'developer@bugtracker.dev', role: 'developer' },
  { name: 'Aisha Khan', email: 'aisha@bugtracker.dev', role: 'developer' },
];
// Index into PEOPLE
const MANAGER = 0;
const DEV = 1;
const DEV2 = 2;

const TICKETS = [
  {
    title: 'Login form clears the email after a failed attempt',
    description:
      'Enter a valid email and a wrong password: the error appears, but the email field is wiped, so the user has to retype everything. It should keep the email and only clear the password.',
    status: 'open',
    priority: 'high',
    kind: 'bug',
    reporter: DEV,
    assignee: DEV,
    labels: ['auth', 'forms'],
    comments: [
      {
        by: MANAGER,
        body: 'Confirmed on Chrome and Firefox. Please also keep focus in the password field.',
        replies: [{ by: DEV, body: 'Will fix in the auth form rewrite, taking this one.' }],
      },
    ],
  },
  {
    title: 'Dashboard crashes when the ticket list is empty',
    description:
      'With a fresh database the list renders fine, but clicking "Resolved" when nothing is resolved throws "Cannot read properties of undefined". Looks like the empty response is being treated as an error.',
    status: 'open',
    priority: 'urgent',
    kind: 'bug',
    reporter: DEV2,
    assignee: DEV2,
    labels: ['frontend', 'crash'],
    comments: [
      {
        by: DEV,
        body: 'Reproduced locally. The response shape check runs before the empty-array guard.',
        replies: [{ by: DEV2, body: 'Same root cause as the pagination reset bug I think.' }],
      },
    ],
  },
  {
    title: 'Pagination jumps back to page 1 when a filter changes',
    description:
      'Open page 3, then change the priority filter: the list returns page 3 of the new filter, which is often empty. Changing any filter should reset to page 1.',
    status: 'in_review',
    priority: 'medium',
    kind: 'bug',
    reporter: DEV,
    assignee: DEV2,
    labels: ['frontend', 'filters'],
    comments: [{ by: DEV2, body: 'PR is up, waiting on a second review.' }],
  },
  {
    title: 'Comment timestamps show UTC instead of local time',
    description:
      'A comment posted at 21:10 IST displays as 15:40. The UI formats the raw ISO string without converting it to the viewer timezone.',
    status: 'open',
    priority: 'low',
    kind: 'bug',
    reporter: DEV2,
    assignee: null,
    labels: ['frontend', 'comments'],
    comments: [],
  },
  {
    title: 'Search returns a 500 for brackets and parentheses',
    description:
      'Typing "login (" into the search box returns a server error. The term is passed straight into a regular expression, so an unbalanced parenthesis breaks the query.',
    status: 'resolved',
    priority: 'urgent',
    kind: 'bug',
    reporter: MANAGER,
    assignee: DEV,
    labels: ['backend', 'search', 'security'],
    comments: [
      {
        by: DEV,
        body: 'Escaped every regex metacharacter before building the pattern, and capped the term at 100 characters.',
        replies: [{ by: MANAGER, body: 'Verified on staging, resolving.' }],
      },
    ],
  },
  {
    title: 'Mobile sidebar covers the ticket list under 720px',
    description:
      'On a 390px viewport the sidebar stays open by default and overlaps the table. It should collapse behind a menu button and close after a filter is picked.',
    status: 'in_review',
    priority: 'high',
    kind: 'bug',
    reporter: DEV2,
    assignee: DEV2,
    labels: ['frontend', 'responsive'],
    comments: [],
  },
  {
    title: 'Reopening a resolved ticket keeps the old resolved date',
    description:
      'Move a ticket from Resolved back to Open: resolvedAt still holds the previous timestamp, so the "resolved in" statistic counts it as closed.',
    status: 'open',
    priority: 'medium',
    kind: 'bug',
    reporter: DEV,
    assignee: null,
    labels: ['backend', 'stats'],
    comments: [],
  },
  {
    title: 'Duplicate ticket key after deleting the newest ticket',
    description:
      'Deleting BUG-104 and creating a new ticket produced BUG-104 again because the sequence was derived from the document count instead of a counter.',
    status: 'resolved',
    priority: 'high',
    kind: 'bug',
    reporter: MANAGER,
    assignee: DEV,
    labels: ['backend'],
    comments: [{ by: DEV, body: 'Switched to an atomic $inc counter, so keys are never reused.' }],
  },
  {
    title: 'Assign a ticket to yourself in one click',
    description:
      'Claiming work currently means opening the assignee dropdown. Add a "Assign to me" action for developers.',
    status: 'open',
    priority: 'low',
    kind: 'feature',
    reporter: DEV,
    assignee: DEV,
    labels: ['frontend'],
    comments: [],
  },
  {
    title: 'Export the filtered ticket list to CSV',
    description:
      'Managers need the current filter (status, priority, search) exported as CSV for sprint reviews.',
    status: 'open',
    priority: 'medium',
    kind: 'feature',
    reporter: MANAGER,
    assignee: null,
    labels: ['frontend', 'reporting'],
    comments: [],
  },
  {
    title: 'Status badge colours fail contrast on the amber state',
    description:
      'The "In Review" badge uses amber text on amber-tinted background; the contrast ratio is about 2.6:1, below WCAG AA for small text.',
    status: 'in_review',
    priority: 'medium',
    kind: 'task',
    reporter: DEV2,
    assignee: DEV,
    labels: ['design', 'a11y'],
    comments: [],
  },
  {
    title: 'Long descriptions overflow the detail panel',
    description:
      'A 3000-character description with a single long unbroken token stretches the panel and creates a horizontal scrollbar. Needs word-break and a max height.',
    status: 'open',
    priority: 'low',
    kind: 'bug',
    reporter: DEV,
    assignee: null,
    labels: ['frontend', 'layout'],
    comments: [],
  },
  {
    title: '500 error when the assigned user has been deleted',
    description:
      'If an assignee account is removed, populating the ticket throws and the whole list fails instead of showing "unassigned".',
    status: 'resolved',
    priority: 'high',
    kind: 'bug',
    reporter: DEV2,
    assignee: DEV2,
    labels: ['backend', 'robustness'],
    comments: [{ by: DEV2, body: 'Populate now tolerates a missing reference and the UI falls back to Unassigned.' }],
  },
  {
    title: 'Add a priority filter alongside the status tabs',
    description:
      'Reviewers only filter by status today. A priority dropdown would let managers pull the urgent queue quickly.',
    status: 'resolved',
    priority: 'low',
    kind: 'feature',
    reporter: MANAGER,
    assignee: DEV,
    labels: ['frontend'],
    comments: [],
  },
  {
    title: 'Session expires after seven days with no warning',
    description:
      'When the JWT expires the app silently starts returning 401s. It should detect the 401, clear the stored session and show the login screen with a short message.',
    status: 'open',
    priority: 'medium',
    kind: 'task',
    reporter: DEV,
    assignee: DEV,
    labels: ['auth', 'frontend'],
    comments: [],
  },
  {
    title: 'Add an activity trail to each ticket',
    description:
      'Status and priority changes are invisible today. Append an entry to the comment thread whenever the status changes so the history is readable.',
    status: 'open',
    priority: 'low',
    kind: 'feature',
    reporter: DEV2,
    assignee: null,
    labels: ['backend', 'product'],
    comments: [],
  },
];

async function connect() {
  const uri = process.env.MONGO_URI;
  if (!uri) throw new Error('MONGO_URI is not set — copy .env.example to .env first.');
  try {
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  } catch (e) {
    const configured = process.env.DNS_SERVERS ?? '8.8.8.8,1.1.1.1';
    const servers = configured.split(',').map((s) => s.trim()).filter(Boolean);
    if (e.code !== 'ECONNREFUSED' && !/querySrv|ENOTFOUND|ETIMEOUT/.test(e.message)) throw e;
    console.warn(`SRV lookup failed (${e.code || e.message}); retrying via ${servers.join(', ')}`);
    dns.setServers(servers);
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 });
  }
  console.log('MongoDB connected');
}

(async () => {
  await connect();

  const users = [];
  for (const person of PEOPLE) {
    const password = await bcrypt.hash(DEMO_PASSWORD, 10);
    users.push(
      await User.findOneAndUpdate(
        { email: person.email },
        {
          name: person.name,
          email: person.email,
          role: person.role,
          password,
          // Reset session and lockout state so a reseed also restarts sessions.
          sessionVersion: 0,
          failedLogins: 0,
          lockedUntil: null,
        },
        { new: true, upsert: true, setDefaultsOnInsert: true }
      )
    );
  }
  console.log(`users ready: ${users.map((u) => u.email).join(', ')}`);

  // Only sample rows are replaced; tickets created by real users are untouched.
  const old = await Issue.find({ demo: true }).select('_id');
  if (old.length) await Comment.deleteMany({ issue: { $in: old.map((i) => i._id) } });
  await Issue.deleteMany({ demo: true });
  const counters = await mongoose.connection.db.collection('counters');
  await counters.updateOne({ _id: 'issue' }, { $set: { seq: 0 } }, { upsert: true });

  let comments = 0;
  for (const t of TICKETS) {
    const issue = await Issue.create({
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      kind: t.kind,
      reporter: users[t.reporter]._id,
      assignee: t.assignee === null ? null : users[t.assignee]._id,
      labels: t.labels || [],
      resolvedAt: t.status === 'resolved' ? new Date() : null,
      demo: true,
    });

    for (const c of t.comments || []) {
      const parent = await Comment.create({ issue: issue._id, author: users[c.by]._id, body: c.body });
      comments += 1;
      for (const r of c.replies || []) {
        await Comment.create({ issue: issue._id, author: users[r.by]._id, body: r.body, parent: parent._id });
        comments += 1;
      }
    }
    issue.commentCount = await Comment.countDocuments({ issue: issue._id });
    await issue.save();
  }

  console.log(`seeded ${TICKETS.length} tickets and ${comments} comments`);
  console.log('\nDemo accounts (password for both: ' + DEMO_PASSWORD + ')');
  console.log('  manager   : manager@bugtracker.dev');
  console.log('  developer : developer@bugtracker.dev');

  await mongoose.disconnect();
})().catch(async (e) => {
  console.error('Seed failed:', e.message);
  try {
    await mongoose.disconnect();
  } catch {}
  process.exit(1);
});

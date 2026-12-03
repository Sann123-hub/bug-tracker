const router = require('express').Router();
const mongoose = require('mongoose');
const Issue = require('../models/Issue');
const Comment = require('../models/Comment');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { canTouch, canDelete } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../utils/asyncHandler');
const { text, optionalId, requiredId } = require('../utils/validate');

const { STATUSES, PRIORITIES, KINDS } = Issue;

router.use(auth);

// User input goes into a RegExp, so every metacharacter must be escaped or a
// search for "(" would throw and a crafted pattern could stall the query.
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const SORTS = {
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  updated: { updatedAt: -1 },
  priority: { priorityRank: 1, createdAt: -1 },
};

// The list view never renders a description, so it is not shipped over the wire.
const LIST_FIELDS = 'key title kind status priority priorityRank labels reporter assignee commentCount createdAt updatedAt';

const populate = (query) =>
  query
    .populate('reporter', 'name email role')
    .populate('assignee', 'name email role');

function readMeta(query) {
  const page = Math.max(Number(query.page) || 1, 1);
  const limit = Math.min(Math.max(Number(query.limit) || 8, 1), 50);
  return { page, limit };
}

// Builds the Mongo filter from the query string. Everything the list needs to do
// — status, priority, assignee, free-text search — happens in the database.
function buildFilter(req) {
  const filter = {};
  const { status, priority, kind, assignee, q } = req.query;

  if (STATUSES.includes(status)) filter.status = status;
  if (PRIORITIES.includes(priority)) filter.priority = priority;
  if (KINDS.includes(kind)) filter.kind = kind;

  if (assignee === 'me') filter.assignee = req.user._id;
  else if (assignee === 'none') filter.assignee = null;
  else if (mongoose.isValidObjectId(assignee)) filter.assignee = assignee;

  if (req.query.mine === '1') {
    filter.$or = [{ reporter: req.user._id }, { assignee: req.user._id }];
  }
  // "Reported by me" is a narrower filter than "assigned to me".
  if (req.query.reportedBy === 'me') filter.reporter = req.user._id;

  const term = String(q || '').trim();
  if (term) {
    if (term.length > 100) throw new HttpError(400, 'Search term is too long');
    const rx = new RegExp(escapeRegex(term), 'i');
    // $and keeps the search clause from overwriting the "mine" $or above.
    filter.$and = [{ $or: [{ title: rx }, { description: rx }, { key: rx }] }];
  }

  return filter;
}

async function loadIssue(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(400, 'Invalid ticket id');
  const issue = await populate(Issue.findById(id));
  if (!issue) throw new HttpError(404, 'Ticket not found');
  return issue;
}

async function resolveAssignee(value) {
  const id = optionalId(value, 'Assignee');
  if (!id) return null;
  const exists = await User.exists({ _id: id });
  if (!exists) throw new HttpError(400, 'That person is not on the team');
  return id;
}

function readLabels(value) {
  if (!Array.isArray(value)) throw new HttpError(400, 'Labels must be a list');
  const seen = new Set();
  const labels = [];
  for (const raw of value) {
    const label = text(raw, { field: 'Label', max: 24 });
    if (!label) continue;
    const key = label.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    labels.push(label);
  }
  if (labels.length > 6) throw new HttpError(400, 'A ticket can have up to 6 labels');
  return labels;
}

// GET /api/issues?status=&priority=&kind=&assignee=&q=&page=&limit=&sort=&mine=1
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { page, limit } = readMeta(req.query);
    const filter = buildFilter(req);
    const sort = SORTS[req.query.sort] || SORTS.newest;

    const [items, total] = await Promise.all([
      populate(Issue.find(filter).select(LIST_FIELDS).sort(sort).skip((page - 1) * limit).limit(limit)).lean(),
      Issue.countDocuments(filter),
    ]);

    const pages = Math.max(Math.ceil(total / limit), 1);
    res.set('Cache-Control', 'private, no-store');
    res.json({
      items: items.map((t) => ({ ...t, id: String(t._id) })),
      meta: { page, limit, total, pages, hasNext: page < pages, hasPrev: page > 1 },
    });
  })
);

// GET /api/issues/:id -> the ticket plus its comment tree
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const issue = await loadIssue(req.params.id);
    // One indexed read for the whole thread: { issue, createdAt }.
    const comments = await Comment.find({ issue: issue._id })
      .sort({ createdAt: 1 })
      .populate('author', 'name role');

    const byId = new Map(comments.map((c) => [String(c._id), { ...c.toObject(), replies: [] }]));
    const threads = [];
    byId.forEach((c) => {
      const parent = c.parent && byId.get(String(c.parent));
      if (parent) parent.replies.push(c);
      else threads.push(c);
    });

    res.set('Cache-Control', 'private, no-store');
    res.json({ issue, comments: threads });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const title = text(req.body.title, { field: 'Title', max: 140, required: true });
    const description = text(req.body.description, { field: 'Description', max: 4000 });
    const priority = PRIORITIES.includes(req.body.priority) ? req.body.priority : 'medium';
    const kind = KINDS.includes(req.body.kind) ? req.body.kind : 'bug';
    const labels = req.body.labels === undefined ? [] : readLabels(req.body.labels);

    const assignee = await resolveAssignee(req.body.assignee);
    // Only managers may hand a new ticket to someone else; a developer filing a
    // ticket may assign it to themselves.
    if (assignee && req.user.role !== 'manager' && String(assignee) !== req.userId) {
      throw new HttpError(403, 'Only a manager can assign a ticket to another person');
    }

    const issue = await Issue.create({
      title,
      description,
      priority,
      kind,
      labels,
      assignee,
      reporter: req.user._id,
    });

    res.status(201).json(await populate(Issue.findById(issue._id)));
  })
);

// PUT /api/issues/:id — edit details (title, description, priority, kind, assignee, status)
router.put(
  '/:id',
  asyncHandler(async (req, res) => {
    const issue = await loadIssue(req.params.id);
    if (!canTouch(req.user, issue)) throw new HttpError(403, 'You cannot edit this ticket');

    const set = {};
    if (req.body.title !== undefined) {
      set.title = text(req.body.title, { field: 'Title', max: 140, required: true });
    }
    if (req.body.description !== undefined) {
      set.description = text(req.body.description, { field: 'Description', max: 4000 });
    }
    if (req.body.priority !== undefined) {
      if (!PRIORITIES.includes(req.body.priority)) throw new HttpError(400, 'Invalid priority');
      set.priority = req.body.priority;
    }
    if (req.body.kind !== undefined) {
      if (!KINDS.includes(req.body.kind)) throw new HttpError(400, 'Invalid ticket type');
      set.kind = req.body.kind;
    }
    if (req.body.status !== undefined) {
      if (!STATUSES.includes(req.body.status)) throw new HttpError(400, 'Invalid status');
      set.status = req.body.status;
      set.resolvedAt = req.body.status === 'resolved' ? new Date() : null;
    }
    if (req.body.assignee !== undefined) {
      // Reassignment is a manager action.
      if (req.user.role !== 'manager') throw new HttpError(403, 'Only a manager can reassign tickets');
      set.assignee = await resolveAssignee(req.body.assignee);
    }
    if (req.body.labels !== undefined) set.labels = readLabels(req.body.labels);

    if (!Object.keys(set).length) throw new HttpError(400, 'Nothing to update');

    const updated = await populate(Issue.findByIdAndUpdate(issue._id, set, { new: true, runValidators: true }));
    res.json(updated);
  })
);

// PATCH /api/issues/:id/status — the quick status move used by the dashboards
router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const { status } = req.body;
    if (!STATUSES.includes(status)) throw new HttpError(400, 'Status must be open, in_review or resolved');

    const issue = await loadIssue(req.params.id);
    if (!canTouch(req.user, issue)) throw new HttpError(403, 'You cannot move this ticket');

    issue.status = status;
    issue.resolvedAt = status === 'resolved' ? new Date() : null;
    await issue.save();
    res.json(await populate(Issue.findById(issue._id)));
  })
);

// DELETE /api/issues/:id — removes the ticket and its comments
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const issue = await loadIssue(req.params.id);
    if (!canDelete(req.user, issue)) throw new HttpError(403, 'Only a manager or the reporter can delete this ticket');

    await Comment.deleteMany({ issue: issue._id });
    await Issue.deleteOne({ _id: issue._id });
    res.json({ message: 'Ticket deleted', id: String(issue._id) });
  })
);

module.exports = router;

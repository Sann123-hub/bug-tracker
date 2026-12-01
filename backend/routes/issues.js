const router = require('express').Router();
const mongoose = require('mongoose');
const Issue = require('../models/Issue');
const Comment = require('../models/Comment');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { canTouch, canDelete } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../utils/asyncHandler');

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

// GET /api/issues?status=&priority=&kind=&assignee=&q=&page=&limit=&sort=&mine=1
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { page, limit } = readMeta(req.query);
    const filter = buildFilter(req);
    const sort = SORTS[req.query.sort] || SORTS.newest;

    const [items, total] = await Promise.all([
      populate(Issue.find(filter).sort(sort).skip((page - 1) * limit).limit(limit)),
      Issue.countDocuments(filter),
    ]);

    const pages = Math.max(Math.ceil(total / limit), 1);
    res.json({
      items,
      meta: { page, limit, total, pages, hasNext: page < pages, hasPrev: page > 1 },
    });
  })
);

// GET /api/issues/:id -> the ticket plus its comment tree
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const issue = await loadIssue(req.params.id);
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

    res.json({ issue, comments: threads });
  })
);

router.post(
  '/',
  asyncHandler(async (req, res) => {
    const title = String(req.body.title || '').trim();
    if (!title) throw new HttpError(400, 'Title is required');
    if (title.length > 140) throw new HttpError(400, 'Title must be 140 characters or fewer');

    const priority = PRIORITIES.includes(req.body.priority) ? req.body.priority : 'medium';
    const kind = KINDS.includes(req.body.kind) ? req.body.kind : 'bug';
    const description = String(req.body.description || '').trim();

    let assignee = null;
    if (req.body.assignee) {
      if (!mongoose.isValidObjectId(req.body.assignee)) throw new HttpError(400, 'Invalid assignee');
      const exists = await User.exists({ _id: req.body.assignee });
      if (!exists) throw new HttpError(400, 'Assignee not found');
      assignee = req.body.assignee;
    }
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
      const title = String(req.body.title).trim();
      if (!title) throw new HttpError(400, 'Title is required');
      if (title.length > 140) throw new HttpError(400, 'Title must be 140 characters or fewer');
      set.title = title;
    }
    if (req.body.description !== undefined) set.description = String(req.body.description).trim();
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
      if (req.body.assignee === null || req.body.assignee === '') {
        set.assignee = null;
      } else {
        if (!mongoose.isValidObjectId(req.body.assignee)) throw new HttpError(400, 'Invalid assignee');
        if (!(await User.exists({ _id: req.body.assignee }))) throw new HttpError(400, 'Assignee not found');
        set.assignee = req.body.assignee;
      }
    }
    if (Array.isArray(req.body.labels)) {
      set.labels = req.body.labels.map((l) => String(l).trim().slice(0, 24)).filter(Boolean).slice(0, 6);
    }

    if (!Object.keys(set).length) throw new HttpError(400, 'Nothing to update');

    const updated = await populate(Issue.findByIdAndUpdate(issue._id, set, { new: true, runValidators: true }));
    res.json(updated);
  })
);

// PATCH /api/issues/:id/status — the quick status move used by the dashboard
router.patch(
  '/:id/status',
  asyncHandler(async (req, res) => {
    const status = req.body.status;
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

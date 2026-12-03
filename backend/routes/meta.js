const router = require('express').Router();
const Issue = require('../models/Issue');
const User = require('../models/User');
const auth = require('../middleware/auth');
const { requireManager } = require('../middleware/auth');
const { asyncHandler } = require('../utils/asyncHandler');

router.use(auth);

// GET /api/meta/users — people who can be assigned a ticket
router.get(
  '/users',
  asyncHandler(async (_req, res) => {
    const users = await User.find({}).select('name email role').sort({ role: 1, name: 1 });
    res.json(users.map((u) => u.toPublic()));
  })
);

// GET /api/meta/stats — every dashboard counter in one round trip.
// $facet runs the independent counts over the same scan instead of five queries.
router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const me = req.user._id;
    const openOnly = { status: { $ne: 'resolved' } };

    const [facet] = await Issue.aggregate([
      {
        $facet: {
          byStatus: [{ $group: { _id: '$status', n: { $sum: 1 } } }],
          byPriority: [{ $group: { _id: '$priority', n: { $sum: 1 } } }],
          total: [{ $count: 'n' }],
          mineOpen: [{ $match: { ...openOnly, $or: [{ reporter: me }, { assignee: me }] } }, { $count: 'n' }],
          assignedToMe: [{ $match: { ...openOnly, assignee: me } }, { $count: 'n' }],
          reportedByMe: [{ $match: { ...openOnly, reporter: me } }, { $count: 'n' }],
          unassigned: [{ $match: { ...openOnly, assignee: null } }, { $count: 'n' }],
        },
      },
    ]);

    const byStatus = { open: 0, in_review: 0, resolved: 0 };
    (facet.byStatus || []).forEach((r) => {
      if (r._id in byStatus) byStatus[r._id] = r.n;
    });
    const byPriority = { low: 0, medium: 0, high: 0, urgent: 0 };
    (facet.byPriority || []).forEach((r) => {
      if (r._id in byPriority) byPriority[r._id] = r.n;
    });

    res.json({
      total: facet.total[0]?.n || 0,
      byStatus,
      byPriority,
      mineOpen: facet.mineOpen[0]?.n || 0,
      assignedToMe: facet.assignedToMe[0]?.n || 0,
      reportedByMe: facet.reportedByMe[0]?.n || 0,
      unassigned: facet.unassigned[0]?.n || 0,
    });
  })
);

// GET /api/meta/workload — open tickets per person, for the manager dashboard.
router.get(
  '/workload',
  requireManager,
  asyncHandler(async (_req, res) => {
    const [rows, users] = await Promise.all([
      Issue.aggregate([
        { $match: { status: { $ne: 'resolved' } } },
        {
          $group: {
            _id: '$assignee',
            open: { $sum: 1 },
            urgent: { $sum: { $cond: [{ $eq: ['$priority', 'urgent'] }, 1, 0] } },
            inReview: { $sum: { $cond: [{ $eq: ['$status', 'in_review'] }, 1, 0] } },
          },
        },
      ]),
      User.find({}).select('name email role').sort({ role: 1, name: 1 }),
    ]);

    const byId = new Map(rows.filter((r) => r._id).map((r) => [String(r._id), r]));
    const people = users.map((u) => {
      const row = byId.get(String(u._id)) || {};
      return {
        id: String(u._id),
        name: u.name,
        role: u.role,
        open: row.open || 0,
        urgent: row.urgent || 0,
        inReview: row.inReview || 0,
      };
    });
    const bucket = rows.find((r) => !r._id) || {};
    res.json({
      people,
      unassigned: { open: bucket.open || 0, urgent: bucket.urgent || 0 },
      totalOpen: rows.reduce((sum, r) => sum + (r.open || 0), 0),
    });
  })
);

module.exports = router;

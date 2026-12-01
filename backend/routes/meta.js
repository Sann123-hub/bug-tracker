const router = require('express').Router();
const Issue = require('../models/Issue');
const User = require('../models/User');
const auth = require('../middleware/auth');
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

// GET /api/meta/stats — the dashboard counters
router.get(
  '/stats',
  asyncHandler(async (req, res) => {
    const [statusRows, priorityRows, total, mineOpen, unassigned] = await Promise.all([
      Issue.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }]),
      Issue.aggregate([{ $group: { _id: '$priority', n: { $sum: 1 } } }]),
      Issue.countDocuments({}),
      Issue.countDocuments({
        status: { $ne: 'resolved' },
        $or: [{ reporter: req.user._id }, { assignee: req.user._id }],
      }),
      Issue.countDocuments({ status: { $ne: 'resolved' }, assignee: null }),
    ]);

    const byStatus = { open: 0, in_review: 0, resolved: 0 };
    statusRows.forEach((r) => {
      byStatus[r._id] = r.n;
    });
    const byPriority = { low: 0, medium: 0, high: 0, urgent: 0 };
    priorityRows.forEach((r) => {
      byPriority[r._id] = r.n;
    });

    res.json({ total, byStatus, byPriority, mineOpen, unassigned });
  })
);

module.exports = router;

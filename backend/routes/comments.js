const router = require('express').Router();
const mongoose = require('mongoose');
const Issue = require('../models/Issue');
const Comment = require('../models/Comment');
const auth = require('../middleware/auth');
const { isManager } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../utils/asyncHandler');
const { text, requiredId, optionalId } = require('../utils/validate');

router.use(auth);

// POST /api/comments { issueId, body, parentId? }
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const issueId = requiredId(req.body.issueId, 'Ticket id');
    const body = text(req.body.body, { field: 'Comment', max: 2000, required: true });
    const parentId = optionalId(req.body.parentId, 'Parent comment');

    const issue = await Issue.exists({ _id: issueId });
    if (!issue) throw new HttpError(404, 'Ticket not found');

    let parent = null;
    if (parentId) {
      // A reply must belong to the same ticket, otherwise threads would leak
      // between tickets.
      const parentComment = await Comment.findOne({ _id: parentId, issue: issueId }).select('_id');
      if (!parentComment) throw new HttpError(404, 'The comment you are replying to no longer exists');
      parent = parentComment._id;
    }

    const comment = await Comment.create({ issue: issueId, author: req.user._id, body, parent });
    await Issue.updateOne({ _id: issueId }, { $inc: { commentCount: 1 } });

    const populated = await Comment.findById(comment._id).populate('author', 'name role');
    res.status(201).json(populated);
  })
);

// DELETE /api/comments/:id — the author or a manager; replies go with it.
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.id)) throw new HttpError(400, 'Invalid comment id');
    const comment = await Comment.findById(req.params.id);
    if (!comment) throw new HttpError(404, 'Comment not found');
    if (!isManager(req.user) && String(comment.author) !== req.userId) {
      throw new HttpError(403, 'You can only delete your own comment');
    }

    // $graphLookup walks the reply tree in one round trip instead of one query
    // per level, so deep threads cannot stall the request.
    const [tree] = await Comment.aggregate([
      { $match: { _id: comment._id } },
      {
        $graphLookup: {
          from: 'comments',
          startWith: '$_id',
          connectFromField: '_id',
          connectToField: 'parent',
          as: 'descendants',
        },
      },
      { $project: { descendants: 1 } },
    ]);

    const ids = [comment._id, ...(tree?.descendants || []).map((c) => c._id)];
    await Comment.deleteMany({ _id: { $in: ids } });

    // Recount rather than decrementing: the stored counter stays correct even if
    // an earlier request failed halfway through.
    const remaining = await Comment.countDocuments({ issue: comment.issue });
    await Issue.updateOne({ _id: comment.issue }, { commentCount: remaining });

    res.json({ message: 'Comment deleted', removed: ids.length });
  })
);

module.exports = router;

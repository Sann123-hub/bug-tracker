const router = require('express').Router();
const mongoose = require('mongoose');
const Issue = require('../models/Issue');
const Comment = require('../models/Comment');
const auth = require('../middleware/auth');
const { isManager } = require('../middleware/auth');
const { asyncHandler, HttpError } = require('../utils/asyncHandler');

router.use(auth);

// POST /api/comments { issueId, body, parentId? }
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const { issueId, parentId } = req.body;
    const body = String(req.body.body || '').trim();

    if (!mongoose.isValidObjectId(issueId)) throw new HttpError(400, 'Invalid ticket id');
    if (!body) throw new HttpError(400, 'Comment cannot be empty');
    if (body.length > 2000) throw new HttpError(400, 'Comment must be 2000 characters or fewer');

    const issue = await Issue.exists({ _id: issueId });
    if (!issue) throw new HttpError(404, 'Ticket not found');

    let parent = null;
    if (parentId) {
      if (!mongoose.isValidObjectId(parentId)) throw new HttpError(400, 'Invalid parent comment');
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

    // Collect the whole subtree so no orphan replies are left behind.
    const ids = [comment._id];
    for (let i = 0; i < ids.length; i += 1) {
      const children = await Comment.find({ parent: ids[i] }).select('_id');
      children.forEach((c) => ids.push(c._id));
    }

    await Comment.deleteMany({ _id: { $in: ids } });
    await Issue.updateOne({ _id: comment.issue }, { $inc: { commentCount: -ids.length } });

    res.json({ message: 'Comment deleted', removed: ids.length });
  })
);

module.exports = router;

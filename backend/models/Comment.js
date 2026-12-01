const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
    issue: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    // null = top-level comment. Set to a comment id to reply inside that thread.
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null, index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Comment', commentSchema);

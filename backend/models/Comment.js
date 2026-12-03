const mongoose = require('mongoose');

const commentSchema = new mongoose.Schema(
  {
    issue: { type: mongoose.Schema.Types.ObjectId, ref: 'Issue', required: true },
    author: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    body: { type: String, required: true, trim: true, maxlength: 2000 },
    // null = top-level comment. Set to a comment id to reply inside that thread.
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Comment', default: null },
  },
  { timestamps: true }
);

// One index serves the whole detail view: every comment for a ticket, oldest
// first. The parent index keeps reply lookups and subtree deletes cheap.
commentSchema.index({ issue: 1, createdAt: 1 });
commentSchema.index({ parent: 1 });

module.exports = mongoose.model('Comment', commentSchema);

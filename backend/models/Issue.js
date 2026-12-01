const mongoose = require('mongoose');
// Registered up front: the key generator below looks the model up by name.
require('./Counter');

const STATUSES = ['open', 'in_review', 'resolved'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const KINDS = ['bug', 'task', 'feature'];

// Rank exists so Mongo can sort by urgency; enum strings alone sort alphabetically.
const PRIORITY_RANK = { urgent: 1, high: 2, medium: 3, low: 4 };

const issueSchema = new mongoose.Schema(
  {
    // Human-readable ticket number, e.g. BUG-104. Generated from a counter so it
    // never repeats even when two tickets are created at the same moment.
    key: { type: String, unique: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, default: '', trim: true, maxlength: 4000 },
    kind: { type: String, enum: KINDS, default: 'bug', index: true },
    status: { type: String, enum: STATUSES, default: 'open', index: true },
    priority: { type: String, enum: PRIORITIES, default: 'medium', index: true },
    priorityRank: { type: Number, default: PRIORITY_RANK.medium, index: true },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    labels: { type: [String], default: [] },
    commentCount: { type: Number, default: 0 },
    resolvedAt: { type: Date, default: null },
    // Marks the sample rows created by seed.js so reseeding never touches real tickets.
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Free-text search runs against title/description; this keeps it from scanning
// the whole collection for the common case.
issueSchema.index({ title: 'text', description: 'text' });

issueSchema.pre('validate', function setPriorityRank(next) {
  this.priorityRank = PRIORITY_RANK[this.priority] || PRIORITY_RANK.medium;
  next();
});

issueSchema.pre('save', async function assignKey(next) {
  if (this.key) return next();
  try {
    const Counter = mongoose.model('Counter');
    const counter = await Counter.findByIdAndUpdate(
      'issue',
      { $inc: { seq: 1 } },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );
    this.key = `BUG-${100 + counter.seq}`;
    return next();
  } catch (e) {
    return next(e);
  }
});

issueSchema.statics.STATUSES = STATUSES;
issueSchema.statics.PRIORITIES = PRIORITIES;
issueSchema.statics.KINDS = KINDS;
issueSchema.statics.PRIORITY_RANK = PRIORITY_RANK;

module.exports = mongoose.model('Issue', issueSchema);

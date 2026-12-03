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
    key: { type: String, unique: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, default: '', trim: true, maxlength: 4000 },
    kind: { type: String, enum: KINDS, default: 'bug' },
    status: { type: String, enum: STATUSES, default: 'open' },
    priority: { type: String, enum: PRIORITIES, default: 'medium' },
    priorityRank: { type: Number, default: PRIORITY_RANK.medium },
    reporter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    assignee: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    labels: {
      type: [String],
      default: [],
      validate: {
        validator: (list) => list.length <= 6 && list.every((l) => typeof l === 'string' && l.length <= 24),
        message: 'A ticket can have up to 6 labels of 24 characters each',
      },
    },
    commentCount: { type: Number, default: 0, min: 0 },
    resolvedAt: { type: Date, default: null },
    // Marks the sample rows created by seed.js so reseeding never touches real tickets.
    demo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Indexes follow the queries the dashboards actually run: the default "newest"
// list, status tabs, per-person queues, priority sorting and the triage queue.
issueSchema.index({ createdAt: -1 });
issueSchema.index({ status: 1, createdAt: -1 });
issueSchema.index({ status: 1, priorityRank: 1, createdAt: -1 });
issueSchema.index({ assignee: 1, status: 1, updatedAt: -1 });
issueSchema.index({ reporter: 1, status: 1 });
issueSchema.index({ assignee: 1, priorityRank: 1 });
// Free-text search stays available for ad-hoc queries; the dashboards use the
// prefix-safe escaped regex above, which the title index helps with.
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

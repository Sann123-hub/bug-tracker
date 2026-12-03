const mongoose = require('mongoose');

const ROLES = ['manager', 'developer'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    // Stored lower-case so logins are case-insensitive and the unique index works.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Never selected by default: only the login and password routes ask for it
    // explicitly with .select('+password').
    password: { type: String, required: true, select: false },
    // manager: triage every ticket, assign anyone, manage the team view.
    // developer: file tickets, work on the ones assigned to them.
    role: { type: String, enum: ROLES, default: 'developer', index: true },
    // Bumped on sign-out and password change; every token carries the version it
    // was signed with, so old tokens stop working immediately.
    sessionVersion: { type: Number, default: 0 },
    failedLogins: { type: Number, default: 0, select: false },
    lockedUntil: { type: Date, default: null, select: false },
    lastLoginAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    // Include the `id` virtual in JSON so populated references (reporter,
    // assignee, comment author) expose the same `id` shape as toPublic().
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

userSchema.methods.toPublic = function toPublic() {
  return {
    id: String(this._id),
    name: this.name,
    email: this.email,
    role: this.role,
    lastLoginAt: this.lastLoginAt || null,
  };
};

// Minutes left on an account lockout, 0 when the account is usable.
userSchema.methods.lockMinutes = function lockMinutes() {
  if (!this.lockedUntil) return 0;
  const ms = this.lockedUntil.getTime() - Date.now();
  return ms > 0 ? Math.ceil(ms / 60000) : 0;
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;

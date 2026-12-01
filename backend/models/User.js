const mongoose = require('mongoose');

const ROLES = ['manager', 'developer'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    // Stored lower-case so logins are case-insensitive and the unique index works.
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    password: { type: String, required: true },
    // manager: can assign anyone, move any ticket, delete tickets.
    // developer: creates tickets, owns/comments on them, moves the ones assigned to them.
    role: { type: String, enum: ROLES, default: 'developer', index: true },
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
  return { id: String(this._id), name: this.name, email: this.email, role: this.role };
};

module.exports = mongoose.model('User', userSchema);
module.exports.ROLES = ROLES;

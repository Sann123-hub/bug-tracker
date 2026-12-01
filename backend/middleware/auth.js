const jwt = require('jsonwebtoken');
const User = require('../models/User');

// Loads the user on every request: roles must be current, not whatever the token
// said days ago, and a deleted account must stop working immediately.
module.exports = async function auth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ message: 'No token provided' });

  try {
    const { id } = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(id).select('name email role');
    if (!user) return res.status(401).json({ message: 'Account no longer exists' });
    req.user = user;
    req.userId = String(user._id);
    return next();
  } catch {
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
};

module.exports.isManager = (user) => user.role === 'manager';

// Reporter, assignee and managers may edit a ticket or move its status.
module.exports.canTouch = (user, issue) =>
  user.role === 'manager' ||
  String(issue.reporter?._id || issue.reporter) === String(user._id) ||
  String(issue.assignee?._id || issue.assignee || '') === String(user._id);

// Only managers and the person who filed it can delete a ticket.
module.exports.canDelete = (user, issue) =>
  user.role === 'manager' || String(issue.reporter?._id || issue.reporter) === String(user._id);

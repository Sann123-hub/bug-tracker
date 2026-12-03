const { HttpError } = require('./asyncHandler');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COMMON_PASSWORDS = new Set([
  'password',
  'password1',
  'password12',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty123',
  'letmein12',
  'iloveyou',
  'admin1234',
  'changeme',
  'bugtracker',
  'welcome123',
]);

// Trims, type-checks and length-checks one piece of user input. Every route uses
// this instead of ad-hoc String(...).trim(), so limits stay consistent.
function text(value, { field = 'Value', min = 0, max = 500, required = false } = {}) {
  if (value === undefined || value === null) {
    if (required) throw new HttpError(400, `${field} is required`);
    return '';
  }
  if (typeof value !== 'string') throw new HttpError(400, `${field} must be text`);
  const clean = value.trim();
  if (required && !clean) throw new HttpError(400, `${field} is required`);
  if (clean.length < min) throw new HttpError(400, `${field} must be at least ${min} characters`);
  if (clean.length > max) throw new HttpError(400, `${field} must be ${max} characters or fewer`);
  return clean;
}

function email(value) {
  const clean = text(value, { field: 'Email', max: 160, required: true }).toLowerCase();
  if (!EMAIL_RE.test(clean)) throw new HttpError(400, 'Enter a valid email address');
  return clean;
}

// Policy: 8–72 characters, at least one letter and one number, and not a
// well-known default. bcrypt only looks at the first 72 bytes, so longer input
// is rejected rather than silently truncated.
function password(value, field = 'Password') {
  if (typeof value !== 'string') throw new HttpError(400, `${field} is required`);
  if (value.length < 8) throw new HttpError(400, `${field} must be at least 8 characters`);
  if (value.length > 72) throw new HttpError(400, `${field} must be 72 characters or fewer`);
  if (!/[A-Za-z]/.test(value) || !/[0-9]/.test(value)) {
    throw new HttpError(400, `${field} must include at least one letter and one number`);
  }
  if (COMMON_PASSWORDS.has(value.toLowerCase())) {
    throw new HttpError(400, 'That password is too common, choose another one');
  }
  return value;
}

// Optional Mongo id: returns null for empty input so "unassigned" stays simple.
function optionalId(value, field = 'Id') {
  if (value === undefined || value === null || value === '') return null;
  if (typeof value !== 'string' || !/^[a-f0-9]{24}$/i.test(value)) {
    throw new HttpError(400, `Invalid ${field.toLowerCase()}`);
  }
  return value;
}

function requiredId(value, field = 'Id') {
  const id = optionalId(value, field);
  if (!id) throw new HttpError(400, `A valid ${field.toLowerCase()} is required`);
  return id;
}

module.exports = { text, email, password, optionalId, requiredId };

// Strips Mongo operator keys ($gt, $ne, …) and dotted paths from parsed JSON
// bodies and query strings. Express gives us plain objects, so a crafted body
// such as {"email": {"$ne": null}} would otherwise reach a query untouched.
const dangerous = (key) => key.startsWith('$') || key.includes('.');

function scrub(value, depth = 0) {
  if (depth > 6 || value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map((item) => scrub(item, depth + 1));
  const clean = {};
  for (const [key, child] of Object.entries(value)) {
    if (dangerous(key)) continue;
    clean[key] = scrub(child, depth + 1);
  }
  return clean;
}

module.exports = function sanitize(req, _res, next) {
  if (req.body && typeof req.body === 'object') req.body = scrub(req.body);
  if (req.query && typeof req.query === 'object') req.query = scrub(req.query);
  if (req.params && typeof req.params === 'object') req.params = scrub(req.params);
  next();
};

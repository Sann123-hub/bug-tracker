// Small fixed-window rate limiter. State lives in the process, which is enough
// for a single serverless function to absorb bursts; the per-account lockout in
// the User document is the durable half of the protection (see routes/auth.js).
const buckets = new Map();
const MAX_KEYS = 5000;

function sweep(now) {
  if (buckets.size < MAX_KEYS) return;
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

function hit(key, max, windowMs) {
  const now = Date.now();
  let bucket = buckets.get(key);
  if (!bucket || bucket.resetAt <= now) {
    bucket = { count: 0, resetAt: now + windowMs };
    buckets.set(key, bucket);
  }
  bucket.count += 1;
  sweep(now);
  const retryAfter = Math.max(Math.ceil((bucket.resetAt - now) / 1000), 1);
  return { allowed: bucket.count <= max, remaining: Math.max(max - bucket.count, 0), retryAfter };
}

function reset(key) {
  buckets.delete(key);
}

function describe(seconds) {
  const minutes = Math.ceil(seconds / 60);
  return minutes <= 1 ? 'a minute' : `${minutes} minutes`;
}

// Usage: router.post('/login', rateLimit({ name: 'login', max: 20, windowMs: 15*60*1000 }))
function rateLimit({ name, max, windowMs, key, message }) {
  return (req, res, next) => {
    const suffix = typeof key === 'function' ? key(req) : req.ip;
    const result = hit(`${name}:${suffix || req.ip}`, max, windowMs);
    if (!result.allowed) {
      res.set('Retry-After', String(result.retryAfter));
      return res.status(429).json({
        message: message || `Too many requests. Try again in ${describe(result.retryAfter)}.`,
      });
    }
    return next();
  };
}

module.exports = { hit, reset, rateLimit, describe };

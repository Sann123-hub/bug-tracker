require('dotenv').config();
const dns = require('dns');
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');

// Coerce: some shells export PORT=0, which dotenv never overrides.
const PORT = Number(process.env.PORT) || 5000;
const MONGO_URI = process.env.MONGO_URI;

if (!MONGO_URI) {
  console.error('Missing MONGO_URI. Copy .env.example to .env and fill it in.');
  process.exit(1);
}
if (!process.env.JWT_SECRET) {
  console.error('Missing JWT_SECRET. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

// Comma-separated allow-list of frontend origins (no trailing slash needed).
const allowed = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const app = express();
app.disable('x-powered-by');
// Vercel terminates TLS in front of the function; trusting its proxy header makes
// req.ip the real client address, which the rate limiter keys on.
app.set('trust proxy', 1);

// Conservative headers for the API. The SPA is served by its own project.
app.use((_req, res, next) => {
  res.set('X-Content-Type-Options', 'nosniff');
  res.set('X-Frame-Options', 'DENY');
  res.set('Referrer-Policy', 'no-referrer');
  res.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

app.use(
  cors({
    origin(origin, cb) {
      // Same-origin/server-to-server requests and curl send no Origin header.
      if (!origin || allowed.includes(origin.replace(/\/+$/, ''))) return cb(null, true);
      const err = new Error('Not allowed by CORS');
      err.status = 403;
      return cb(err);
    },
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  })
);
app.use(express.json({ limit: '100kb' }));
// Drops Mongo operator keys ($ne, $gt…) from bodies and query strings so a
// crafted payload cannot alter a query.
app.use(require('./middleware/sanitize'));
// Tokens and account data must never be cached by a proxy or the browser.
app.use('/api/auth', (_req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

app.get('/', (_req, res) => res.json({ status: 'ok', service: 'bug-tracker-api' }));

app.get('/api/health', async (_req, res) => {
  if (mongoose.connection.readyState !== 1) {
    try {
      await connectDb();
    } catch (e) {
      console.error('Health check connect failed:', e.message);
    }
  }
  const dbUp = mongoose.connection.readyState === 1;
  res.status(dbUp ? 200 : 503).json({ status: dbUp ? 'ok' : 'degraded', db: dbUp });
});

// Connect per request rather than at boot: on a serverless host the process is
// frozen between requests, so a connection opened at import time is unreliable.
// The promise is cached for warm invocations and cleared on failure so the next
// request retries instead of taking the whole process down.
app.use('/api', async (_req, res, next) => {
  if (mongoose.connection.readyState === 1) return next();
  try {
    await connectDb();
    return next();
  } catch (e) {
    console.error('DB connection failed:', e.message);
    return res.status(503).json({ message: 'Database unavailable' });
  }
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/issues', require('./routes/issues'));
app.use('/api/comments', require('./routes/comments'));
app.use('/api/meta', require('./routes/meta'));

app.use((_req, res) => res.status(404).json({ message: 'Not found' }));

// Single error handler. Every async route is wrapped in asyncHandler so Express 4
// actually receives the rejection instead of leaving it unhandled.
// eslint-disable-next-line no-unused-vars
app.use((err, _req, res, _next) => {
  if (err.name === 'CastError') return res.status(400).json({ message: 'Invalid id' });
  if (err.name === 'ValidationError') {
    const first = Object.values(err.errors)[0];
    return res.status(400).json({ message: first ? first.message : 'Invalid payload' });
  }
  if (err.code === 11000) return res.status(409).json({ message: 'Duplicate record' });
  const status = err.status || err.statusCode || 500;
  if (status >= 500) console.error(err);
  res.status(status).json({ message: status >= 500 ? 'Server error' : err.message });
});

// Some Windows setups refuse queries from Node's bundled resolver (c-ares) while
// the system resolver still works. That breaks mongodb+srv:// lookups with
// `querySrv ECONNREFUSED`, so retry once against public resolvers.
// Override with DNS_SERVERS="1.2.3.4,5.6.7.8", or set it to "off".
const srvHost = MONGO_URI.startsWith('mongodb+srv://')
  ? MONGO_URI.slice('mongodb+srv://'.length).split('/')[0].split('@').pop()
  : null;

async function prepareDns() {
  if (!srvHost) return;
  try {
    await dns.promises.resolveSrv(`_mongodb._tcp.${srvHost}`);
  } catch (e) {
    const configured = process.env.DNS_SERVERS ?? '8.8.8.8,1.1.1.1';
    const servers = configured.split(',').map((s) => s.trim()).filter(Boolean);
    if (configured.trim().toLowerCase() === 'off' || !servers.length) throw e;
    console.warn(`SRV lookup failed (${e.code}); retrying via ${servers.join(', ')}`);
    dns.setServers(servers);
    await dns.promises.resolveSrv(`_mongodb._tcp.${srvHost}`);
  }
}

let dbPromise = null;
// Without this, a cached resolved promise would be handed back after the socket
// drops and every request would keep reporting the database as unavailable.
mongoose.connection.on('disconnected', () => {
  dbPromise = null;
});

function connectDb() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!dbPromise) {
    dbPromise = prepareDns()
      .then(() => mongoose.connect(MONGO_URI, { serverSelectionTimeoutMS: 10000 }))
      .then(() => console.log('MongoDB connected'))
      .catch((e) => {
        dbPromise = null;
        throw e;
      });
  }
  return dbPromise;
}

// Vercel imports this module as the request handler; it must not open a listener
// or exit the process. Running locally (or on Render) keeps the plain server.
let server = null;
if (!process.env.VERCEL) {
  server = connectDb()
    .then(() =>
      app.listen(PORT, function onListen() {
        console.log(`API running on ${this.address().port}`);
      })
    )
    .catch((e) => {
      console.error('DB connection failed:', e.message);
      process.exit(1);
    });

  const shutdown = async (signal) => {
    console.log(`${signal} received, shutting down`);
    try {
      const s = await server;
      if (s) s.close();
      await mongoose.disconnect();
    } finally {
      process.exit(0);
    }
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

module.exports = app;

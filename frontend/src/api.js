// Base URL is inlined at build time. On Vercel it must be set to the deployed
// API origin, e.g. https://<api-host>/api
const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
const TOKEN_KEY = 'bt_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => {
  // Only this key is touched — never localStorage.clear(), which would wipe
  // anything else the browser has stored for the same origin.
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
};

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// One place that clears the session when the API rejects the token, so a stale
// token in another tab cannot leave the UI in a half-signed-in state.
function endSession() {
  setToken(null);
  window.dispatchEvent(new Event('bt:unauthorized'));
}

async function request(path, { method = 'GET', body } = {}) {
  const token = getToken();
  let res;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Cannot reach the API. Check your connection and try again.');
  }

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const isAuthCall = path.startsWith('/auth/login') || path.startsWith('/auth/register');
    if (res.status === 401 && !isAuthCall) endSession();
    throw new ApiError(res.status, (data && data.message) || `Request failed (${res.status})`);
  }
  return data;
}

// Skips empty values so the server sees only the filters that are actually set.
const qs = (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === '' || v === null || v === undefined || v === false) return;
    search.set(k, String(v));
  });
  const s = search.toString();
  return s ? `?${s}` : '';
};

// Milliseconds until the JWT expires (0 when it cannot be read), used to sign the
// user out exactly when their session ends rather than on the next failed call.
export function tokenExpiresAt(token) {
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return payload.exp ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

export const api = {
  login: (body) => request('/auth/login', { method: 'POST', body }),
  register: (body) => request('/auth/register', { method: 'POST', body }),
  me: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  changePassword: (body) => request('/auth/password', { method: 'POST', body }),

  issues: (params) => request(`/issues${qs(params)}`),
  issue: (id) => request(`/issues/${id}`),
  createIssue: (body) => request('/issues', { method: 'POST', body }),
  updateIssue: (id, body) => request(`/issues/${id}`, { method: 'PUT', body }),
  setStatus: (id, status) => request(`/issues/${id}/status`, { method: 'PATCH', body: { status } }),
  deleteIssue: (id) => request(`/issues/${id}`, { method: 'DELETE' }),

  addComment: (body) => request('/comments', { method: 'POST', body }),
  deleteComment: (id) => request(`/comments/${id}`, { method: 'DELETE' }),

  stats: () => request('/meta/stats'),
  users: () => request('/meta/users'),
  workload: () => request('/meta/workload'),
};

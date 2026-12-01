import { useState } from 'react';
import { api, setToken } from './api.js';

const DEMO = [
  { role: 'Manager', email: 'manager@bugtracker.dev', password: 'Demo1234!' },
  { role: 'Developer', email: 'developer@bugtracker.dev', password: 'Demo1234!' },
];

export default function Auth({ onAuth, notice }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'developer' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload =
        mode === 'login'
          ? { email: form.email, password: form.password }
          : { name: form.name, email: form.email, password: form.password, role: form.role };
      const result = mode === 'login' ? await api.login(payload) : await api.register(payload);
      setToken(result.token);
      onAuth(result.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  function useDemo(account) {
    setMode('login');
    setForm((f) => ({ ...f, email: account.email, password: account.password }));
    setError('');
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="brand brand-lg">
          <span className="brand-mark">▣</span>
          <span>
            Bug<b>Tracker</b>
          </span>
        </div>
        <p className="auth-sub">
          {mode === 'login' ? 'Sign in to the team issue portal.' : 'Create an account to file and triage tickets.'}
        </p>

        {notice ? <div className="alert info">{notice}</div> : null}
        {error ? <div className="alert error">{error}</div> : null}

        <form onSubmit={submit} className="auth-form">
          {mode === 'register' ? (
            <label className="field">
              <span>Full name</span>
              <input value={form.name} onChange={set('name')} placeholder="Aditi Sharma" autoComplete="name" required />
            </label>
          ) : null}

          <label className="field">
            <span>Work email</span>
            <input
              type="email"
              value={form.email}
              onChange={set('email')}
              placeholder="you@team.dev"
              autoComplete="email"
              required
            />
          </label>

          <label className="field">
            <span>Password</span>
            <input
              type="password"
              value={form.password}
              onChange={set('password')}
              placeholder="At least 6 characters"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={6}
              required
            />
          </label>

          {mode === 'register' ? (
            <label className="field">
              <span>Role</span>
              <select value={form.role} onChange={set('role')}>
                <option value="developer">Developer — file tickets, work on assigned ones</option>
                <option value="manager">Manager — assign anyone, triage every ticket</option>
              </select>
            </label>
          ) : null}

          <button className="btn primary block" disabled={busy}>
            {busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        <button className="link-btn" onClick={() => setMode(mode === 'login' ? 'register' : 'login')}>
          {mode === 'login' ? 'No account? Register' : 'Already have an account? Sign in'}
        </button>

        <div className="demo-box">
          <span className="demo-title">Demo accounts (also in the README)</span>
          {DEMO.map((d) => (
            <button key={d.email} className="demo-row" onClick={() => useDemo(d)}>
              <span className="demo-role">{d.role}</span>
              <code>{d.email}</code>
              <span className="demo-fill">use →</span>
            </button>
          ))}
          <span className="demo-pass">Password for both: <code>Demo1234!</code></span>
        </div>
      </div>
    </div>
  );
}

import { useMemo, useState } from 'react';
import { api, setToken } from './api.js';

const DEMO = [
  { role: 'Manager', email: 'manager@bugtracker.dev', password: 'Demo1234!' },
  { role: 'Developer', email: 'developer@bugtracker.dev', password: 'Demo1234!' },
];

const rules = (password) => [
  { label: 'At least 8 characters', ok: password.length >= 8 },
  { label: 'One letter and one number', ok: /[A-Za-z]/.test(password) && /[0-9]/.test(password) },
];

export default function Auth({ onAuth, notice }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const checks = useMemo(() => rules(form.password), [form.password]);

  function switchMode(next) {
    setMode(next);
    setError('');
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const payload =
        mode === 'login'
          ? { email: form.email, password: form.password }
          : { name: form.name, email: form.email, password: form.password };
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
    <div className="auth">
      <section className="auth-story">
        <div className="mark">
          <span className="mark-box">BT</span>
          <span className="mark-word">
            Bug<b>Tracker</b>
          </span>
        </div>

        <div className="auth-story-copy">
          <p className="kicker">Team issue desk</p>
          <h1>Every bug has an owner.<br />Every fix has a trail.</h1>
          <p className="auth-lede">
            File tickets, set priority, hand them to the right developer and keep the discussion next to
            the work — instead of scattered across chat threads.
          </p>
          <ul className="auth-points">
            <li>
              <strong>Triage in one place</strong>
              <span>Unassigned and urgent queues, with per-person workload.</span>
            </li>
            <li>
              <strong>A work queue per developer</strong>
              <span>Only what you own, with one-click status moves.</span>
            </li>
            <li>
              <strong>Threaded discussion</strong>
              <span>Replies stay with the ticket, so decisions do not get lost.</span>
            </li>
          </ul>
        </div>

        <div className="demo-box">
          <span className="demo-title">Demo accounts</span>
          {DEMO.map((d) => (
            <button key={d.email} type="button" className="demo-row" onClick={() => useDemo(d)}>
              <span className="demo-role">{d.role}</span>
              <code>{d.email}</code>
              <span className="demo-fill">Use →</span>
            </button>
          ))}
          <span className="demo-pass">
            Password for both: <code>Demo1234!</code>
          </span>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card">
          <div className="auth-tabs" role="tablist" aria-label="Sign in or register">
            <button
              role="tab"
              aria-selected={mode === 'login'}
              className={mode === 'login' ? 'active' : ''}
              onClick={() => switchMode('login')}
            >
              Sign in
            </button>
            <button
              role="tab"
              aria-selected={mode === 'register'}
              className={mode === 'register' ? 'active' : ''}
              onClick={() => switchMode('register')}
            >
              Create account
            </button>
          </div>

          <h2>{mode === 'login' ? 'Welcome back' : 'Join the team'}</h2>
          <p className="auth-sub">
            {mode === 'login'
              ? 'Sign in with your team account to open the issue desk.'
              : 'New accounts are developer accounts. Managers are added by an existing manager.'}
          </p>

          {notice ? <div className="alert info">{notice}</div> : null}
          {error ? <div className="alert error">{error}</div> : null}

          <form onSubmit={submit} className="auth-form">
            {mode === 'register' ? (
              <label className="field">
                <span>Full name</span>
                <input
                  value={form.name}
                  onChange={set('name')}
                  placeholder="Aditi Sharma"
                  autoComplete="name"
                  maxLength={60}
                  required
                />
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
                maxLength={160}
                required
              />
            </label>

            <label className="field">
              <span>Password</span>
              <input
                type="password"
                value={form.password}
                onChange={set('password')}
                placeholder={mode === 'login' ? 'Your password' : 'At least 8 characters'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                minLength={mode === 'register' ? 8 : undefined}
                maxLength={72}
                required
              />
            </label>

            {mode === 'register' ? (
              <ul className="rule-list">
                {checks.map((r) => (
                  <li key={r.label} className={r.ok ? 'ok' : ''}>
                    <span aria-hidden="true">{r.ok ? '✓' : '•'}</span>
                    {r.label}
                  </li>
                ))}
              </ul>
            ) : null}

            <button className="btn primary block" disabled={busy}>
              {busy ? (mode === 'login' ? 'Signing in…' : 'Creating account…') : mode === 'login' ? 'Sign in' : 'Create account'}
            </button>
          </form>

          <p className="auth-foot">
            {mode === 'login' ? 'No account yet?' : 'Already registered?'}{' '}
            <button className="link-btn" type="button" onClick={() => switchMode(mode === 'login' ? 'register' : 'login')}>
              {mode === 'login' ? 'Create one' : 'Sign in instead'}
            </button>
          </p>

        </div>
      </section>
    </div>
  );
}

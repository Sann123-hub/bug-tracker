import { useEffect, useState } from 'react';
import { api, setToken } from './api.js';
import { Avatar, Modal, RoleBadge } from './ui.jsx';

export default function Shell({ user, onLogout, onUserChange, kicker, title, subtitle, actions, sections, children }) {
  const [navOpen, setNavOpen] = useState(false);
  const [pwdOpen, setPwdOpen] = useState(false);

  // The mobile navigation is a full overlay, so the page behind it must not scroll.
  useEffect(() => {
    document.body.style.overflow = navOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [navOpen]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') setNavOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  function go(id) {
    setNavOpen(false);
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <div className="shell">
      <aside className={`rail${navOpen ? ' open' : ''}`} aria-label="Sections">
        <div className="rail-top">
          <div className="mark">
            <span className="mark-box">BT</span>
            <span className="mark-word">
              Bug<b>Tracker</b>
            </span>
          </div>
          <button className="rail-close" onClick={() => setNavOpen(false)} aria-label="Close navigation">
            ✕
          </button>
        </div>

        <div className="role-strip">
          <span className="role-strip-label">{user.role === 'manager' ? 'Manager desk' : 'Developer desk'}</span>
          <span className="role-strip-sub">
            {user.role === 'manager' ? 'Triage, assign and oversee' : 'Your queue and the board'}
          </span>
        </div>

        <nav className="rail-nav">
          {sections.map((s) => (
            <button key={s.id} className="rail-link" onClick={() => go(s.id)}>
              <span>{s.label}</span>
              {s.badge !== undefined ? <span className="rail-count">{s.badge}</span> : null}
            </button>
          ))}
        </nav>

        <div className="rail-foot">
          <div className="rail-user">
            <Avatar name={user.name} size={34} />
            <div className="rail-user-main">
              <strong>{user.name}</strong>
              <RoleBadge role={user.role} />
            </div>
          </div>
          <div className="rail-actions">
            <button className="rail-btn" onClick={() => setPwdOpen(true)}>
              Change password
            </button>
            <button className="rail-btn danger" onClick={onLogout}>
              Sign out
            </button>
          </div>
        </div>
      </aside>

      {navOpen ? <button className="rail-scrim" aria-label="Close navigation" onClick={() => setNavOpen(false)} /> : null}

      <div className="shell-main">
        <header className="page-head">
          <button className="menu-btn" onClick={() => setNavOpen(true)} aria-label="Open navigation">
            <span aria-hidden="true">☰</span>
          </button>
          <div className="page-head-copy">
            <p className="kicker">{kicker}</p>
            <h1>{title}</h1>
            {subtitle ? <p className="page-sub">{subtitle}</p> : null}
          </div>
          <div className="page-head-actions">{actions}</div>
        </header>

        <main className="page-body">{children}</main>
      </div>

      {pwdOpen ? (
        <ChangePassword
          onClose={() => setPwdOpen(false)}
          onUpdated={(u) => {
            onUserChange?.(u);
          }}
        />
      ) : null}
    </div>
  );
}

function ChangePassword({ onClose, onUpdated }) {
  const [form, setForm] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (form.newPassword !== form.confirm) {
      setError('The new passwords do not match');
      return;
    }
    setBusy(true);
    try {
      const result = await api.changePassword({
        currentPassword: form.currentPassword,
        newPassword: form.newPassword,
      });
      // The password change revokes older sessions; keep this tab signed in.
      setToken(result.token);
      onUpdated(result.user);
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      title="Change password"
      onClose={onClose}
      footer={
        done ? (
          <button className="btn primary" onClick={onClose}>
            Done
          </button>
        ) : (
          <>
            <button className="btn ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button className="btn primary" onClick={submit} disabled={busy}>
              {busy ? 'Updating…' : 'Update password'}
            </button>
          </>
        )
      }
    >
      {done ? (
        <div className="alert success">
          Password updated. Other devices signed in with the old password have been signed out.
        </div>
      ) : (
        <form className="form" onSubmit={submit}>
          {error ? <div className="alert error">{error}</div> : null}
          <label className="field">
            <span>Current password</span>
            <input
              type="password"
              value={form.currentPassword}
              onChange={set('currentPassword')}
              autoComplete="current-password"
              required
            />
          </label>
          <label className="field">
            <span>New password</span>
            <input
              type="password"
              value={form.newPassword}
              onChange={set('newPassword')}
              autoComplete="new-password"
              minLength={8}
              maxLength={72}
              required
            />
            <small className="hint">At least 8 characters, with a letter and a number.</small>
          </label>
          <label className="field">
            <span>Confirm new password</span>
            <input
              type="password"
              value={form.confirm}
              onChange={set('confirm')}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <button type="submit" hidden />
        </form>
      )}
    </Modal>
  );
}

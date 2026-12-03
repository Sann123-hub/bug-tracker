import { useState } from 'react';
import { api } from './api.js';
import { Modal, PRIORITY } from './ui.jsx';

export default function NewTicket({ user, users, onClose, onCreated }) {
  const [form, setForm] = useState({
    title: '',
    description: '',
    kind: 'bug',
    priority: 'medium',
    assignee: user.role === 'developer' ? user.id : '',
    labels: '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  // Developers may only assign to themselves; managers to anyone.
  const options = user.role === 'manager' ? users : users.filter((u) => u.id === user.id);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api.createIssue({
        title: form.title,
        description: form.description,
        kind: form.kind,
        priority: form.priority,
        assignee: form.assignee || null,
        labels: form.labels
          .split(',')
          .map((l) => l.trim())
          .filter(Boolean),
      });
      onCreated();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title="New ticket"
      wide
      onClose={onClose}
      footer={
        <>
          <button className="btn ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button className="btn primary" onClick={submit} disabled={busy}>
            {busy ? 'Creating…' : 'Create ticket'}
          </button>
        </>
      }
    >
      <form onSubmit={submit} className="form">
        {error ? <div className="alert error">{error}</div> : null}
        <label className="field">
          <span>Title</span>
          <input
            value={form.title}
            onChange={set('title')}
            placeholder="Short, specific summary"
            maxLength={140}
            required
          />
          <small className="hint">{form.title.length}/140</small>
        </label>
        <label className="field">
          <span>Description</span>
          <textarea
            rows={5}
            value={form.description}
            onChange={set('description')}
            placeholder="What happened, what you expected, and how to reproduce it."
            maxLength={4000}
          />
        </label>
        <div className="form-grid">
          <label className="field">
            <span>Type</span>
            <select value={form.kind} onChange={set('kind')}>
              <option value="bug">Bug</option>
              <option value="task">Task</option>
              <option value="feature">Feature</option>
            </select>
          </label>
          <label className="field">
            <span>Priority</span>
            <select value={form.priority} onChange={set('priority')}>
              {Object.entries(PRIORITY).map(([key, p]) => (
                <option key={key} value={key}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span>Owner</span>
            <select value={form.assignee} onChange={set('assignee')}>
              <option value="">Unassigned</option>
              {options.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                  {u.role === 'manager' ? ' (manager)' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="field">
          <span>Labels</span>
          <input
            value={form.labels}
            onChange={set('labels')}
            placeholder="auth, frontend, regression"
            maxLength={160}
          />
          <small className="hint">Comma separated, up to six.</small>
        </label>
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

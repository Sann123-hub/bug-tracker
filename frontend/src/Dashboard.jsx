import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import IssueDetail from './IssueDetail.jsx';
import {
  Avatar,
  Empty,
  KIND,
  Modal,
  Pagination,
  PRIORITY,
  PriorityTag,
  RoleBadge,
  Spinner,
  StatusBadge,
  STATUS,
  timeAgo,
} from './ui.jsx';

const PAGE_SIZE = 8;

const TABS = [
  { key: '', label: 'All' },
  { key: 'open', label: STATUS.open.label },
  { key: 'in_review', label: STATUS.in_review.label },
  { key: 'resolved', label: STATUS.resolved.label },
];

export default function Dashboard({ user, onLogout }) {
  const [filters, setFilters] = useState({ status: '', priority: '', sort: 'newest', mine: false, page: 1 });
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState({ items: [], meta: null });
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);

  // Typing should not fire a request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setFilters((f) => ({ ...f, page: 1 }));
    }, 320);
    return () => clearTimeout(t);
  }, [search]);

  const reload = useCallback(() => setFilters((f) => ({ ...f })), []);
  const refreshMeta = useCallback(() => {
    api.stats().then(setStats).catch(() => {});
    api.users().then(setUsers).catch(() => {});
  }, []);

  useEffect(() => {
    refreshMeta();
  }, [refreshMeta]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    api
      .issues({ ...filters, q: query, mine: filters.mine ? '1' : '', limit: PAGE_SIZE })
      .then((d) => {
        if (alive) setData(d);
      })
      .catch((e) => {
        if (alive) setError(e.message);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [filters, query]);

  const counts = stats?.byStatus || { open: 0, in_review: 0, resolved: 0 };
  const totalForTab = useMemo(
    () => (filters.status ? counts[filters.status] || 0 : stats?.total || 0),
    [counts, filters.status, stats]
  );

  const afterChange = () => {
    reload();
    refreshMeta();
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-mark">▣</span>
          <span>
            Bug<b>Tracker</b>
          </span>
        </div>

        <nav className="side-nav">
          <button
            className={`side-link${!filters.mine && !filters.assignee ? ' active' : ''}`}
            onClick={() => setFilters((f) => ({ ...f, mine: false, assignee: '', page: 1 }))}
          >
            <span>All tickets</span>
            <span className="pill-count">{stats?.total ?? '–'}</span>
          </button>
          <button
            className={`side-link${filters.mine ? ' active' : ''}`}
            onClick={() => setFilters((f) => ({ ...f, mine: !f.mine, page: 1 }))}
          >
            <span>My tickets</span>
            <span className="pill-count">{stats?.mineOpen ?? '–'}</span>
          </button>
          <button
            className={`side-link${filters.assignee === 'none' ? ' active' : ''}`}
            onClick={() =>
              setFilters((f) => ({ ...f, assignee: f.assignee === 'none' ? '' : 'none', mine: false, page: 1 }))
            }
          >
            <span>Unassigned</span>
            <span className="pill-count">{stats?.unassigned ?? '–'}</span>
          </button>
        </nav>

        <div className="side-section">
          <span className="side-title">Status</span>
          {TABS.filter((t) => t.key).map((t) => (
            <button
              key={t.key}
              className={`side-link${filters.status === t.key ? ' active' : ''}`}
              onClick={() =>
                setFilters((f) => ({ ...f, status: f.status === t.key ? '' : t.key, page: 1 }))
              }
            >
              <span>{t.label}</span>
              <span className="pill-count">{counts[t.key]}</span>
            </button>
          ))}
        </div>

        <div className="side-user">
          <Avatar name={user.name} size={34} />
          <div className="side-user-main">
            <strong>{user.name}</strong>
            <RoleBadge role={user.role} />
          </div>
          <button className="icon-btn" onClick={onLogout} title="Sign out" aria-label="Sign out">
            ⏻
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="search">
            <span aria-hidden="true">⌕</span>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, description or BUG-104…"
              aria-label="Search tickets"
            />
            {search ? (
              <button className="icon-btn" onClick={() => setSearch('')} aria-label="Clear search">
                ✕
              </button>
            ) : null}
          </div>
          <button className="btn primary" onClick={() => setCreating(true)}>
            + New ticket
          </button>
        </header>

        <section className="stats">
          <StatCard label="Open" value={counts.open} tone="open" />
          <StatCard label="In review" value={counts.in_review} tone="review" />
          <StatCard label="Resolved" value={counts.resolved} tone="resolved" />
          <StatCard label="Urgent open" value={stats ? stats.byPriority.urgent : '–'} tone="urgent" />
        </section>

        <section className="toolbar">
          <div className="tabs" role="tablist">
            {TABS.map((t) => (
              <button
                key={t.key || 'all'}
                role="tab"
                aria-selected={filters.status === t.key}
                className={`tab${filters.status === t.key ? ' active' : ''}`}
                onClick={() => setFilters((f) => ({ ...f, status: t.key, page: 1 }))}
              >
                {t.label}
                <span className="tab-count">{t.key ? counts[t.key] : stats?.total ?? 0}</span>
              </button>
            ))}
          </div>

          <div className="toolbar-right">
            <select
              value={filters.priority}
              onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value, page: 1 }))}
              aria-label="Filter by priority"
            >
              <option value="">All priorities</option>
              {Object.entries(PRIORITY).map(([key, p]) => (
                <option key={key} value={key}>
                  {p.label}
                </option>
              ))}
            </select>
            <select
              value={filters.sort}
              onChange={(e) => setFilters((f) => ({ ...f, sort: e.target.value, page: 1 }))}
              aria-label="Sort tickets"
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="updated">Recently updated</option>
              <option value="priority">Priority</option>
            </select>
          </div>
        </section>

        <section className="list-card">
          {error ? <div className="alert error">{error}</div> : null}

          <div className="list-head">
            <span>Ticket</span>
            <span>Status</span>
            <span>Priority</span>
            <span>Assignee</span>
            <span className="num">Replies</span>
          </div>

          {loading && !data.items.length ? (
            <Spinner label="Loading tickets…" />
          ) : data.items.length === 0 ? (
            <Empty
              title="No tickets match these filters"
              hint={query ? `Nothing found for “${query}”. Try a different term.` : 'Create one with “+ New ticket”.'}
            />
          ) : (
            <div className={`list${loading ? ' is-loading' : ''}`}>
              {data.items.map((t) => (
                <button key={t._id} className="row" onClick={() => setOpenId(t._id)}>
                  <span className="row-main">
                    <span className="row-top">
                      <span className="key">{t.key}</span>
                      <span className="kind">{KIND[t.kind] || 'Bug'}</span>
                      <span className="row-title">{t.title}</span>
                    </span>
                    <span className="row-sub">
                      {t.labels?.length ? (
                        <span className="labels">
                          {t.labels.slice(0, 3).map((l) => (
                            <span key={l} className="label">
                              {l}
                            </span>
                          ))}
                        </span>
                      ) : null}
                      <span className="muted">
                        opened {timeAgo(t.createdAt)} by {t.reporter?.name || 'unknown'}
                      </span>
                    </span>
                  </span>
                  <span className="cell">
                    <StatusBadge status={t.status} />
                  </span>
                  <span className="cell">
                    <PriorityTag priority={t.priority} />
                  </span>
                  <span className="cell assignee">
                    {t.assignee ? (
                      <>
                        <Avatar name={t.assignee.name} size={22} />
                        <span className="assignee-name">{t.assignee.name}</span>
                      </>
                    ) : (
                      <span className="muted">Unassigned</span>
                    )}
                  </span>
                  <span className="cell num">
                    <span className="replies" title={`${t.commentCount} comments`}>
                      ◍ {t.commentCount}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}

          <Pagination
            meta={data.meta}
            disabled={loading}
            onPage={(page) => setFilters((f) => ({ ...f, page }))}
          />

          {data.meta ? (
            <p className="list-foot muted">
              Showing {data.meta.total} of {totalForTab} tickets
              {filters.mine ? ' · my tickets' : ''}
              {filters.assignee === 'none' ? ' · unassigned' : ''}
              {filters.priority ? ` · ${PRIORITY[filters.priority]?.label} priority` : ''}
            </p>
          ) : null}
        </section>
      </main>

      {openId ? (
        <IssueDetail
          id={openId}
          user={user}
          users={users}
          onClose={() => setOpenId(null)}
          onChanged={afterChange}
          onDeleted={() => {
            setOpenId(null);
            afterChange();
          }}
        />
      ) : null}

      {creating ? (
        <NewTicket
          user={user}
          users={users}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            afterChange();
          }}
        />
      ) : null}
    </div>
  );
}

function StatCard({ label, value, tone }) {
  return (
    <div className={`stat stat-${tone}`}>
      <span className="stat-value">{value}</span>
      <span className="stat-label">{label}</span>
    </div>
  );
}

function NewTicket({ user, users, onClose, onCreated }) {
  const [form, setForm] = useState({ title: '', description: '', kind: 'bug', priority: 'medium', assignee: '' });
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
      await api.createIssue({ ...form, assignee: form.assignee || null });
      onCreated();
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <Modal
      title="New ticket"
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
          <input value={form.title} onChange={set('title')} placeholder="Short, specific summary" maxLength={140} required />
        </label>
        <label className="field">
          <span>Description</span>
          <textarea
            rows={5}
            value={form.description}
            onChange={set('description')}
            placeholder="What happened, what you expected, and how to reproduce it."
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
            <span>Assignee</span>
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
        <button type="submit" hidden />
      </form>
    </Modal>
  );
}

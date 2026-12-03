import { Avatar, Empty, KIND, PRIORITY, PriorityTag, StatusBadge, timeAgo } from './ui.jsx';

const STATUS_TABS = [
  { key: '', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'in_review', label: 'In review' },
  { key: 'resolved', label: 'Resolved' },
];

export function FilterBar({ filters, setFilter, search, setSearch, counts, placeholder }) {
  return (
    <div className="filters">
      <div className="seg" role="tablist">
        {STATUS_TABS.map((t) => (
          <button
            key={t.key || 'all'}
            role="tab"
            aria-selected={filters.status === t.key}
            className={filters.status === t.key ? 'active' : ''}
            onClick={() => setFilter({ status: t.key })}
          >
            {t.label}
            {t.key && counts ? <span className="seg-count">{counts[t.key] ?? 0}</span> : null}
          </button>
        ))}
      </div>

      <div className="filters-right">
        <label className="search">
          <span aria-hidden="true" className="search-icon">
            ⌕
          </span>
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={placeholder || 'Search title, description or BUG-104'}
            aria-label="Search tickets"
          />
          {search ? (
            <button className="search-clear" onClick={() => setSearch('')} aria-label="Clear search" type="button">
              ✕
            </button>
          ) : null}
        </label>

        <select
          value={filters.priority}
          onChange={(e) => setFilter({ priority: e.target.value })}
          aria-label="Filter by priority"
          className="compact-select"
        >
          <option value="">Any priority</option>
          {Object.entries(PRIORITY).map(([key, p]) => (
            <option key={key} value={key}>
              {p.label}
            </option>
          ))}
        </select>

        <select
          value={filters.sort}
          onChange={(e) => setFilter({ sort: e.target.value })}
          aria-label="Sort tickets"
          className="compact-select"
        >
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="updated">Recently updated</option>
          <option value="priority">Priority</option>
        </select>
      </div>
    </div>
  );
}

export function TicketTable({ items, loading, onOpen, emptyTitle, emptyHint, error }) {
  if (error) return <div className="alert error">{error}</div>;

  return (
    <div className="table">
      <div className="tr th" aria-hidden="true">
        <span>Ref</span>
        <span>Ticket</span>
        <span>Status</span>
        <span>Priority</span>
        <span>Owner</span>
        <span className="num">Replies</span>
      </div>

      {!items.length ? (
        loading ? (
          <div className="table-empty">Loading tickets…</div>
        ) : (
          <Empty title={emptyTitle || 'Nothing here yet'} hint={emptyHint} />
        )
      ) : (
        <div className={`tbody${loading ? ' is-loading' : ''}`}>
          {items.map((t) => (
            <button key={t._id || t.id} className="tr trow" onClick={() => onOpen(t._id || t.id)}>
              <span className="ref">{t.key}</span>
              <span className="tt-main">
                <span className="tt-title">{t.title}</span>
                <span className="tt-sub">
                  <span className="tt-kind">{KIND[t.kind] || 'Bug'}</span>
                  <span className="tt-dot" aria-hidden="true">
                    ·
                  </span>
                  opened {timeAgo(t.createdAt)} by {t.reporter?.name || 'unknown'}
                  {t.labels?.length ? (
                    <span className="labels">
                      {t.labels.slice(0, 2).map((l) => (
                        <span key={l} className="label">
                          {l}
                        </span>
                      ))}
                    </span>
                  ) : null}
                </span>
              </span>
              <span className="tt-status">
                <StatusBadge status={t.status} />
              </span>
              <span className="tt-priority">
                <PriorityTag priority={t.priority} />
              </span>
              <span className="tt-owner">
                {t.assignee ? (
                  <>
                    <Avatar name={t.assignee.name} size={22} />
                    <span className="owner-name">{t.assignee.name}</span>
                  </>
                ) : (
                  <span className="muted">Unassigned</span>
                )}
              </span>
              <span className="tt-count num">{t.commentCount || 0}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

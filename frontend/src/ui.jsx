export const STATUS = {
  open: { label: 'Open', className: 'st-open' },
  in_review: { label: 'In Review', className: 'st-review' },
  resolved: { label: 'Resolved', className: 'st-resolved' },
};

export const PRIORITY = {
  urgent: { label: 'Urgent', className: 'pr-urgent', rank: 1 },
  high: { label: 'High', className: 'pr-high', rank: 2 },
  medium: { label: 'Medium', className: 'pr-medium', rank: 3 },
  low: { label: 'Low', className: 'pr-low', rank: 4 },
};

export const KIND = { bug: 'Bug', task: 'Task', feature: 'Feature' };

export function StatusBadge({ status }) {
  const s = STATUS[status] || STATUS.open;
  return <span className={`badge ${s.className}`}>{s.label}</span>;
}

export function PriorityTag({ priority }) {
  const p = PRIORITY[priority] || PRIORITY.medium;
  return (
    <span className={`priority ${p.className}`}>
      <i aria-hidden="true" />
      {p.label}
    </span>
  );
}

export function KindTag({ kind }) {
  return <span className="kind">{KIND[kind] || 'Bug'}</span>;
}

export function RoleBadge({ role }) {
  return <span className={`role ${role === 'manager' ? 'role-manager' : 'role-dev'}`}>{role}</span>;
}

const initials = (name = '') =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || '?';

// Deterministic colour so the same person keeps the same avatar everywhere.
const hueFor = (name = '') => {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) h = (h * 31 + name.charCodeAt(i)) % 360;
  return h;
};

export function Avatar({ name, size = 26 }) {
  const hue = hueFor(name);
  return (
    <span
      className="avatar"
      title={name}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.4),
        background: `hsl(${hue} 62% 92%)`,
        color: `hsl(${hue} 55% 32%)`,
      }}
    >
      {initials(name)}
    </span>
  );
}

export function timeAgo(iso) {
  if (!iso) return '—';
  const then = new Date(iso).getTime();
  const diff = Math.max(Date.now() - then, 0);
  const mins = Math.round(diff / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

export function Modal({ title, onClose, children, footer, wide = false }) {
  return (
    <div className="overlay" onMouseDown={onClose} role="presentation">
      <div
        className={`modal${wide ? ' modal-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="modal-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </header>
        <div className="modal-body">{children}</div>
        {footer ? <footer className="modal-foot">{footer}</footer> : null}
      </div>
    </div>
  );
}

export function Pagination({ meta, onPage, disabled }) {
  if (!meta || meta.total === 0) return null;
  const from = (meta.page - 1) * meta.limit + 1;
  const to = Math.min(meta.page * meta.limit, meta.total);
  return (
    <nav className="pager" aria-label="Pagination">
      <span className="pager-info">
        {from}–{to} of {meta.total}
      </span>
      <div className="pager-buttons">
        <button className="btn ghost" onClick={() => onPage(meta.page - 1)} disabled={disabled || !meta.hasPrev}>
          ← Prev
        </button>
        <span className="pager-page">
          Page {meta.page} / {meta.pages}
        </span>
        <button className="btn ghost" onClick={() => onPage(meta.page + 1)} disabled={disabled || !meta.hasNext}>
          Next →
        </button>
      </div>
    </nav>
  );
}

export function Empty({ title, hint }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {hint ? <span>{hint}</span> : null}
    </div>
  );
}

export function Spinner({ label = 'Loading…' }) {
  return (
    <div className="spinner" role="status">
      <i aria-hidden="true" />
      <span>{label}</span>
    </div>
  );
}

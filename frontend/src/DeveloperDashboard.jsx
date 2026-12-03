import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import IssueDetail from './IssueDetail.jsx';
import NewTicket from './NewTicket.jsx';
import Shell from './Shell.jsx';
import { FilterBar, TicketTable } from './TicketTable.jsx';
import useTickets from './useTickets.js';
import { Pagination, PriorityTag, STATUS, StatusBadge, timeAgo } from './ui.jsx';

export default function DeveloperDashboard({ user, onLogout, onUserChange }) {
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const [busyMove, setBusyMove] = useState('');

  const queue = useTickets({ assignee: 'me' }, { pageSize: 6 });
  const reported = useTickets({ reportedBy: 'me' }, { pageSize: 5 });
  const board = useTickets({}, { pageSize: 8 });

  const loadSide = useCallback(async () => {
    try {
      const [s, u] = await Promise.all([api.stats(), api.users()]);
      setStats(s);
      setUsers(u);
    } catch {
      /* the lists surface connection errors */
    }
  }, []);

  useEffect(() => {
    loadSide();
  }, [loadSide]);

  const afterChange = useCallback(() => {
    queue.refresh();
    reported.refresh();
    board.refresh();
    loadSide();
  }, [queue, reported, board, loadSide]);

  async function move(ticket, status) {
    setBusyMove(ticket._id);
    setNotice('');
    try {
      await api.setStatus(ticket._id, status);
      setNotice(`${ticket.key} moved to ${STATUS[status]?.label || status}.`);
      afterChange();
    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusyMove('');
    }
  }

  return (
    <Shell
      user={user}
      onLogout={onLogout}
      onUserChange={onUserChange}
      kicker="Developer view"
      title="Your work"
      subtitle={
        stats
          ? `${stats.assignedToMe} assigned to you · ${stats.reportedByMe} you reported · ${stats.unassigned} unassigned team-wide`
          : 'Loading your queue…'
      }
      actions={
        <button className="btn primary" onClick={() => setCreating(true)}>
          + New ticket
        </button>
      }
      sections={[
        { id: 'overview', label: 'Today' },
        { id: 'queue', label: 'My queue', badge: stats?.assignedToMe ?? 0 },
        { id: 'reported', label: 'Reported by me', badge: stats?.reportedByMe ?? 0 },
        { id: 'board', label: 'All tickets', badge: stats?.total ?? 0 },
      ]}
    >
      {notice ? (
        <div className="alert info dismissible">
          {notice}
          <button className="icon-btn" onClick={() => setNotice('')} aria-label="Dismiss">
            ✕
          </button>
        </div>
      ) : null}

      <section id="overview" className="ledger" aria-label="Your totals">
        <Metric label="Assigned to you" value={stats ? stats.assignedToMe : '–'} note="Open tickets you own" />
        <Metric label="Reported by you" value={stats ? stats.reportedByMe : '–'} note="Still open" />
        <Metric label="Your open total" value={stats ? stats.mineOpen : '–'} note="Owned or reported" />
        <Metric label="Team unassigned" value={stats ? stats.unassigned : '–'} note="Could use a hand" />
      </section>

      <section id="queue" className="card card-flat">
        <header className="card-head">
          <div>
            <h2>Assigned to me</h2>
            <p className="card-sub">Move a ticket as you work on it — the team sees the change instantly.</p>
          </div>
        </header>

        {queue.error ? <div className="alert error">{queue.error}</div> : null}

        {queue.loading && !queue.data.items.length ? (
          <p className="card-empty">Loading your queue…</p>
        ) : queue.data.items.length === 0 ? (
          <p className="card-empty">Nothing is assigned to you right now. Pick something up from the board below.</p>
        ) : (
          <ul className="worklist">
            {queue.data.items.map((t) => (
              <li key={t._id} className="work-row">
                <button className="work-main" onClick={() => setOpenId(t._id)}>
                  <span className="ref">{t.key}</span>
                  <span className="work-title">{t.title}</span>
                  <span className="work-meta">
                    <PriorityTag priority={t.priority} />
                    <span className="muted">· updated {timeAgo(t.updatedAt)}</span>
                  </span>
                </button>
                <div className="work-side">
                  <StatusBadge status={t.status} />
                  <select
                    className="assign-select"
                    value={t.status}
                    disabled={busyMove === t._id}
                    onChange={(e) => move(t, e.target.value)}
                    aria-label={`Move ${t.key}`}
                  >
                    {Object.entries(STATUS).map(([key, s]) => (
                      <option key={key} value={key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </div>
              </li>
            ))}
          </ul>
        )}

        <Pagination meta={queue.data.meta} onPage={queue.setPage} disabled={queue.loading} />
      </section>

      <section id="reported" className="card card-flat">
        <header className="card-head">
          <div>
            <h2>Reported by me</h2>
            <p className="card-sub">Tickets you filed, whether or not they are assigned to you.</p>
          </div>
        </header>

        <TicketTable
          items={reported.data.items}
          loading={reported.loading}
          error={reported.error}
          onOpen={setOpenId}
          emptyTitle="You have not reported a ticket yet"
          emptyHint="Use “+ New ticket” to file the first one."
        />
        <Pagination meta={reported.data.meta} onPage={reported.setPage} disabled={reported.loading} />
      </section>

      <section id="board" className="card card-flat">
        <header className="card-head">
          <div>
            <h2>All tickets</h2>
            <p className="card-sub">The full board — search it before filing a duplicate.</p>
          </div>
        </header>

        <FilterBar
          filters={board.filters}
          setFilter={board.setFilter}
          search={board.search}
          setSearch={board.setSearch}
          counts={stats?.byStatus}
        />

        <TicketTable
          items={board.data.items}
          loading={board.loading}
          error={board.error}
          onOpen={setOpenId}
          emptyTitle="No tickets match those filters"
          emptyHint={board.search ? 'Try a shorter search term.' : 'Clear a filter to see more.'}
        />
        <Pagination meta={board.data.meta} onPage={board.setPage} disabled={board.loading} />
      </section>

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
    </Shell>
  );
}

function Metric({ label, value, note }) {
  return (
    <div className="metric">
      <span className="metric-value">{value}</span>
      <span className="metric-label">{label}</span>
      <span className="metric-note">{note}</span>
    </div>
  );
}

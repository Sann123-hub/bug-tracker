import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import IssueDetail from './IssueDetail.jsx';
import NewTicket from './NewTicket.jsx';
import Shell from './Shell.jsx';
import { FilterBar, TicketTable } from './TicketTable.jsx';
import useTickets from './useTickets.js';
import { Avatar, Pagination, PriorityTag, RoleBadge, timeAgo } from './ui.jsx';

export default function ManagerDashboard({ user, onLogout, onUserChange }) {
  const [stats, setStats] = useState(null);
  const [workload, setWorkload] = useState(null);
  const [users, setUsers] = useState([]);
  const [triage, setTriage] = useState([]);
  const [triageLoading, setTriageLoading] = useState(true);
  const [openId, setOpenId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState('');
  const [busyAssign, setBusyAssign] = useState('');

  const list = useTickets({}, { pageSize: 8 });

  const loadMeta = useCallback(async () => {
    try {
      const [s, w, u] = await Promise.all([api.stats(), api.workload(), api.users()]);
      setStats(s);
      setWorkload(w);
      setUsers(u);
    } catch {
      /* the list surfaces connection errors */
    }
  }, []);

  const loadTriage = useCallback(async () => {
    setTriageLoading(true);
    try {
      const d = await api.issues({ assignee: 'none', status: 'open', sort: 'priority', limit: 5 });
      setTriage(d.items);
    } catch {
      setTriage([]);
    } finally {
      setTriageLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMeta();
    loadTriage();
  }, [loadMeta, loadTriage]);

  const afterChange = useCallback(() => {
    list.refresh();
    loadMeta();
    loadTriage();
  }, [list, loadMeta, loadTriage]);

  async function assign(ticket, assigneeId) {
    if (!assigneeId) return;
    setBusyAssign(ticket._id);
    setNotice('');
    try {
      await api.updateIssue(ticket._id, { assignee: assigneeId });
      const person = users.find((u) => u.id === assigneeId);
      setNotice(`${ticket.key} assigned to ${person ? person.name : 'a teammate'}.`);
      afterChange();
    } catch (e) {
      setNotice(e.message);
    } finally {
      setBusyAssign('');
    }
  }

  const counts = stats?.byStatus;
  const maxLoad = Math.max(1, ...(workload?.people || []).map((p) => p.open));

  return (
    <Shell
      user={user}
      onLogout={onLogout}
      onUserChange={onUserChange}
      kicker="Manager view"
      title={`Issue desk`}
      subtitle={
        stats
          ? `${stats.total} tickets · ${stats.byStatus.open} open · ${stats.byStatus.in_review} awaiting review`
          : 'Loading the board…'
      }
      actions={
        <button className="btn primary" onClick={() => setCreating(true)}>
          + New ticket
        </button>
      }
      sections={[
        { id: 'overview', label: 'Today' },
        { id: 'triage', label: 'Triage queue', badge: stats?.unassigned ?? 0 },
        { id: 'team', label: 'Team load', badge: workload?.totalOpen ?? 0 },
        { id: 'tickets', label: 'All tickets', badge: stats?.total ?? 0 },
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

      <section id="overview" className="ledger" aria-label="Ticket totals">
        <Metric label="Open" value={counts ? counts.open : '–'} tone="open" note="Waiting for a first move" />
        <Metric label="In review" value={counts ? counts.in_review : '–'} tone="review" note="Work in progress" />
        <Metric label="Resolved" value={counts ? counts.resolved : '–'} tone="resolved" note="Closed tickets" />
        <Metric
          label="Unassigned"
          value={stats ? stats.unassigned : '–'}
          tone="urgent"
          note={stats ? `${stats.byPriority.urgent} urgent overall` : 'No owner yet'}
        />
      </section>

      <div className="split" id="triage">
        <section className="card">
          <header className="card-head">
            <div>
              <h2>Triage queue</h2>
              <p className="card-sub">Open tickets with nobody on them, most urgent first.</p>
            </div>
            {triage.length ? <span className="tag">{triage.length} waiting</span> : null}
          </header>

          {triageLoading ? (
            <p className="card-empty">Loading queue…</p>
          ) : triage.length === 0 ? (
            <p className="card-empty">Nothing unassigned — the whole open queue has an owner.</p>
          ) : (
            <ul className="queue">
              {triage.map((t) => (
                <li key={t._id} className="queue-row">
                  <button className="queue-main" onClick={() => setOpenId(t._id)}>
                    <span className="ref">{t.key}</span>
                    <span className="queue-title">{t.title}</span>
                    <span className="queue-meta">
                      <PriorityTag priority={t.priority} />
                      <span className="muted">· {timeAgo(t.createdAt)}</span>
                    </span>
                  </button>
                  <select
                    className="assign-select"
                    value=""
                    disabled={busyAssign === t._id}
                    onChange={(e) => assign(t, e.target.value)}
                    aria-label={`Assign ${t.key}`}
                  >
                    <option value="">{busyAssign === t._id ? 'Assigning…' : 'Assign to…'}</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card" id="team">
          <header className="card-head">
            <div>
              <h2>Team load</h2>
              <p className="card-sub">Open tickets per person, unassigned included.</p>
            </div>
          </header>

          {!workload ? (
            <p className="card-empty">Loading workload…</p>
          ) : (
            <ul className="load">
              <li className="load-row load-unassigned">
                <div className="load-head">
                  <span className="load-name">Unassigned</span>
                  <span className="load-count">{workload.unassigned.open}</span>
                </div>
                <div className="load-track">
                  <span
                    className="load-fill is-unassigned"
                    style={{ width: `${(workload.unassigned.open / maxLoad) * 100}%` }}
                  />
                </div>
              </li>
              {workload.people.map((p) => (
                <li key={p.id} className="load-row">
                  <div className="load-head">
                    <span className="load-person">
                      <Avatar name={p.name} size={20} />
                      <span className="load-name">{p.name}</span>
                      <RoleBadge role={p.role} />
                    </span>
                    <span className="load-count">{p.open}</span>
                  </div>
                  <div className="load-track">
                    <span className="load-fill" style={{ width: `${(p.open / maxLoad) * 100}%` }} />
                    {p.urgent ? <span className="load-urgent">{p.urgent} urgent</span> : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section id="tickets" className="card card-flat">
        <header className="card-head">
          <div>
            <h2>All tickets</h2>
            <p className="card-sub">Every ticket in the workspace, filtered in the database.</p>
          </div>
        </header>

        <FilterBar
          filters={list.filters}
          setFilter={list.setFilter}
          search={list.search}
          setSearch={list.setSearch}
          counts={counts}
        />

        <TicketTable
          items={list.data.items}
          loading={list.loading}
          error={list.error}
          onOpen={setOpenId}
          emptyTitle="No tickets match those filters"
          emptyHint={list.search ? 'Try a shorter search term.' : 'Clear a filter, or file a new ticket.'}
        />

        <Pagination meta={list.data.meta} onPage={list.setPage} disabled={list.loading} />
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

function Metric({ label, value, tone, note }) {
  return (
    <div className={`metric metric-${tone}`}>
      <span className="metric-value">{value}</span>
      <span className="metric-label">{label}</span>
      <span className="metric-note">{note}</span>
    </div>
  );
}

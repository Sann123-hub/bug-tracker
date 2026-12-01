import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import {
  Avatar,
  KIND,
  PRIORITY,
  PriorityTag,
  RoleBadge,
  Spinner,
  StatusBadge,
  STATUS,
  timeAgo,
} from './ui.jsx';

export default function IssueDetail({ id, user, users, onClose, onChanged, onDeleted }) {
  const [issue, setIssue] = useState(null);
  const [threads, setThreads] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState({ title: '', description: '' });

  const [commentText, setCommentText] = useState('');
  const [replyTo, setReplyTo] = useState(null);
  const [replyText, setReplyText] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const d = await api.issue(id);
      setIssue(d.issue);
      setThreads(d.comments);
      setDraft({ title: d.issue.title, description: d.issue.description || '' });
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Mirrors the server-side rules so the UI does not offer actions that 403.
  const canEdit =
    !!issue &&
    (user.role === 'manager' || issue.reporter?.id === user.id || issue.assignee?.id === user.id);
  const canDelete = !!issue && (user.role === 'manager' || issue.reporter?.id === user.id);
  const isManager = user.role === 'manager';

  async function run(fn) {
    setBusy(true);
    setError('');
    try {
      await fn();
      onChanged?.();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  const changeStatus = (status) =>
    run(async () => {
      const updated = await api.setStatus(issue._id, status);
      setIssue(updated);
    });

  const changePriority = (priority) =>
    run(async () => {
      const updated = await api.updateIssue(issue._id, { priority });
      setIssue(updated);
    });

  const changeAssignee = (assignee) =>
    run(async () => {
      const updated = await api.updateIssue(issue._id, { assignee: assignee || null });
      setIssue(updated);
    });

  const saveEdit = () =>
    run(async () => {
      const updated = await api.updateIssue(issue._id, draft);
      setIssue(updated);
      setEditing(false);
    });

  const remove = () => {
    if (!window.confirm('Delete this ticket and all of its comments?')) return;
    run(async () => {
      await api.deleteIssue(issue._id);
      onDeleted?.();
    });
  };

  const postComment = (parentId = null) =>
    run(async () => {
      const body = parentId ? replyText : commentText;
      await api.addComment({ issueId: issue._id, body, parentId });
      if (parentId) {
        setReplyTo(null);
        setReplyText('');
      } else {
        setCommentText('');
      }
      await load();
    });

  const removeComment = (commentId) => {
    if (!window.confirm('Delete this comment?')) return;
    run(async () => {
      await api.deleteComment(commentId);
      await load();
    });
  };

  return (
    <div className="overlay" onMouseDown={onClose} role="presentation">
      <aside className="drawer" role="dialog" aria-modal="true" aria-label="Ticket detail" onMouseDown={(e) => e.stopPropagation()}>
        <header className="drawer-head">
          <div className="drawer-head-main">
            <span className="key">{issue ? issue.key : 'Ticket'}</span>
            {issue ? <span className="kind">{KIND[issue.kind] || 'Bug'}</span> : null}
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close ticket">
            ✕
          </button>
        </header>

        {loading && !issue ? (
          <Spinner label="Loading ticket…" />
        ) : error && !issue ? (
          <div className="alert error">{error}</div>
        ) : issue ? (
          <div className="drawer-body">
            {error ? <div className="alert error">{error}</div> : null}

            {editing ? (
              <div className="form">
                <label className="field">
                  <span>Title</span>
                  <input
                    value={draft.title}
                    onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
                    maxLength={140}
                  />
                </label>
                <label className="field">
                  <span>Description</span>
                  <textarea
                    rows={6}
                    value={draft.description}
                    onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
                  />
                </label>
                <div className="row-actions">
                  <button className="btn ghost" onClick={() => setEditing(false)} disabled={busy}>
                    Cancel
                  </button>
                  <button className="btn primary" onClick={saveEdit} disabled={busy || !draft.title.trim()}>
                    Save changes
                  </button>
                </div>
              </div>
            ) : (
              <>
                <h1 className="drawer-title">{issue.title}</h1>
                <div className="badges">
                  <StatusBadge status={issue.status} />
                  <PriorityTag priority={issue.priority} />
                  {issue.labels?.map((l) => (
                    <span key={l} className="label">
                      {l}
                    </span>
                  ))}
                </div>
                <p className={`description${issue.description ? '' : ' muted'}`}>
                  {issue.description || 'No description was provided for this ticket.'}
                </p>
              </>
            )}

            <section className="panel">
              <h3>Details</h3>
              <div className="meta-grid">
                <label className="field">
                  <span>Status</span>
                  <select
                    value={issue.status}
                    onChange={(e) => changeStatus(e.target.value)}
                    disabled={busy || !canEdit}
                    title={canEdit ? 'Move this ticket' : 'Only the reporter, assignee or a manager can move it'}
                  >
                    {Object.entries(STATUS).map(([key, s]) => (
                      <option key={key} value={key}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Priority</span>
                  <select
                    value={issue.priority}
                    onChange={(e) => changePriority(e.target.value)}
                    disabled={busy || !canEdit}
                  >
                    {Object.entries(PRIORITY).map(([key, p]) => (
                      <option key={key} value={key}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Assignee {isManager ? '' : '(manager only)'}</span>
                  <select
                    value={issue.assignee?.id || ''}
                    onChange={(e) => changeAssignee(e.target.value)}
                    disabled={busy || !isManager}
                  >
                    <option value="">Unassigned</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="field">
                  <span>Reported by</span>
                  <div className="meta-person">
                    <Avatar name={issue.reporter?.name || 'Unknown'} size={24} />
                    <span>{issue.reporter?.name || 'Unknown'}</span>
                    <RoleBadge role={issue.reporter?.role || 'developer'} />
                  </div>
                </div>

                <div className="field">
                  <span>Opened</span>
                  <div className="meta-value">{timeAgo(issue.createdAt)}</div>
                </div>
                <div className="field">
                  <span>Last update</span>
                  <div className="meta-value">{timeAgo(issue.updatedAt)}</div>
                </div>
              </div>

              <div className="row-actions">
                {canEdit && !editing ? (
                  <button className="btn ghost" onClick={() => setEditing(true)} disabled={busy}>
                    Edit ticket
                  </button>
                ) : null}
                {canDelete ? (
                  <button className="btn danger" onClick={remove} disabled={busy}>
                    Delete
                  </button>
                ) : null}
              </div>
            </section>

            <section className="panel">
              <h3>
                Discussion <span className="muted">({issue.commentCount})</span>
              </h3>

              {threads.length === 0 ? (
                <p className="muted">No comments yet — start the thread below.</p>
              ) : (
                <div className="threads">
                  {threads.map((c) => (
                    <Comment
                      key={c._id}
                      comment={c}
                      user={user}
                      busy={busy}
                      replyTo={replyTo}
                      replyText={replyText}
                      setReplyText={setReplyText}
                      onReply={(cid) => {
                        setReplyTo(replyTo === cid ? null : cid);
                        setReplyText('');
                      }}
                      onPost={postComment}
                      onDelete={removeComment}
                    />
                  ))}
                </div>
              )}

              <div className="composer">
                <textarea
                  rows={3}
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="Add a comment for the team…"
                />
                <div className="composer-actions">
                  <span className="muted">Posting as {user.name}</span>
                  <button
                    className="btn primary"
                    onClick={() => postComment(null)}
                    disabled={busy || !commentText.trim()}
                  >
                    {busy ? 'Posting…' : 'Comment'}
                  </button>
                </div>
              </div>
            </section>
          </div>
        ) : null}
      </aside>
    </div>
  );
}

function Comment({ comment, user, busy, replyTo, replyText, setReplyText, onReply, onPost, onDelete }) {
  const canDeleteComment = user.role === 'manager' || comment.author?.id === user.id;
  const author = comment.author?.name || 'Removed user';
  const isReplying = replyTo === comment._id;

  return (
    <div className="comment">
      <Avatar name={author} size={30} />
      <div className="comment-main">
        <div className="comment-head">
          <strong>{author}</strong>
          <RoleBadge role={comment.author?.role || 'developer'} />
          <span className="muted">{timeAgo(comment.createdAt)}</span>
        </div>
        <p className="comment-body">{comment.body}</p>
        <div className="comment-actions">
          <button className="link-btn" onClick={() => onReply(comment._id)} disabled={busy}>
            {isReplying ? 'Cancel' : 'Reply'}
          </button>
          {canDeleteComment ? (
            <button className="link-btn danger" onClick={() => onDelete(comment._id)} disabled={busy}>
              Delete
            </button>
          ) : null}
        </div>

        {isReplying ? (
          <div className="reply-box">
            <textarea
              rows={2}
              value={replyText}
              onChange={(e) => setReplyText(e.target.value)}
              placeholder={`Reply to ${author}…`}
            />
            <button
              className="btn primary sm"
              onClick={() => onPost(comment._id)}
              disabled={busy || !replyText.trim()}
            >
              Reply
            </button>
          </div>
        ) : null}

        {comment.replies?.length ? (
          <div className="replies">
            {comment.replies.map((r) => (
              <Comment
                key={r._id}
                comment={r}
                user={user}
                busy={busy}
                replyTo={replyTo}
                replyText={replyText}
                setReplyText={setReplyText}
                onReply={onReply}
                onPost={onPost}
                onDelete={onDelete}
              />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import Auth from './Auth.jsx';
import Dashboard from './Dashboard.jsx';
import { api, getToken, setToken, tokenExpiresAt } from './api.js';
import { Spinner } from './ui.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [notice, setNotice] = useState('');
  const timer = useRef(null);

  const clearSession = useCallback((message) => {
    setToken(null);
    setUser(null);
    if (message) setNotice(message);
  }, []);

  // A stored token is only trusted after the API confirms it still works.
  useEffect(() => {
    if (!getToken()) {
      setChecking(false);
      return;
    }
    let cancelled = false;
    api
      .me()
      .then((u) => {
        if (!cancelled) setUser(u);
      })
      .catch(() => {
        if (!cancelled) {
          setToken(null);
          setNotice('Your session expired. Please sign in again.');
        }
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The API clears the token and raises this event whenever it answers 401, for
  // example after signing out in another tab.
  useEffect(() => {
    const onUnauthorized = () => clearSession('Your session ended. Please sign in again.');
    window.addEventListener('bt:unauthorized', onUnauthorized);
    return () => window.removeEventListener('bt:unauthorized', onUnauthorized);
  }, [clearSession]);

  // Sign out on the exact second the token expires instead of on the next click.
  useEffect(() => {
    if (!user) return undefined;
    const token = getToken();
    const expiresAt = token ? tokenExpiresAt(token) : 0;
    if (!expiresAt) return undefined;
    const ms = expiresAt - Date.now();
    if (ms <= 0) {
      clearSession('Your session expired. Please sign in again.');
      return undefined;
    }
    timer.current = setTimeout(() => clearSession('Your session expired. Please sign in again.'), ms);
    return () => clearTimeout(timer.current);
  }, [user, clearSession]);

  async function signOut() {
    // Revoke the token server-side as well; the UI signs out even if that fails.
    try {
      await api.logout();
    } catch {
      /* offline or already invalid */
    }
    clearSession('');
    setNotice('You have been signed out.');
  }

  function onAuth(signedIn) {
    setNotice('');
    setUser(signedIn);
  }

  if (checking) {
    return (
      <div className="boot">
        <Spinner label="Checking your session…" />
      </div>
    );
  }

  if (!user) return <Auth onAuth={onAuth} notice={notice} />;

  return (
    <Dashboard
      user={user}
      onLogout={signOut}
      onUserChange={(u) => setUser((prev) => ({ ...prev, ...u }))}
    />
  );
}

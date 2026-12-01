import { useEffect, useState } from 'react';
import Auth from './Auth.jsx';
import Dashboard from './Dashboard.jsx';
import { api, getToken, setToken } from './api.js';
import { Spinner } from './ui.jsx';

export default function App() {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(true);
  const [notice, setNotice] = useState('');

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
        setToken(null);
        if (!cancelled) setNotice('Your session expired. Please sign in again.');
      })
      .finally(() => {
        if (!cancelled) setChecking(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function signOut() {
    setToken(null);
    setUser(null);
    setNotice('');
  }

  if (checking) {
    return (
      <div className="boot">
        <Spinner label="Checking your session…" />
      </div>
    );
  }

  if (!user) return <Auth onAuth={setUser} notice={notice} />;

  return <Dashboard user={user} onLogout={signOut} />;
}

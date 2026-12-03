import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from './api.js';

// One hook per list on a dashboard: owns the filters, the debounced search, the
// page and the request state, so the views only render what it returns.
export default function useTickets(base = {}, { pageSize = 8 } = {}) {
  const baseKey = JSON.stringify(base);
  const baseParams = useMemo(() => JSON.parse(baseKey), [baseKey]);

  const [filters, setFilters] = useState({ status: '', priority: '', sort: 'newest', page: 1 });
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [data, setData] = useState({ items: [], meta: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tick, setTick] = useState(0);

  // Typing should not fire a request per keystroke.
  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setFilters((f) => ({ ...f, page: 1 }));
    }, 320);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError('');
    api
      .issues({ ...baseParams, ...filters, q: query, limit: pageSize })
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
  }, [baseParams, filters, query, pageSize, tick]);

  const refresh = useCallback(() => setTick((n) => n + 1), []);
  const setPage = useCallback((page) => setFilters((f) => ({ ...f, page })), []);
  const setFilter = useCallback((patch) => setFilters((f) => ({ ...f, ...patch, page: 1 })), []);

  return { filters, setFilters, setFilter, setPage, search, setSearch, data, loading, error, refresh };
}

// In-app notifications from /api/notifications (passport review results,
// passports released to the agent, …). Polls every 30 s while the tab is
// visible, and refreshes when the window regains focus.
import { useCallback, useEffect, useRef, useState } from 'react';
import { getNotifications, markNotificationsRead } from '../api';

const POLL_MS = 30_000;

/** onNew(items): unread notifications that arrived while the page was open. */
export default function useUserNotifications({ enabled = true, onNew } = {}) {
  const known = useRef(null); // ids already seen; null until the first load
  const onNewRef = useRef(onNew);
  useEffect(() => { onNewRef.current = onNew; });
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const r = await getNotifications();
      if (!alive.current) return;
      const list = Array.isArray(r?.data) ? r.data : [];
      const fresh = known.current ? list.filter((n) => !n.read_at && !known.current.has(n.id)) : [];
      known.current = new Set([...(known.current || []), ...list.map((n) => n.id)]);
      setItems(list);
      setUnread(Number(r?.unread) || 0);
      if (fresh.length) onNewRef.current?.(fresh);
    } catch { /* bell stays as it was; not worth an error toast */ }
    finally { if (alive.current) setLoaded(true); }
  }, [enabled]);

  useEffect(() => {
    alive.current = true;
    if (!enabled) return undefined;
    refresh();
    const tick = () => { if (document.visibilityState === 'visible') refresh(); };
    const id = setInterval(tick, POLL_MS);
    window.addEventListener('focus', tick);
    return () => { alive.current = false; clearInterval(id); window.removeEventListener('focus', tick); };
  }, [enabled, refresh]);

  const markAllRead = useCallback(async () => {
    if (!unread) return;
    const now = new Date().toISOString();
    setItems((list) => list.map((n) => (n.read_at ? n : { ...n, read_at: now })));
    setUnread(0);
    try { await markNotificationsRead(); } catch { refresh(); }
  }, [unread, refresh]);

  const markRead = useCallback(async (ids) => {
    if (!ids?.length) return;
    const now = new Date().toISOString();
    setItems((list) => list.map((n) => (ids.includes(n.id) && !n.read_at ? { ...n, read_at: now } : n)));
    setUnread((c) => Math.max(0, c - ids.length));
    try { await markNotificationsRead(ids); } catch { refresh(); }
  }, [refresh]);

  return { items, unread, loaded, refresh, markAllRead, markRead };
}

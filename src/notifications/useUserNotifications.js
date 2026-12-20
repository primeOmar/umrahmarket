// In-app notifications from /api/notifications (passport review results,
// passports released to the agent, …). Polls every 60 s while the tab is
// visible, and refreshes when the window regains focus.
import { useCallback, useEffect, useRef, useState } from 'react';
import { getNotifications, markNotificationsRead } from '../api';

const POLL_MS = 60_000;

export default function useUserNotifications({ enabled = true } = {}) {
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const alive = useRef(true);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    try {
      const r = await getNotifications();
      if (!alive.current) return;
      setItems(Array.isArray(r?.data) ? r.data : []);
      setUnread(Number(r?.unread) || 0);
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

  return { items, unread, loaded, refresh, markAllRead };
}

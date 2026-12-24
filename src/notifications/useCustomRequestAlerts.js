// The dashboard's notifications, with custom package requests handled on top:
// a pop-up when a request or reply arrives, a menu badge, and marking them
// read once the Custom Requests page is open.
import { useEffect, useMemo } from 'react';
import toast from 'react-hot-toast';
import useUserNotifications from './useUserNotifications';

export const isCustomRequestNote = (n) => /^custom_(request|offer)_/.test(String(n?.type || ''));
// The client's own "request sent" receipt: listed in the bell, no pop-up or badge.
const needsAttention = (n) => isCustomRequestNote(n) && n.type !== 'custom_request_sent';

const popUp = (items) => {
  const notes = items.filter(needsAttention);
  if (!notes.length) return;
  const text = notes.length === 1 ? notes[0].body || notes[0].title : `${notes.length} new updates on custom requests`;
  toast(text, { id: `custom-${notes[0].id}`, icon: '🔔', duration: 7000 });
};

export default function useCustomRequestAlerts({ pageOpen }) {
  const feed = useUserNotifications({ onNew: popUp });
  const { items, markRead } = feed;
  const waiting = useMemo(() => items.filter((n) => !n.read_at && needsAttention(n)).map((n) => n.id), [items]);
  useEffect(() => { if (pageOpen && waiting.length) markRead(waiting); }, [pageOpen, waiting, markRead]);
  return { ...feed, customUnread: waiting.length, latestCustomId: items.find(needsAttention)?.id ?? null };
}

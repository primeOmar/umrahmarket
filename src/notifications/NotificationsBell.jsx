// Dashboard bell for in-app notifications (user_notifications).
// <NotificationsBell feed={useUserNotifications()} onOpenItem={(n) => …} darkMode />: the bell + dropdown.
// <NotificationList items={…} />: just the list, to embed in another dropdown.
import React, { useEffect, useRef, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { AlertTriangle, Bell, CheckCircle, Clock, FileCheck2, Info, Send, Sparkles, XCircle } from 'lucide-react';

const ICONS = {
  passport_failed: [AlertTriangle, 'text-red-500 bg-red-50'],
  passport_rejected: [AlertTriangle, 'text-red-500 bg-red-50'],
  passport_awaiting: [Clock, 'text-amber-600 bg-amber-50'],
  passport_approved: [CheckCircle, 'text-emerald-600 bg-emerald-50'],
  waitlist_passport: [CheckCircle, 'text-emerald-600 bg-emerald-50'],
  waitlist_passport_again: [AlertTriangle, 'text-red-500 bg-red-50'],
  waitlist_open: [Sparkles, 'text-emerald-600 bg-emerald-50'],
  passport_released: [FileCheck2, 'text-blue-600 bg-blue-50'],
  custom_request_sent: [Send, 'text-emerald-600 bg-emerald-50'],
  custom_request_new: [Sparkles, 'text-amber-600 bg-amber-50'],
  custom_request_updated: [Sparkles, 'text-amber-600 bg-amber-50'],
  custom_offer_received: [Sparkles, 'text-emerald-600 bg-emerald-50'],
  custom_offer_unavailable: [XCircle, 'text-gray-500 bg-gray-100'],
  custom_offer_accepted: [CheckCircle, 'text-emerald-600 bg-emerald-50'],
  custom_offer_declined: [XCircle, 'text-red-500 bg-red-50'],
};

const ago = (d) => { try { return formatDistanceToNow(new Date(d), { addSuffix: true }); } catch { return ''; } };

export function NotificationList({ items, onOpenItem, darkMode = false, emptyText = 'No notifications yet' }) {
  if (!items.length) {
    return (
      <div className="p-8 text-center">
        <Bell className={`mx-auto mb-2 h-8 w-8 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`} />
        <p className="text-sm text-gray-400">{emptyText}</p>
      </div>
    );
  }
  return (
    <ul>
      {items.map((n) => {
        const [Icon, cls] = ICONS[n.type] || [Info, 'text-gray-500 bg-gray-100'];
        return (
          <li key={n.id}>
            <button type="button" onClick={() => onOpenItem?.(n)}
              className={`flex w-full items-start gap-3 border-b p-3.5 text-left transition-colors ${darkMode ? 'border-gray-700 hover:bg-gray-700/60' : 'border-gray-100 hover:bg-gray-50'} ${!n.read_at ? (darkMode ? 'bg-emerald-900/20' : 'bg-emerald-50/50') : ''}`}>
              <span className={`mt-0.5 flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full ${cls}`}><Icon className="h-4 w-4" /></span>
              <span className="min-w-0 flex-1">
                <span className="flex items-start justify-between gap-2">
                  <span className={`text-sm font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>{n.title}</span>
                  {!n.read_at && <span className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full bg-emerald-500" />}
                </span>
                {n.body && <span className={`mt-0.5 block text-xs leading-relaxed ${darkMode ? 'text-gray-300' : 'text-gray-600'}`}>{n.body}</span>}
                <span className="mt-1 block text-[11px] text-gray-400">{ago(n.created_at)}</span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

export default function NotificationsBell({ feed, darkMode = false, onOpenItem }) {
  const { items, unread, markAllRead } = feed;
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen((v) => !v)} aria-label={`Notifications${unread ? ` (${unread} unread)` : ''}`}
        className={`relative rounded-lg p-2 transition-colors ${darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-100'}`}>
        <Bell className={`h-5 w-5 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`} />
        {unread > 0 && (
          <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
      {open && (
        <div className={`fixed left-2 right-2 top-16 z-50 overflow-hidden rounded-xl border shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 ${darkMode ? 'border-gray-700 bg-gray-800' : 'border-gray-200 bg-white'}`}>
          <div className={`flex items-center justify-between border-b p-3.5 ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
            <h3 className={`font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Notifications</h3>
            {unread > 0 && <button type="button" onClick={markAllRead} className="text-xs font-medium text-emerald-600 hover:text-emerald-700">Mark all as read</button>}
          </div>
          <div className="max-h-[60vh] overflow-y-auto">
            <NotificationList items={items} darkMode={darkMode} onOpenItem={(n) => { setOpen(false); onOpenItem?.(n); }} />
          </div>
        </div>
      )}
    </div>
  );
}

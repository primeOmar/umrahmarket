// Superadmin → Custom Requests
// Every custom package request a client sends, with the client's name, email
// and phone (agents never see these), the full request, who it went to and
// every agent reply. New requests are also emailed to the superadmins.
// API: /api/superadmin/custom-requests (routes/customRequestsAdmin.routes.js)
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, BellRing, CheckCircle, ChevronDown, ChevronUp, ClipboardList, Copy, Eye, EyeOff, Inbox,
  Loader, Mail, MessageCircle, Phone, RefreshCw, Search, Users,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';
import { superadminFetch } from './superadminFetch';
import { offerPricing } from '../../utils/offerPricing';

const api = (path, options) => superadminFetch(`/superadmin/custom-requests${path}`, options);

const SEEN_KEY = 'sa_custom_requests_seen_at';

const isAfter = (d, t) => !!d && new Date(d).getTime() > t;
const newReplies = (r, t) => (r.responses || []).filter((x) => isAfter(x.respondedAt, t)).length;

/**
 * New requests and agent replies since this superadmin last opened the tab
 * (nav badge). A pop-up shows when one arrives while the dashboard is open.
 */
export function useNewCustomRequestCount(enabled = true) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    let checkedAt = null; // newest event already known; null until the first load
    const load = () => api('?status=open')
      .then((d) => {
        if (!alive) return;
        const seen = Number(localStorage.getItem(SEEN_KEY) || 0);
        const list = d.data || [];
        setCount(list.filter((r) => isAfter(r.createdAt, seen) || newReplies(r, seen)).length);
        if (checkedAt != null) {
          const requests = list.filter((r) => isAfter(r.createdAt, checkedAt));
          const replies = list.flatMap((r) => (r.responses || []).filter((x) => isAfter(x.respondedAt, checkedAt)).map((x) => ({ r, x })));
          if (requests.length) toast(requests.length === 1 ? `New custom request #${requests[0].ref}` : `${requests.length} new custom requests`, { icon: '🔔', duration: 7000 });
          if (replies.length) toast(replies.length === 1 ? `${replies[0].x.agentName || 'An agent'} replied to custom request #${replies[0].r.ref}` : `${replies.length} new agent replies to custom requests`, { icon: '🔔', duration: 7000 });
        }
        checkedAt = Math.max(checkedAt ?? 0, ...list.flatMap((r) => [r.createdAt, ...(r.responses || []).map((x) => x.respondedAt)]).filter(Boolean).map((t) => new Date(t).getTime()));
      })
      .catch(() => {});
    load();
    const id = setInterval(load, 60_000);
    const onSeen = () => setCount(0);
    window.addEventListener('sa-custom-requests-seen', onSeen);
    return () => { alive = false; clearInterval(id); window.removeEventListener('sa-custom-requests-seen', onSeen); };
  }, [enabled]);
  return count;
}

const FILTERS = [
  ['open', 'Open'],
  ['accepted', 'Accepted'],
  ['closed', 'Closed'],
  ['all', 'All'],
];

const STATUS_TONE = {
  open: 'bg-blue-100 text-blue-700',
  accepted: 'bg-emerald-100 text-emerald-700',
  closed: 'bg-gray-100 text-gray-600',
};

const ago = (d) => { try { return d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : ''; } catch { return ''; } };
const fullDate = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const waLink = (phone) => {
  const digits = String(phone || '').replace(/[^\d]/g, '');
  return digits.length >= 9 ? `https://wa.me/${digits}` : null;
};
const money = (n, cur = 'USD') => (n != null && Number.isFinite(Number(n)) ? `${cur} ${Number(n).toLocaleString('en-US')}` : null);

function copy(text, label) {
  if (!text) return;
  navigator.clipboard?.writeText(text).then(() => toast.success(`${label} copied`)).catch(() => {});
}

function ClientBlock({ client }) {
  const wa = waLink(client.phone);
  return (
    <div className="rounded-xl bg-gray-50 p-3">
      <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">
        Client {client.guest && <span className="ml-1 rounded bg-amber-100 px-1.5 py-0.5 normal-case text-amber-800">guest</span>}
      </p>
      <p className="font-semibold text-gray-900">{client.name || '—'}</p>
      <div className="mt-1 space-y-1 text-sm">
        {client.email ? (
          <div className="flex items-center gap-2">
            <Mail className="h-3.5 w-3.5 flex-shrink-0 text-gray-400" />
            <a href={`mailto:${client.email}`} className="truncate text-emerald-700 hover:underline">{client.email}</a>
            <button type="button" onClick={() => copy(client.email, 'Email')} className="rounded p-1 text-gray-400 hover:bg-gray-200" aria-label="Copy email"><Copy className="h-3 w-3" /></button>
          </div>
        ) : <p className="text-gray-400">No email</p>}
        {client.phone ? (
          <div className="flex flex-wrap items-center gap-2">
            <Phone className="h-3.5 w-3.5 flex-shrink-0 text-gray-400" />
            <a href={`tel:${client.phone}`} className="text-emerald-700 hover:underline">{client.phone}</a>
            <button type="button" onClick={() => copy(client.phone, 'Phone')} className="rounded p-1 text-gray-400 hover:bg-gray-200" aria-label="Copy phone"><Copy className="h-3 w-3" /></button>
            {wa && (
              <a href={wa} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-0.5 text-xs font-semibold text-white hover:bg-emerald-700">
                <MessageCircle className="h-3 w-3" /> WhatsApp
              </a>
            )}
          </div>
        ) : <p className="text-gray-400">No phone</p>}
      </div>
    </div>
  );
}

const ROUTE_LABEL = { makkah: 'Makkah only', makkah_madinah: 'Makkah & Madinah', makkah_madinah_jeddah: 'Makkah, Madinah & Jeddah' };
const hotel = (name, stars) => [name, stars && `${stars}★`].filter(Boolean).join(' ') || null;

/** Everything the agent put in the offer, as the client sees it. */
function OfferDetails({ x, details }) {
  const o = x.offer && typeof x.offer === 'object' ? x.offer : {};
  const cur = o.currency || 'USD';
  const pricing = offerPricing(details, { ...o, adult_price: o.adult_price ?? x.price });
  const rows = [
    ['Offer type', o.package_price ? `Offer price for this client (package price ${money(o.package_price.adult, cur)})`
      : o.private_package ? 'Custom package, private to this client' : x.packageId ? "Agent's own package at its price" : 'Custom package, not bookable yet'],
    ['Adult price', money(o.adult_price ?? x.price, cur)],
    ['Child price', money(o.child_price, cur)],
    ['Infant price', money(o.infant_price, cur)],
    ['Group total', pricing.total != null ? `${money(pricing.total, cur)} for ${pricing.travellers} traveller${pricing.travellers === 1 ? '' : 's'}` : null],
    ['Route', ROUTE_LABEL[o.route]],
    ['Dates', [o.departure_date, o.return_date].filter(Boolean).join(' → ')],
    ['Nights', o.nights],
    ...['makkah', 'madinah', 'jeddah'].map((c) => [`${c[0].toUpperCase()}${c.slice(1)} hotel`, [
      hotel(o[`${c}_hotel`], o[`${c}_stars`]) || ((o.unconfirmed_hotels || []).includes(c) ? 'To be confirmed' : null),
      o[`${c}_distance`], o[`${c}_check_in`] && `${o[`${c}_check_in`]} → ${o[`${c}_check_out`]}`].filter(Boolean).join(', ')]),
    ['Why no hotel', o.hotel_note],
    ['Highlights', o.highlights?.join(', ')],
    ['Included', o.inclusions?.join(', ')],
    ['Not included', o.exclusions?.join(', ')],
    ['Package', x.packageId ? x.packageName || 'Linked package' : null],
    ['Message', x.message],
  ].filter(([, v]) => v);
  return (
    <dl className="divide-y divide-gray-100 rounded-xl border border-gray-100 bg-white">
      {rows.map(([k, v]) => (
        <div key={k} className="flex gap-3 px-3 py-2 text-sm">
          <dt className="w-24 flex-shrink-0 text-gray-400">{k}</dt>
          <dd className="min-w-0 whitespace-pre-wrap break-words text-gray-800">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const WA_WORD = { failed: 'failed', undelivered: 'failed', read: 'read', delivered: 'delivered', sent: 'sent' };
const NO_WA = {
  guest: 'Guest without an account',
  no_phone: 'WhatsApp not sent: the client has no phone number',
  template: 'WhatsApp not sent: the reply template is not live',
  not_sent: 'No WhatsApp to the client on record',
  opted_out: 'WhatsApp not sent: the client turned off WhatsApp messages',
  unknown: 'WhatsApp status could not be loaded',
};

/** Has the client opened this offer, and did our WhatsApp about it reach them? */
function ClientReach({ x, requestId, onChanged }) {
  const [sending, setSending] = useState(false);
  const mail = x.clientEmail;
  const resend = async () => {
    setSending(true);
    try {
      const d = await api(`/${encodeURIComponent(requestId)}/offers/${encodeURIComponent(x.id)}/notify-client`, { method: 'POST' });
      if (d.whatsapp && d.email) toast.success(d.message); else toast(d.message);
      onChanged?.();
    } catch (e) { toast.error(e.message); } finally { setSending(false); }
  };
  const v = x.clientView;
  const w = x.clientWhatsapp;
  const word = w && (WA_WORD[w.status] || 'on its way');
  return (
    <div className="space-y-1 text-xs">
      {v?.state === 'viewed' && <p className="flex items-center gap-1.5 text-emerald-700" title={fullDate(v.at)}><Eye className="h-3.5 w-3.5 flex-shrink-0" />Client viewed the offer{v.at ? ` ${ago(v.at)}` : ''}</p>}
      {v?.state === 'earlier' && <p className="flex items-center gap-1.5 text-amber-700" title={fullDate(v.at)}><Eye className="h-3.5 w-3.5 flex-shrink-0" />Client last looked {ago(v.at)}, before the agent updated this offer</p>}
      {v?.state === 'not_viewed' && <p className="flex items-center gap-1.5 text-amber-700"><EyeOff className="h-3.5 w-3.5 flex-shrink-0" />Client has not viewed the offer yet</p>}
      {v?.state === 'unknown' && <p className="flex items-center gap-1.5 text-gray-500"><EyeOff className="h-3.5 w-3.5 flex-shrink-0" />View tracking is not set up yet</p>}
      {w && (w.status === 'none'
        ? <p className={`flex items-center gap-1.5 ${w.reason === 'no_phone' || w.reason === 'template' ? 'text-red-600' : 'text-gray-500'}`}><MessageCircle className="h-3.5 w-3.5 flex-shrink-0" />{NO_WA[w.reason] || NO_WA.unknown}</p>
        : (
          <p className={`flex items-center gap-1.5 ${WA_TONE[w.status] || 'text-gray-500'}`} title={fullDate(w.sentAt)}>
            <MessageCircle className="h-3.5 w-3.5 flex-shrink-0" />
            <span>WhatsApp to client {word}, {ago(w.sentAt)}{w.count > 1 ? ` (${w.count} sent)` : ''}{word === 'failed' && w.error ? `: ${w.error}` : ''}</span>
          </p>
        ))}
      {mail && (mail.error || mail.noEmail
        ? <p className="flex items-center gap-1.5 text-red-600"><Mail className="h-3.5 w-3.5 flex-shrink-0" />{mail.error ? `Email to client failed: ${mail.error}` : 'Email not sent: the client has no email address'}</p>
        : <p className={`flex items-center gap-1.5 ${mail.at ? 'text-emerald-700' : 'text-gray-500'}`} title={fullDate(mail.at)}><Mail className="h-3.5 w-3.5 flex-shrink-0" />{mail.at ? `Email sent to client ${ago(mail.at)}` : 'No email to the client on record'}</p>)}
      {!x.clientDecision && w?.reason !== 'guest' && (
        <button type="button" onClick={resend} disabled={sending}
          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50 disabled:opacity-50">
          {sending ? <Loader className="h-3 w-3 animate-spin" /> : <BellRing className="h-3 w-3" />} Send to client again (WhatsApp + email)
        </button>
      )}
    </div>
  );
}

const RECIPIENT_STATUS = {
  responded: ['Offer sent', 'bg-emerald-100 text-emerald-700'],
  declined: ['Declined', 'bg-gray-200 text-gray-600'],
  viewed: ['Viewed', 'bg-blue-100 text-blue-700'],
  new: ['Not opened', 'bg-amber-50 text-amber-700 ring-1 ring-amber-200'],
};
const RECIPIENT_FILTERS = [['all', 'All'], ['responded', 'Offer sent'], ['viewed', 'Viewed'], ['new', 'Not opened'], ['declined', 'Declined']];

const WA_TONE = {
  read: 'text-emerald-700', delivered: 'text-emerald-700', sent: 'text-gray-500', queued: 'text-gray-500',
  failed: 'text-red-600', undelivered: 'text-red-600',
};

/** Links the superadmin's own WhatsApp / phone / email to the agent, pre-filled with the request. */
function agentLinks(x, request) {
  const site = typeof window !== 'undefined' ? window.location.origin : 'https://www.umrahmarket.net';
  const link = `${site}/agent/dashboard?tab=custom&request=${encodeURIComponent(request.ref)}`;
  const summary = request.detailRows.filter(([k]) => ['Travel month', 'Travellers', 'Nights', 'Budget'].includes(k)).map(([, v]) => v).join(', ');
  const text = `Assalamu alaikum ${x.agentName}, this is UmrahMarket. A pilgrim's custom Umrah request #${request.ref}${summary ? ` (${summary})` : ''} is waiting for your offer. Log in to reply or attach one of your packages: ${link}`;
  return {
    wa: waLink(x.agentPhone) ? `${waLink(x.agentPhone)}?text=${encodeURIComponent(text)}` : null,
    tel: x.agentPhone ? `tel:${x.agentPhone}` : null,
    mail: x.agentEmail
      ? `mailto:${x.agentEmail}?subject=${encodeURIComponent(`Custom Umrah request #${request.ref} is waiting for your offer`)}&body=${encodeURIComponent(text)}`
      : null,
  };
}

function AgentRow({ x, request, onChanged }) {
  const [showOffer, setShowOffer] = useState(false);
  const reply = request.responses.find((o) => o.id === x.id && o.status === 'responded');
  const [sending, setSending] = useState(false);
  const [wa, setWa] = useState(x.whatsapp);
  const [label, tone] = RECIPIENT_STATUS[x.status] || RECIPIENT_STATUS.new;
  const when = x.respondedAt || x.viewedAt;
  const links = agentLinks(x, request);
  const icon = 'inline-flex h-7 w-7 items-center justify-center rounded-lg ring-1 ring-gray-200 hover:bg-gray-50';

  const sendWhatsApp = async () => {
    setSending(true);
    try {
      const d = await api(`/${encodeURIComponent(request.id)}/agents/${encodeURIComponent(x.id)}/whatsapp`, { method: 'POST' });
      toast.success(d.message || 'WhatsApp sent');
      setWa({ sentAt: new Date().toISOString(), status: 'sent', count: (wa?.count || 0) + 1 });
    } catch (e) { toast.error(e.message); } finally { setSending(false); }
  };

  return (
    <li className="px-3 py-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm text-gray-800">
            {x.agentName}{x.agentNumber ? <span className="ml-1 text-xs text-gray-400">#{x.agentNumber}</span> : null}
          </p>
          <p className="text-[11px] text-gray-400">
            {when ? `${x.respondedAt ? 'Replied' : 'Opened'} ${ago(when)} · ` : ''}
            {x.whatsappOptedOut ? <span className="text-amber-700">WhatsApp turned off</span>
              : !x.agentPhone ? <span>No phone number</span>
                : wa ? <span className={WA_TONE[wa.status] || 'text-gray-500'}>WhatsApp {wa.status === 'failed' || wa.status === 'undelivered' ? 'failed' : wa.status} {ago(wa.sentAt)}{wa.count > 1 ? ` (${wa.count}×)` : ''}</span>
                  : <span>No WhatsApp sent yet</span>}
          </p>
        </div>
        <div className="flex flex-shrink-0 items-center gap-1">
          {x.clientDecision === 'accepted' && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">Client accepted</span>}
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${tone}`}>{label}</span>
        </div>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        {reply && (
          <button type="button" onClick={() => setShowOffer((v) => !v)} aria-expanded={showOffer}
            className="inline-flex items-center gap-1 rounded-lg bg-gray-900 px-2 py-1 text-[11px] font-semibold text-white hover:bg-gray-700">
            <Eye className="h-3 w-3" /> {showOffer ? 'Hide offer' : 'View offer'}
          </button>
        )}
        {links.wa && (
          <a href={links.wa} target="_blank" rel="noopener noreferrer" title="Chat on WhatsApp (opens your WhatsApp with a message ready)"
            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700">
            <MessageCircle className="h-3 w-3" /> Chat on WhatsApp
          </a>
        )}
        {x.agentPhone && !x.whatsappOptedOut && (
          <button type="button" onClick={sendWhatsApp} disabled={sending} title="Send the official UmrahMarket WhatsApp with the request and a login link"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50 disabled:opacity-50">
            {sending ? <Loader className="h-3 w-3 animate-spin" /> : <BellRing className="h-3 w-3" />} {wa ? 'Send request again' : 'Send request'}
          </button>
        )}
        {links.tel && <a href={links.tel} className={icon} title={`Call ${x.agentPhone}`} aria-label="Call agent"><Phone className="h-3.5 w-3.5 text-gray-600" /></a>}
        {links.mail && <a href={links.mail} className={icon} title={`Email ${x.agentEmail}`} aria-label="Email agent"><Mail className="h-3.5 w-3.5 text-gray-600" /></a>}
      </div>
      {reply && showOffer && <div className="mt-2 space-y-2"><ClientReach x={reply} requestId={request.id} onChanged={onChanged} /><OfferDetails x={reply} details={request.details} /></div>}
    </li>
  );
}

// One agent's offer: price and client status up front, the full offer on demand.
function OfferCard({ x, details, requestId, onChanged }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="space-y-2 rounded-xl border border-gray-100 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold text-gray-900">
          {x.agentName}{x.agentNumber ? <span className="ml-1 text-xs font-normal text-gray-400">#{x.agentNumber}</span> : null}
          <span className="ml-1 text-xs font-normal text-gray-400" title={fullDate(x.respondedAt)}>{ago(x.respondedAt)}</span>
        </p>
        <div className="flex items-center gap-1.5">
          {x.clientDecision === 'accepted' && <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white">Client accepted</span>}
          {x.clientDecision === 'declined' && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] text-red-600">Client declined</span>}
          {x.price != null && <span className="text-sm font-semibold text-gray-900">{money(x.price, x.offer?.currency)} <span className="text-[11px] font-normal text-gray-400">/ adult</span></span>}
        </div>
      </div>
      <ClientReach x={x} requestId={requestId} onChanged={onChanged} />
      <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open}
        className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline">
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}{open ? 'Hide full offer' : 'See full offer'}
      </button>
      {open && <OfferDetails x={x} details={details} />}
    </li>
  );
}

// Every agent the request was sent to, with how far each one got.
function SentToList({ recipients = [], request, onChanged }) {
  const [show, setShow] = useState('all');
  const [q, setQ] = useState('');
  const counts = useMemo(() => recipients.reduce((m, x) => ({ ...m, [x.status]: (m[x.status] || 0) + 1 }), {}), [recipients]);
  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return recipients.filter((x) => (show === 'all' || x.status === show)
      && (!needle || `${x.agentName} ${x.agentNumber || ''}`.toLowerCase().includes(needle)));
  }, [recipients, show, q]);

  if (!recipients.length) return <p className="text-sm text-gray-500">No agents are recorded for this request.</p>;
  return (
    <div className="rounded-xl border border-gray-100">
      <div className="flex flex-col gap-2 border-b border-gray-100 p-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="-mx-0.5 flex gap-1 overflow-x-auto px-0.5">
          {RECIPIENT_FILTERS.map(([id, label]) => {
            const n = id === 'all' ? recipients.length : counts[id] || 0;
            if (id !== 'all' && !n) return null;
            return (
              <button key={id} type="button" onClick={() => setShow(id)}
                className={`flex-shrink-0 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ${show === id ? 'bg-emerald-600 text-white' : 'bg-gray-50 text-gray-600 hover:bg-gray-100'}`}>
                {label} <span className="opacity-70">{n}</span>
              </button>
            );
          })}
        </div>
        {recipients.length > 8 && (
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find agent…"
            className="w-full rounded-md border border-gray-200 px-2 py-1 text-xs focus:outline-none focus:ring-2 focus:ring-emerald-500 sm:w-40" />
        )}
      </div>
      <ul className="max-h-96 divide-y divide-gray-50 overflow-y-auto">
        {list.map((x) => <AgentRow key={x.id} x={x} request={request} onChanged={onChanged} />)}
        {!list.length && <li className="px-3 py-4 text-center text-xs text-gray-400">No agents match.</li>}
      </ul>
    </div>
  );
}

function RequestCard({ r, isNew, replies = 0, onChanged }) {
  const [open, setOpen] = useState(false);
  const [resending, setResending] = useState(false);
  const [showAgents, setShowAgents] = useState(false);

  const resend = async () => {
    setResending(true);
    try { const d = await api(`/${encodeURIComponent(r.id)}/resend-alert`, { method: 'POST' }); toast.success(d.message || 'Alert sent'); }
    catch (e) { toast.error(e.message); } finally { setResending(false); }
  };

  const offers = r.responses.filter((x) => x.status === 'responded');
  const headline = r.detailRows.filter(([k]) => ['Client from', 'Travel month', 'Travellers', 'Budget'].includes(k)).map(([, v]) => v).join(' · ');

  return (
    <li className={`rounded-2xl border bg-white p-4 ${isNew ? 'border-blue-300 ring-2 ring-blue-100' : 'border-gray-200'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">
            Request #{r.ref}
            {isNew && <span className="ml-2 rounded-full bg-blue-600 px-2 py-0.5 text-[10px] font-semibold text-white">NEW</span>}
            {replies > 0 && <span className="ml-2 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">{replies === 1 ? 'NEW REPLY' : `${replies} NEW REPLIES`}</span>}
          </p>
          <p className="text-xs text-gray-500" title={fullDate(r.createdAt)}>{ago(r.createdAt)} · {r.client.name || r.client.email || 'Client'}</p>
          {headline && <p className="mt-0.5 text-sm text-gray-700">{headline}</p>}
        </div>
        <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold capitalize ${STATUS_TONE[r.status] || STATUS_TONE.closed}`}>{r.status}</span>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <ClientBlock client={r.client} />
        <div className="rounded-xl bg-gray-50 p-3">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Agents</p>
          <p className="text-sm text-gray-800">
            <Users className="mr-1 inline h-3.5 w-3.5 text-gray-400" />
            {r.audience === 'all' ? 'All approved agents' : 'Selected agents'} ({r.stats.sentTo})
          </p>
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            {[['Viewed', r.stats.viewed], ['Offers', r.stats.responded], ['Declined', r.stats.declined]].map(([k, v]) => (
              <div key={k} className="rounded-lg bg-white py-1.5 ring-1 ring-gray-200">
                <p className="text-base font-bold text-gray-900">{v}</p>
                <p className="text-[11px] text-gray-500">{k}</p>
              </div>
            ))}
          </div>
          <button type="button" onClick={() => setShowAgents((v) => !v)}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:underline">
            {showAgents ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
            {showAgents ? 'Hide agents' : `See which agents (${r.stats.sentTo})`}
          </button>
        </div>
      </div>

      {showAgents && (
        <div className="mt-3">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Sent to</p>
          <SentToList recipients={r.recipients} request={r} onChanged={onChanged} />
        </div>
      )}

      {offers.length > 0 && (
        <div className="mt-3">
          <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">Offers</p>
          <ul className="space-y-2">{offers.map((x) => <OfferCard key={x.id} x={x} details={r.details} requestId={r.id} onChanged={onChanged} />)}</ul>
        </div>
      )}

      <button type="button" onClick={() => setOpen((o) => !o)} className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline">
        {open ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        {open ? 'Hide request details' : 'Show request details'}
      </button>

      {open && (
        <div className="mt-3 space-y-4">
          <div>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-gray-400">What the client wants</p>
            {r.detailRows.length ? (
              <dl className="divide-y divide-gray-100 rounded-xl border border-gray-100">
                {r.detailRows.map(([k, v]) => (
                  <div key={k} className="flex gap-3 px-3 py-2 text-sm">
                    <dt className="w-28 flex-shrink-0 text-gray-400">{k}</dt>
                    <dd className="min-w-0 whitespace-pre-wrap break-words text-gray-800">{v}</dd>
                  </div>
                ))}
              </dl>
            ) : <p className="text-sm text-gray-500">The client left the details open for agents to suggest.</p>}
          </div>

          <button type="button" onClick={resend} disabled={resending}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 disabled:opacity-50">
            {resending ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <BellRing className="h-3.5 w-3.5" />} Email this request to superadmins again
          </button>
        </div>
      )}
    </li>
  );
}

export default function CustomRequestsAdminTab() {
  const [filter, setFilter] = useState('open');
  const [data, setData] = useState({ counts: {}, data: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [query, setQuery] = useState('');
  // Requests newer than the last visit get a NEW tag; opening the tab marks them seen.
  const [seenAt] = useState(() => (typeof window === 'undefined' ? 0 : Number(localStorage.getItem(SEEN_KEY) || 0)));

  useEffect(() => {
    localStorage.setItem(SEEN_KEY, String(Date.now()));
    window.dispatchEvent(new Event('sa-custom-requests-seen'));
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await api(`?status=${filter}`);
      setData({ counts: d.counts || {}, data: d.data || [] });
    } catch (e) { setError(e); } finally { setLoading(false); }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return data.data;
    return data.data.filter((r) => [r.ref, r.client?.name, r.client?.email, r.client?.phone, ...r.detailRows.map(([, v]) => v), ...(r.recipients || []).map((x) => x.agentName)]
      .filter(Boolean).some((v) => String(v).toLowerCase().includes(q)));
  }, [data.data, query]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900"><ClipboardList className="h-5 w-5 text-emerald-600" />Custom Requests</h2>
          <p className="text-sm text-gray-500">Every custom package request with the client&apos;s contact details. Agents only see the request, never who sent it. New requests are emailed to superadmins automatically.</p>
        </div>
        <button type="button" onClick={load} className="rounded-lg p-2 hover:bg-gray-100" title="Refresh"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {FILTERS.map(([id, label]) => {
            const n = data.counts?.[id];
            return (
              <button key={id} type="button" onClick={() => setFilter(id)}
                className={`flex-shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${filter === id ? 'bg-emerald-600 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'}`}>
                {label}
                {n > 0 && <span className={`ml-1.5 rounded-full px-1.5 text-xs ${filter === id ? 'bg-white/25' : 'bg-gray-100 text-gray-700'}`}>{n}</span>}
              </button>
            );
          })}
        </div>
        <div className="relative sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search client, agent, ref, notes…"
            className="w-full rounded-lg border border-gray-200 py-1.5 pl-8 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        </div>
      </div>

      {error && (
        <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" /><p className="font-semibold">{error.message}</p>
        </div>
      )}

      {loading && !data.data.length ? (
        <div className="flex justify-center py-16"><Loader className="h-7 w-7 animate-spin text-emerald-600" /></div>
      ) : !error && shown.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center">
          {query ? <Search className="mx-auto mb-2 h-9 w-9 text-gray-300" /> : <Inbox className="mx-auto mb-2 h-9 w-9 text-gray-300" />}
          <p className="font-medium text-gray-700">{query ? 'No matches' : 'Nothing here'}</p>
          <p className="text-sm text-gray-400">{query ? 'Try another name, email or reference.' : filter === 'open' ? 'No open custom requests.' : 'No requests in this list.'}</p>
        </div>
      ) : (
        <>
          <p className="flex items-center gap-1 text-xs text-gray-400"><CheckCircle className="h-3.5 w-3.5" />{shown.length} request{shown.length === 1 ? '' : 's'}</p>
          <ul className="grid gap-3 xl:grid-cols-2">
            {shown.map((r) => <RequestCard key={r.id} r={r} onChanged={load} isNew={isAfter(r.createdAt, seenAt)} replies={newReplies(r, seenAt)} />)}
          </ul>
        </>
      )}
    </div>
  );
}

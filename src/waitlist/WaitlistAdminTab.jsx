// Superadmin → Umrah Waiting List: who is waiting, their budget and passports,
// and the button that tells everyone Umrah has reopened.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle, Eye, Loader, RefreshCw, Search, Send, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { superadminFetch } from '../components/superadmin/superadminFetch';
import { day, money, travellerLabel, whenLabel } from './waitlistApi';

const api = (path, body) => superadminFetch(`/superadmin/waitlist${path}`, body ? { method: 'POST', body: JSON.stringify(body) } : {});
const FILTERS = [['all', 'Everyone'], ['with_passport', 'Passport saved'], ['no_passport', 'No passport yet'], ['to_check', 'Passports to check'], ['not_told', 'Not told yet']];
const STATUS = {
  verified: ['Matches the photo', 'bg-emerald-50 text-emerald-700'],
  manual_review: ['Check by hand', 'bg-amber-100 text-amber-800'],
  rejected: ['New photo asked for', 'bg-red-50 text-red-700'],
};
const RESULT = { sent: 'sent', template: 'template not live', opted_out: 'opted out', no_email: 'no email address', failed: 'failed' };

function Passport({ p, label, onChanged }) {
  const [busy, setBusy] = useState(false);
  const [image, setImage] = useState(null);
  const act = async (fn) => { setBusy(true); try { await fn(); } catch (e) { toast.error(e.message); } finally { setBusy(false); } };
  const view = () => act(async () => setImage((await api(`/passports/${p.id}/image`)).url));
  const ok = () => act(async () => { await api(`/passports/${p.id}/ok`, {}); toast.success('Passport approved'); onChanged(); });
  const again = () => {
    const reason = window.prompt('What should the pilgrim fix? They will see this message.', 'The photo is not clear. Please take a new one with the whole page showing.');
    if (reason) act(async () => { await api(`/passports/${p.id}/ask-again`, { reason }); toast.success('The pilgrim has been asked for a new photo'); onChanged(); });
  };
  const [text, tone] = STATUS[p.status] || [p.status, 'bg-gray-100 text-gray-600'];
  const btn = 'inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50';
  return (
    <li className="py-2.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
        <span className="font-medium text-gray-900">{p.name}</span>
        <span className="text-xs text-gray-500">{label}</span>
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{text}</span>
        {p.renewSoon && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">Needs renewing</span>}
      </div>
      <p className="mt-0.5 text-xs text-gray-600">{p.passportNumber}, {p.nationality}, born {day(p.dateOfBirth)}, expires {day(p.passportExpiry)}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        <button type="button" onClick={view} disabled={busy} className={btn}><Eye className="h-3.5 w-3.5" /> View</button>
        {p.status === 'manual_review' && <button type="button" onClick={ok} disabled={busy} className={btn}><CheckCircle className="h-3.5 w-3.5 text-emerald-600" /> Details are right</button>}
        {p.status !== 'rejected' && <button type="button" onClick={again} disabled={busy} className={btn}>Ask for a new photo</button>}
      </div>
      {image && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3" onClick={() => setImage(null)}>
          <div className="w-full max-w-3xl rounded-2xl bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between"><p className="text-sm font-semibold">{p.name}, {p.passportNumber}</p><button type="button" onClick={() => setImage(null)} aria-label="Close" className="p-1.5"><X className="h-4 w-4" /></button></div>
            <img src={image} alt={`Passport of ${p.name}`} referrerPolicy="no-referrer" className="max-h-[75vh] w-full rounded-lg bg-gray-50 object-contain" />
            <p className="mt-2 text-xs text-gray-500">This view is recorded in the audit log.</p>
          </div>
        </div>
      )}
    </li>
  );
}

function Person({ row, onChanged }) {
  const [busy, setBusy] = useState(false);
  const r = row.reopenResult;
  const tell = async () => {
    if (!window.confirm(`Tell ${row.name} that Umrah has reopened${row.reopenedNotifiedAt ? ' again' : ''}?`)) return;
    setBusy(true);
    try {
      const { result } = await api(`/${row.id}/notify`, {});
      (result.ok ? toast.success : toast.error)(`WhatsApp: ${RESULT[result.whatsapp]}. Email: ${RESULT[result.email]}.`);
      onChanged();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <li className="rounded-2xl border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">{row.name}</p>
          <p className="break-words text-xs text-gray-500">{row.phone}{row.email ? `, ${row.email}` : ''}</p>
          {!row.accountConfirmed && <p className="mt-0.5 text-xs text-amber-700">Email not confirmed yet</p>}
        </div>
        <button type="button" onClick={tell} disabled={busy} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
          {busy ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />} {row.reopenedNotifiedAt ? 'Tell again' : 'Tell this person'}
        </button>
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm sm:grid-cols-4">
        {[['When', whenLabel(row.travelWhen)], ['Travellers', `${row.adults + row.children + row.infants} (${row.adults} adult${row.adults === 1 ? '' : 's'})`],
          ['Budget per adult', `${money(row.budgetAmount, row.budgetCurrency)}${row.budgetCurrency === 'KES' ? ` ($${Math.round(row.budgetUsd).toLocaleString('en-US')})` : ''}`],
          ['From', row.departureCity || 'Not given']].map(([k, v]) => <div key={k}><dt className="text-xs text-gray-500">{k}</dt><dd className="font-medium text-gray-800">{v}</dd></div>)}
      </dl>
      {row.notes && <p className="mt-2 rounded-lg bg-gray-50 p-2 text-sm text-gray-700">{row.notes}</p>}
      {row.passports.length ? <ul className="mt-2 divide-y divide-gray-100 border-t border-gray-100">{row.passports.map((p) => <Passport key={p.id} p={p} label={travellerLabel(row, p.travelerIndex)} onChanged={onChanged} />)}</ul>
        : <p className="mt-3 text-sm text-amber-700">No passport saved yet</p>}
      <p className="mt-2 text-xs text-gray-500">
        Joined {day(row.joinedAt)}. {row.reopenedNotifiedAt ? `Told ${day(row.reopenedNotifiedAt)}.` : 'Not told yet.'}
        {r && ` WhatsApp: ${RESULT[r.whatsapp] || r.whatsapp}. Email: ${RESULT[r.email] || r.email}. ${r.packages} package${r.packages === 1 ? '' : 's'}${r.packages && !r.in_budget ? ' (over budget)' : ''}.`}
      </p>
    </li>
  );
}

export default function WaitlistAdminTab() {
  const [filter, setFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [typed, setTyped] = useState('');
  const [search, setSearch] = useState('');
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState(null); // { sent, failed, remaining }
  const latest = useRef(0);

  const load = useCallback(async () => {
    const n = ++latest.current;
    try {
      const d = await api(`?${new URLSearchParams({ filter, page, search })}`);
      if (n === latest.current) { setData(d); setError(''); }
    } catch (e) { if (n === latest.current) setError(e.message); }
  }, [filter, page, search]);
  useEffect(() => { load(); }, [load]);

  const announce = async () => {
    const n = data.counts.not_told;
    const noWhatsApp = data.summary.whatsappReady.open ? '' : '\n\nThe WhatsApp template is not live yet, so they will only get an email.';
    if (!window.confirm(`Tell ${n} ${n === 1 ? 'person' : 'people'} that Umrah has reopened, with packages for their budget? This sends real messages and cannot be undone.${noWhatsApp}`)) return;
    let sent = 0; let failed = 0; let since = null;
    try {
      for (;;) {
        const r = await api('/announce', { since });
        since = r.since; sent += r.sent; failed += r.failed;
        setProgress({ sent, failed, remaining: r.remaining });
        if (!r.remaining) break;
      }
      (failed ? toast.error : toast.success)(`Told ${sent}.${failed ? ` ${failed} could not be reached; press the button again to retry them.` : ''}`, { duration: 8000 });
    } catch (e) { toast.error(`Stopped after ${sent}: ${e.message} Press the button again to continue; nobody is told twice.`, { duration: 10000 }); }
    setProgress(null);
    load();
  };

  const s = data?.summary;
  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-gray-900">Umrah Waiting List</h2>
          <p className="text-sm text-gray-500">Pilgrims waiting for Umrah to reopen. Agents cannot see this list.</p>
        </div>
        <button type="button" onClick={load} aria-label="Refresh" className="rounded-lg p-2 hover:bg-gray-100"><RefreshCw className="h-4 w-4" /></button>
      </div>
      {error && <p role="alert" className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><AlertTriangle className="h-4 w-4 flex-shrink-0" /> {error}</p>}
      {!data ? !error && <div className="flex justify-center py-16"><Loader className="h-7 w-7 animate-spin text-emerald-600" /></div> : (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[['People waiting', s.people], ['Travellers', s.travellers], ['Passports saved', s.passports], ['Typical budget', s.medianBudgetUsd == null ? 'None yet' : `$${Math.round(s.medianBudgetUsd).toLocaleString('en-US')}`]].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-gray-200 bg-white p-3"><dt className="text-xs text-gray-500">{k}</dt><dd className="text-xl font-bold text-gray-900">{v}</dd></div>
            ))}
          </dl>
          {s.months.length > 0 && <p className="text-sm text-gray-600">Most wanted: {s.months.map((m) => `${whenLabel(m.when)} (${m.people})`).join(', ')}</p>}

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <p className="font-semibold text-emerald-900">When Umrah reopens</p>
            <p className="mt-1 text-sm text-emerald-900/80">Sends each person a WhatsApp and an email with up to 3 active packages for their budget. Ask agents to upload their packages first.</p>
            {!s.whatsappReady.open && <p className="mt-2 text-sm text-amber-800">The <code>waitlist_umrah_open</code> WhatsApp template is not live. Create it in WhatsApp, Message templates, so it is approved in time.</p>}
            {s.whatsappReady.links === false && <p className="mt-2 text-sm text-amber-800">Get the <code>waitlist_activate</code> and <code>waitlist_open_link</code> WhatsApp templates approved. Until then, the WhatsApp button does not activate accounts; the email link does.</p>}
            {s.whatsappReady.codes === false && <p className="mt-2 text-sm text-amber-800">WhatsApp codes are off, so numbers are not proven and get no sign-in link. Set <code>TWILIO_VERIFY_SERVICE_SID</code> on Render.</p>}
            {!s.whatsappReady.received && <p className="mt-2 text-sm text-amber-800">The <code>waitlist_passport_received</code> WhatsApp template is not live, so new passports are confirmed by email only.</p>}
            <button type="button" onClick={announce} disabled={!!progress || !data.counts.not_told}
              className="mt-3 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
              {progress ? <Loader className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              {progress ? `Told ${progress.sent}, ${progress.remaining} left. Keep this page open.` : data.counts.not_told ? `Umrah has reopened: tell ${data.counts.not_told}` : 'Everyone has been told'}
            </button>
          </div>

          <form onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(typed); }} className="flex gap-2">
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Name, email or phone" aria-label="Search the waiting list" className="w-full min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm sm:max-w-xs" />
            <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-sm"><Search className="h-4 w-4" /> Search</button>
          </form>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {FILTERS.map(([id, l]) => (
              <button key={id} type="button" onClick={() => { setFilter(id); setPage(1); }} aria-pressed={filter === id}
                className={`flex-shrink-0 rounded-lg px-3 py-1.5 text-sm font-medium ${filter === id ? 'bg-emerald-600 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200'}`}>{l} ({data.counts[id]})</button>
            ))}
          </div>
          {data.data.length ? <ul className="grid gap-3 xl:grid-cols-2">{data.data.map((row) => <Person key={row.id} row={row} onChanged={load} />)}</ul>
            : <p className="rounded-2xl border border-gray-200 bg-white p-10 text-center text-sm text-gray-500">Nobody here{search ? ' matches that search' : ' yet'}.</p>}
          {data.pages > 1 && (
            <div className="flex items-center justify-center gap-3 text-sm">
              <button type="button" disabled={data.page <= 1} onClick={() => setPage(data.page - 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Previous</button>
              Page {data.page} of {data.pages}
              <button type="button" disabled={data.page >= data.pages} onClick={() => setPage(data.page + 1)} className="rounded-lg border px-3 py-1.5 disabled:opacity-40">Next</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

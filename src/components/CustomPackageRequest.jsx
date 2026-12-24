import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Loader2, Send, Users, X, Search, Pencil, Eye } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  getInquiryAgents, createCustomRequest, getMyCustomRequests, updateCustomRequest, decideOffer,
} from './agent/packages/services/inquiriesApi';
import CustomOfferCard from './CustomOfferCard';
import { getPackageById } from './agent/packages/services/packagesApi';
import { countryFlag, passportName } from '../utils/packageNationality';
import { PASSPORT_COUNTRIES, passportFromPhone } from '../utils/quoteRequest';

const GROUPS = [
  { v: 'family', l: 'Family' }, { v: 'friends', l: 'Friends' }, { v: 'couple', l: 'Couple' },
  { v: 'solo', l: 'Solo' }, { v: 'group', l: 'Larger group' }, { v: 'other', l: 'Other' },
];
const ROUTES = [
  { v: '', l: 'Not sure yet' }, { v: 'makkah', l: 'Makkah only' },
  { v: 'makkah_madinah', l: 'Makkah & Madinah' }, { v: 'makkah_madinah_jeddah', l: 'Makkah, Madinah & Jeddah' },
];

const nextMonths = () => {
  const out = []; const now = new Date();
  for (let i = 0; i < 18; i++) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
    out.push({
      v: `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`,
      l: d.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    });
  }
  return out;
};

const EMPTY_FORM = {
  travel_month: '', flexible_dates: false, adults: 2, children: 0, infants: 0, group_type: 'family',
  route: '', nights: '', makkah_stars: '', madinah_stars: '', hotel_preference: '',
  budget: '', budget_currency: 'USD', budget_per_person: true, notes: '', passport_country: '', about_package: null,
};

// A saved request back into form fields. Anything the client left out is blank,
// not the default of a new form. A travel month that has passed is cleared.
const toForm = (d = {}, months = []) => ({
  ...EMPTY_FORM, adults: '', group_type: 'other', ...d,
  travel_month: months.some((m) => m.v === d.travel_month) ? d.travel_month : '',
});

const summarise = (d = {}) => [
  d.travel_month && new Date(`${d.travel_month}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
  d.adults != null && `${d.adults} adult${d.adults === 1 ? '' : 's'}${d.children ? `, ${d.children} child${d.children === 1 ? '' : 'ren'}` : ''}${d.infants ? `, ${d.infants} infant${d.infants === 1 ? '' : 's'}` : ''}`,
  d.group_type && GROUPS.find((g) => g.v === d.group_type)?.l,
  PASSPORT_COUNTRIES.includes(d.passport_country) && `${passportName(d.passport_country)} passport`,
  d.nights && `${d.nights} nights`,
  d.route && ROUTES.find((r) => r.v === d.route)?.l,
].filter(Boolean).join(' · ') || 'Fully flexible request';

const bookingQueryFromRequest = (requestId, packageId, details = {}) => {
  const adults = Number(details.adults);
  const children = Number(details.children);
  const infants = Number(details.infants);
  const safe = (n, fallback = 0) => (Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback);
  const params = new URLSearchParams({
    tab: 'custom',
    request: requestId,
    bookPackage: packageId,
    adults: String(Math.max(1, safe(adults, 1))),
    children: String(safe(children)),
    minor_children: '0',
    infants: String(safe(infants)),
  });
  return `/client/dashboard?${params.toString()}`;
};

// latestReplyId changes when an agent's reply arrives: the list reloads by itself.
const CustomPackageRequest = ({ darkMode, user, latestReplyId = null, bookedPackageIds = [], onSent }) => {
  const card = darkMode ? 'bg-gray-900 border-gray-800 text-gray-100' : 'bg-white border-gray-100 text-gray-900';
  const input = `w-full px-3 py-2 rounded-lg text-sm border focus:outline-none focus:ring-2 focus:ring-emerald-500 ${darkMode ? 'bg-gray-800 border-gray-700 text-white' : 'bg-white border-gray-200'}`;
  const muted = darkMode ? 'text-gray-400' : 'text-gray-500';

  // Suggested from the client's phone number; they can change it.
  const guess = passportFromPhone(user?.phone);
  const [form, setForm] = useState({ ...EMPTY_FORM, passport_country: guess });
  const [audience, setAudience] = useState('all');
  const [agents, setAgents] = useState([]);
  const [picked, setPicked] = useState([]);
  const [agentQuery, setAgentQuery] = useState('');
  const [mine, setMine] = useState([]);
  const [listState, setListState] = useState('loading'); // loading | ready | error
  const [editingId, setEditingId] = useState(null);
  const topRef = useRef(null);
  const navigate = useNavigate();
  const { search, pathname } = useLocation();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }
  const months = useMemo(() => nextMonths(), []);

  const set = (k) => (e) => setForm((p) => ({ ...p, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));

  const loadMine = useCallback(async () => {
    try {
      const { requests = [] } = await getMyCustomRequests();
      setMine(requests); setListState('ready');
      return requests;
    } catch { setListState((s) => (s === 'ready' ? s : 'error')); return null; }
  }, []);

  useEffect(() => { loadMine(); }, [loadMine, latestReplyId]);
  useEffect(() => {
    if (audience === 'selected' && agents.length === 0) {
      getInquiryAgents().then((r) => setAgents(r.agents ?? [])).catch(() => setMsg({ ok: false, text: 'Could not load agents.' }));
    }
  }, [audience, agents.length]);

  // The phone number can arrive after the page has opened.
  useEffect(() => { if (guess) setForm((p) => (p.passport_country ? p : { ...p, passport_country: guess })); }, [guess]);

  const shownAgents = agents.filter((a) => a.name.toLowerCase().includes(agentQuery.toLowerCase()));

  // One open request at a time: while there is one, the form only edits it.
  const hasOpen = mine.some((r) => r.status === 'open');
  const editing = mine.find((r) => r.id === editingId && r.status === 'open') ?? null;
  const alreadySent = editing?.recipient_ids ?? [];
  const showForm = listState === 'ready' && (!hasOpen || !!editing);

  const resetForm = () => { setEditingId(null); setForm({ ...EMPTY_FORM, passport_country: guess }); setAudience('all'); setPicked([]); };
  const startEdit = (r) => {
    const f = toForm(r.details, months);
    setForm({ ...f, passport_country: f.passport_country || guess }); setAudience(r.audience); setPicked([]); setMsg(null); setEditingId(r.id);
    topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // ?quote=<package>&passport=TZ: the form opens for that package. A client
  // who already has an open request adds the package to it.
  const quoteDone = useRef('');
  useEffect(() => {
    const params = new URLSearchParams(search);
    const id = params.get('quote');
    if (!id || listState !== 'ready' || quoteDone.current === id) return;
    quoteDone.current = id;
    const passport = params.get('passport');
    navigate(`${pathname}?tab=custom`, { replace: true });
    getPackageById(id).then((res) => {
      const p = res?.package;
      if (!p) throw new Error('not found');
      const about = { about_package: { id: p.id, name: p.name } };
      if (PASSPORT_COUNTRIES.includes(passport)) about.passport_country = passport;
      const open = mine.find((r) => r.status === 'open');
      if (open) {
        startEdit(open);
        setForm((f) => ({ ...f, ...about }));
        return;
      }
      const month = String(p.available_from ?? '').slice(0, 7);
      setForm((f) => ({
        ...f, ...about,
        travel_month: months.some((m) => m.v === month) ? month : '',
        nights: p.duration ?? '',
        route: ROUTES.some((r) => r.v === p.location) ? p.location : '',
      }));
      setAudience('selected');
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }).catch(() => { quoteDone.current = ''; setMsg({ ok: false, text: 'That package could not be loaded. You can still describe your trip below.' }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, listState]);

  const submit = async () => {
    if (!editing && !form.about_package && audience === 'selected' && picked.length === 0) return setMsg({ ok: false, text: 'Select at least one agent.' });
    setBusy(true); setMsg(null);
    try {
      const num = (v) => (v === '' ? undefined : Number(v));
      const payload = {
        audience, agent_ids: audience === 'selected' ? picked : undefined,
        details: {
          ...form, adults: num(form.adults), children: num(form.children), infants: num(form.infants),
          nights: num(form.nights), makkah_stars: num(form.makkah_stars), madinah_stars: num(form.madinah_stars),
          budget: num(form.budget), travel_month: form.travel_month || undefined, route: form.route || undefined,
        },
      };
      const res = editing ? await updateCustomRequest(editing.id, payload) : await createCustomRequest(payload);
      const count = `${res.notified_agents} ${editing ? 'more ' : ''}agent${res.notified_agents === 1 ? '' : 's'}`;
      const text = !editing ? `Sent to ${count}. Their offers will appear below.`
        : res.changed === false ? 'Nothing was changed.'
          : `Your request is updated. Agents now see the new details.${res.notified_agents ? ` Also sent to ${count}.` : ''}`;
      await loadMine();
      resetForm();
      setMsg({ ok: true, text });
      if (!editing) onSent?.();
    } catch (e) {
      // Sent from another tab or phone, or finished while editing: show the current state.
      if (e?.response?.status === 409) {
        const list = await loadMine();
        const open = list?.find((r) => r.id === e.response.data?.request_id);
        if (open) startEdit(open); else if (editing) resetForm();
      }
      setMsg({ ok: false, text: e?.response?.data?.message || e.message || 'Could not send your request.' });
    } finally { setBusy(false); }
  };

  const decide = async (reqId, rcpId, decision) => {
    setMsg(null);
    let ok = true;
    try {
      await decideOffer(reqId, rcpId, decision);
      if (decision === 'accept') resetForm();
    } catch (e) {
      ok = false;
      setMsg({ ok: false, text: e?.response?.data?.message || 'Could not save your response.' });
      topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    await loadMine();
    return ok;
  };

  // Booking accepts the offer (its price can no longer change), then opens the
  // booking steps: passports, travellers, payment.
  const book = async (r, o) => {
    if (o.client_decision !== 'accepted' && !(await decide(r.id, o.id, 'accept'))) return;
    if (o.package_id) navigate(bookingQueryFromRequest(r.id, o.package_id, r.details));
  };

  return (
    <div ref={topRef} className="space-y-6 scroll-mt-24">
      <div className="rounded-2xl p-5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white">
        <div className="flex items-center space-x-2 mb-1"><Sparkles className="h-5 w-5" /><h2 className="text-xl font-bold">Request a custom package</h2></div>
        <p className="text-sm text-white/90">
          Can't find the right package? Tell agents what you want — for family, friends or just yourself. Every field is optional.
          Your name and contact details are never shared; agents reply here in your dashboard.
        </p>
      </div>

      {listState === 'loading' && <div className="py-10 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto text-gray-400" /></div>}
      {listState === 'error' && (
        <div className={`rounded-2xl border p-5 text-sm flex flex-wrap items-center justify-between gap-3 ${card}`}>
          <span>We could not load your custom requests.</span>
          <button type="button" onClick={() => { setListState('loading'); loadMine(); }} className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700">Try again</button>
        </div>
      )}
      {msg && !showForm && <p role="status" className={`text-sm rounded-lg p-3 ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>{msg.text}</p>}

      {showForm && (
      <div className={`rounded-2xl border p-5 space-y-5 ${card}`}>
        {editing && (
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-base font-bold">Edit request #{editing.ref}</p>
              <p className={`text-xs ${muted}`}>You can have one open request at a time. Agents see your changes straight away, and offers you already have stay.</p>
            </div>
            <button type="button" onClick={() => { resetForm(); setMsg(null); }} className={`text-xs flex items-center gap-1 ${muted} hover:text-red-600`}><X className="h-3 w-3" />Cancel</button>
          </div>
        )}
        {form.about_package && (
          <div className={`flex items-start justify-between gap-3 rounded-xl border p-3 ${darkMode ? 'border-emerald-800 bg-emerald-950/40' : 'border-emerald-200 bg-emerald-50'}`}>
            <div className="min-w-0 text-sm">
              <p className="font-semibold">Quote for: {form.about_package.name}</p>
              <p className={`text-xs ${muted}`}>Its agent gets your request and replies with a price for your passport.{editing ? ' Press Save changes to add it to your open request.' : ''}</p>
            </div>
            <button type="button" onClick={() => setForm((p) => ({ ...p, about_package: null }))} aria-label="Remove this package" className={`flex-shrink-0 ${muted} hover:text-red-600`}><X className="h-4 w-4" /></button>
          </div>
        )}
        <label className="block sm:max-w-sm"><span className={`text-xs ${muted}`}>Passport you will travel with</span>
          <select className={input} aria-label="Passport" value={form.passport_country} onChange={set('passport_country')}>
            <option value="">Choose your passport</option>
            {PASSPORT_COUNTRIES.map((c) => <option key={c} value={c}>{countryFlag(c)} {passportName(c)}</option>)}
            <option value="OTHER">Another country</option>
          </select>
          <span className={`block mt-1 text-xs ${muted}`}>{guess && guess === form.passport_country ? 'Suggested from your phone number. Change it if it is wrong. ' : ''}Agents see this so they can quote the right price. If your group has different passports, say so in the notes.</span>
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="block"><span className={`text-xs ${muted}`}>Travel month</span>
            <select className={input} value={form.travel_month} onChange={set('travel_month')}>
              <option value="">Any / not decided</option>
              {months.map((m) => <option key={m.v} value={m.v}>{m.l}</option>)}
            </select>
          </label>
          <label className="block"><span className={`text-xs ${muted}`}>Travelling as</span>
            <select className={input} value={form.group_type} onChange={set('group_type')}>
              {GROUPS.map((g) => <option key={g.v} value={g.v}>{g.l}</option>)}
            </select>
          </label>
          <label className="flex items-end space-x-2 pb-2 text-sm">
            <input type="checkbox" checked={form.flexible_dates} onChange={set('flexible_dates')} /><span>My dates are flexible</span>
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3">
          {[['adults', 'Adults (12+)'], ['children', 'Children (2-11)'], ['infants', 'Infants (<2)']].map(([k, l]) => (
            <label key={k} className="block"><span className={`text-xs ${muted}`}>{l}</span>
              <input type="number" min="0" max="100" className={input} value={form[k]} onChange={set(k)} /></label>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <label className="block sm:col-span-2"><span className={`text-xs ${muted}`}>Route</span>
            <select className={input} value={form.route} onChange={set('route')}>{ROUTES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}</select></label>
          <label className="block"><span className={`text-xs ${muted}`}>Nights</span>
            <input type="number" min="1" max="60" className={input} placeholder="e.g. 10" value={form.nights} onChange={set('nights')} /></label>
          <label className="block"><span className={`text-xs ${muted}`}>Hotel stars (Makkah)</span>
            <select className={input} value={form.makkah_stars} onChange={set('makkah_stars')}>
              <option value="">Any</option>{[5, 4, 3].map((n) => <option key={n} value={n}>{n}★</option>)}</select></label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block"><span className={`text-xs ${muted}`}>Hotel wishes (e.g. walking distance to Haram)</span>
            <input className={input} maxLength={150} value={form.hotel_preference} onChange={set('hotel_preference')} /></label>
          <div className="grid grid-cols-3 gap-2">
            <label className="block col-span-2"><span className={`text-xs ${muted}`}>Budget</span>
              <input type="number" min="0" className={input} value={form.budget} onChange={set('budget')} /></label>
            <label className="block"><span className={`text-xs ${muted}`}>&nbsp;</span>
              <select className={input} value={form.budget_currency} onChange={set('budget_currency')}><option>USD</option><option>KES</option></select></label>
          </div>
        </div>

        <label className="block"><span className={`text-xs ${muted}`}>Anything else? (elderly relatives, wheelchair, private transport, special occasion…)</span>
          <textarea rows={3} maxLength={1500} className={input} value={form.notes} onChange={set('notes')}
            placeholder="Please don't include phone numbers or emails — they're removed automatically." /></label>

        <div className="space-y-2">
          <p className="text-sm font-semibold">Who should receive this?</p>
          {editing?.audience === 'all' ? <p className={`text-sm ${muted}`}>All agents</p> : (
          <div className="flex flex-wrap gap-2">
            {[['all', 'All agents'], ['selected', form.about_package ? "This package's agent" : 'Choose specific agents']].map(([v, l]) => (
              <button key={v} type="button" onClick={() => setAudience(v)}
                className={`px-4 py-2 rounded-lg text-sm border ${audience === v ? 'bg-emerald-600 text-white border-emerald-600' : darkMode ? 'border-gray-700' : 'border-gray-200'}`}>{l}</button>
            ))}
          </div>
          )}
          {audience === 'selected' && (
            <div className={`border rounded-xl p-3 space-y-2 ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
              <div className="relative"><Search className="h-4 w-4 absolute left-3 top-2.5 text-gray-400" />
                <input className={`${input} pl-9`} placeholder="Search agents" value={agentQuery} onChange={(e) => setAgentQuery(e.target.value)} /></div>
              <div className="max-h-48 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1">
                {shownAgents.map((a) => (
                  <label key={a.id} className="flex items-center space-x-2 text-sm px-2 py-1.5 rounded hover:bg-emerald-50/50 cursor-pointer">
                    <input type="checkbox" checked={picked.includes(a.id) || alreadySent.includes(a.id)} disabled={alreadySent.includes(a.id)}
                      onChange={() => setPicked((p) => (p.includes(a.id) ? p.filter((x) => x !== a.id) : [...p, a.id]))} />
                    <span className="truncate">{a.name}</span>
                  </label>
                ))}
                {agents.length === 0 && <p className={`text-xs ${muted}`}>Loading agents…</p>}
              </div>
              {form.about_package && <p className={`text-xs ${muted}`}>The agent of {form.about_package.name} always gets your request. Tick others to ask them too.</p>}
              <p className={`text-xs ${muted}`}>{editing ? `Already sent to ${alreadySent.length} · ${picked.length} more selected` : `${picked.length} selected`}</p>
            </div>
          )}
        </div>

        {msg && <p className={`text-sm rounded-lg p-3 ${msg.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-600'}`}>{msg.text}</p>}

        <button onClick={submit} disabled={busy}
          className="flex items-center space-x-2 px-6 py-2.5 bg-emerald-600 text-white rounded-xl font-medium hover:bg-emerald-700 disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span>{editing ? 'Save changes' : 'Send request'}</span>
        </button>
      </div>
      )}

      {mine.length > 0 && (
        <div className="space-y-3">
          <h3 className="text-lg font-bold">My requests</h3>
          {mine.map((r) => (
            <div key={r.id} className={`rounded-2xl border p-4 space-y-3 ${card}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold">Request #{r.ref} <span className={`font-normal ${muted}`}>· {new Date(r.created_at).toLocaleDateString()}{r.edited_at ? ` · edited ${new Date(r.edited_at).toLocaleDateString()}` : ''}</span></p>
                  <p className={`text-xs ${muted}`}>{summarise(r.details)}</p>
                  {r.details?.about_package && <p className={`text-xs ${muted}`}>Quote for: {r.details.about_package.name}</p>}
                  <p className={`text-xs mt-1 ${muted}`}><Users className="h-3 w-3 inline mr-1" />Sent to {r.sent_to} · viewed by {r.viewed_by} · {r.responses.length} offer{r.responses.length === 1 ? '' : 's'}</p>
                  {r.status === 'open' && <p className={`text-xs mt-1 ${muted}`}><Eye className="h-3 w-3 inline mr-1" />Agents can see this request until you accept an offer or book a package.</p>}
                </div>
                {r.status === 'open'
                  ? r.id !== editing?.id && <button type="button" onClick={() => startEdit(r)} className="flex-shrink-0 px-3 py-1.5 text-xs font-medium border border-emerald-600 text-emerald-600 rounded-lg hover:bg-emerald-600 hover:text-white flex items-center gap-1"><Pencil className="h-3 w-3" />Edit request</button>
                  : <span className="text-xs text-gray-400">{r.status === 'accepted' ? 'Accepted' : 'Closed'}</span>}
              </div>
              {r.responses.map((o) => (
                <CustomOfferCard key={o.id} r={r} o={o} darkMode={darkMode} onBook={book} onDecline={(req, offer) => decide(req.id, offer.id, 'decline')}
                  booked={!!o.package_id && bookedPackageIds.includes(String(o.package_id)) && o.client_decision !== 'declined'} />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default CustomPackageRequest;

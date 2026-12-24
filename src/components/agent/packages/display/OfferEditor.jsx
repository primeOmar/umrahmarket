import React, { useEffect, useState } from 'react';
import { CheckCircle2, Loader2, Send } from 'lucide-react';
import toast from 'react-hot-toast';
import { AGE_TIER_FIELDS, INCLUSION_OPTIONS, EXCLUSION_OPTIONS, OptionGrid, computeAutoTierPrice } from '../creation/CreatePackageModal';
import { getAgentPackages } from '../services/packagesApi';
import { respondToRequest } from '../services/inquiriesApi';
import { offerPricing, usd } from '../../../../utils/offerPricing';

const ROUTES = [
  { v: 'makkah', l: 'Makkah only' },
  { v: 'makkah_madinah', l: 'Makkah & Madinah' },
  { v: 'makkah_madinah_jeddah', l: 'Makkah, Madinah & Jeddah' },
];

const field = 'w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
const Label = ({ children }) => <label className="block text-xs font-medium text-gray-500 mb-1">{children}</label>;

// Same percentages of the adult price as when creating a package.
const percentOf = (field) => AGE_TIER_FIELDS.find((t) => t.field === field).percent;
const TIERS = [
  { key: 'child_price', count: 'children', name: 'Child', label: 'Child (2-11)', percent: percentOf('child_price') },
  { key: 'infant_price', count: 'infants', name: 'Infant', label: 'Infant (under 2)', percent: percentOf('infant_price') },
];
const auto = (adult, percent) => { const v = computeAutoTierPrice(adult, percent); return v === '' ? '' : String(Number(v)); };

// What a client pays per person when they book this package.
const packagePrices = (p) => {
  const t = p?.price_tiers || {};
  const adult = Number(t.adult ?? p?.price);
  if (!(adult > 0)) return null;
  return { adult_price: String(adult), child_price: String(Number(t.child ?? adult)), infant_price: String(Number(t.infant ?? adult)) };
};

// Pre-fills from what the client asked for, so the agent only edits the differences.
const seed = (r) => {
  const d = r.details || {};
  const o = r.my_offer || {};
  const adult = o.adult_price ?? r.my_price ?? '';
  return {
    route: o.route ?? d.route ?? 'makkah_madinah',
    nights: o.nights ?? d.nights ?? '',
    departure_date: o.departure_date ?? '',
    return_date: o.return_date ?? '',
    makkah_hotel: o.makkah_hotel ?? '',
    madinah_hotel: o.madinah_hotel ?? '',
    makkah_stars: o.makkah_stars ?? d.makkah_stars ?? '',
    madinah_stars: o.madinah_stars ?? d.madinah_stars ?? '',
    adult_price: adult,
    child_price: o.child_price ?? auto(adult, TIERS[0].percent),
    infant_price: o.infant_price ?? auto(adult, TIERS[1].percent),
    inclusions: o.inclusions ?? [],
    exclusions: o.exclusions ?? [],
    package_id: r.my_package_id ?? '',
    special: !!o.package_price, // an offer price below the linked package's price
    make_public: false,
    message: r.my_message ?? '',
  };
};

const OfferEditor = ({ r, onChanged }) => {
  const d = r.details || {};
  const [f, setF] = useState(() => seed(r));
  const [pkgs, setPkgs] = useState([]);
  const [pkgState, setPkgState] = useState('loading'); // loading | ready | error
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sent, setSent] = useState(''); // confirmation, until the agent changes something
  const change = (patch) => { setSent(''); setF((p) => ({ ...p, ...patch })); };
  const set = (k) => (e) => change({ [k]: e.target.value });
  const answered = r.my_status === 'responded';
  const hasMadinah = f.route !== 'makkah';
  const isLinked = f.package_id !== '';
  const linkedPkg = pkgs.find((p) => String(p.id) === String(f.package_id));
  const linked = packagePrices(linkedPkg);
  const typing = !isLinked || f.special; // the agent sets the prices themselves
  const pricing = offerPricing(d, typing ? f : (linked ?? {}));

  // Child and infant follow the adult price until the agent types their own:
  // the usual shares, or for an offer price the same cut as the adult's.
  const share = (t) => (isLinked && linked ? Number(linked[t.key]) / Number(linked.adult_price) : t.percent);
  const setAdult = (e) => {
    const adult = e.target.value;
    const patch = { adult_price: adult };
    for (const t of TIERS) {
      if (f[t.key] === '' || String(f[t.key]) === auto(f.adult_price, share(t))) patch[t.key] = auto(adult, share(t));
    }
    change(patch);
  };
  const noPrices = { adult_price: '', child_price: '', infant_price: '' };
  const linkPackage = (e) => change({ package_id: e.target.value, special: false, make_public: false, ...noPrices });
  const tooHigh = isLinked && f.special && !!linked && ['adult_price', 'child_price', 'infant_price'].some((k) => Number(f[k]) > Number(linked[k]));
  const notLower = isLinked && f.special && !!linked && !tooHigh && Number(f.adult_price) > 0
    && ['adult_price', 'child_price', 'infant_price'].every((k) => Number(f[k]) >= Number(linked[k]));
  const canSend = isLinked ? !!linked && (!f.special || (Number(f.adult_price) > 0 && !tooHigh && !notLower)) : Number(f.adult_price) > 0;

  const loadPackages = () => getAgentPackages()
    .then((data) => { setPkgs(Array.isArray(data) ? data : (data.packages ?? data.data ?? [])); setPkgState('ready'); })
    .catch(() => setPkgState('error'));
  useEffect(() => { loadPackages(); }, []);
  // Only live packages can be booked; keep the current choice visible either way.
  const choices = pkgs.filter((p) => (p.status === 'Active' && !p.is_expired) || String(p.id) === String(f.package_id));

  const nightsFromDates = f.departure_date && f.return_date
    ? Math.round((new Date(f.return_date) - new Date(f.departure_date)) / 86400000) : null;

  const complete = nightsFromDates > 0 && !!f.makkah_hotel.trim() && Number(f.makkah_stars) > 0
    && (!hasMadinah || (!!f.madinah_hotel.trim() && Number(f.madinah_stars) > 0));

  const send = async (decline) => {
    setBusy(true); setErr(''); setSent('');
    try {
      const nights = nightsFromDates > 0 ? nightsFromDates : f.nights;
      const prices = { adult_price: f.adult_price, child_price: f.child_price, infant_price: f.infant_price };
      const res = await respondToRequest(r.recipient_id, decline ? { decline: true } : isLinked ? {
        message: f.message, package_id: f.package_id, offer: f.special ? prices : undefined,
      } : {
        message: f.message,
        make_public: f.make_public || undefined,
        offer: {
          route: f.route, nights, departure_date: f.departure_date || undefined, return_date: f.return_date || undefined,
          makkah_hotel: f.makkah_hotel, madinah_hotel: hasMadinah ? f.madinah_hotel : '',
          makkah_stars: f.makkah_stars, madinah_stars: hasMadinah ? f.madinah_stars : '',
          ...prices, inclusions: f.inclusions, exclusions: f.exclusions,
        },
      });
      const text = decline ? `You passed on request #${r.ref}.`
        : `${answered ? 'Your updated offer has been sent to the client.' : 'Your offer has been sent to the client.'}${res?.made_public ? ' The package is now public in My Packages.' : ''}`;
      // It is a normal package now, so from here on the offer is linked to it.
      if (res?.made_public && res.package_id) { await loadPackages(); change({ package_id: res.package_id, make_public: false, special: false, ...noPrices }); }
      toast.success(text);
      if (!decline) setSent(text);
      onChanged();
    } catch (e) {
      const text = e?.response?.data?.message || e.message || 'Something went wrong.';
      setErr(decline ? text : `Your offer was not sent. ${text}`);
    }
    finally { setBusy(false); }
  };

  return (
    <div className="space-y-4 pt-2 border-t border-gray-100">
      {answered && (
        <p className="flex items-start gap-2 text-sm text-emerald-800 bg-emerald-50 rounded-lg p-3">
          <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <span>You sent this offer{r.responded_at ? ` on ${new Date(r.responded_at).toLocaleString()}` : ''}. The client can see it in their dashboard.</span>
        </p>
      )}
      <p className="text-sm font-semibold text-gray-800">{answered ? 'Edit your offer' : 'Build your offer'}</p>
      <p className="text-xs text-gray-500">{answered ? 'To change it, edit the details below and press Update offer.' : "Pre-filled from the client's request — change anything to fit what you can provide."}</p>

      <div>
        <Label>Use one of your packages, or build a custom one below</Label>
        <select className={field} aria-label="Package" value={f.package_id} onChange={linkPackage}>
          <option value="">Build a custom package</option>
          {choices.map((p) => <option key={p.id} value={p.id}>{p.title || p.name}</option>)}
        </select>
        {pkgState === 'error' && <p className="mt-1 text-xs text-red-600">Your packages could not be loaded. Refresh the page to link one.</p>}
        {isLinked && !linked && pkgState !== 'error' && (
          <p className="mt-1 text-xs text-amber-800">{pkgState === 'loading' ? 'Loading your package…' : 'That package is no longer in your list. Choose another one.'}</p>
        )}
      </div>

      {isLinked && linked && (
        <div className="rounded-lg border border-gray-200 p-3 space-y-3 text-sm">
          <div className="text-gray-700 space-y-1">
            <p className="font-semibold text-gray-900">{linkedPkg.title || linkedPkg.name}</p>
            <p className="text-xs text-gray-500">
              {[[linkedPkg.available_from, linkedPkg.available_to].filter(Boolean).map((x) => String(x).slice(0, 10)).join(' → '),
                linkedPkg.makkah_hotel_name && `Makkah: ${linkedPkg.makkah_hotel_name}`, linkedPkg.madinah_hotel_name && `Madinah: ${linkedPkg.madinah_hotel_name}`].filter(Boolean).join(' · ')}
            </p>
            <p>Package price: <b>{usd(linked.adult_price)}</b> adult · {usd(linked.child_price)} child · {usd(linked.infant_price)} infant</p>
          </div>
          <label className="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={f.special} onChange={(e) => change({ special: e.target.checked, ...noPrices })} />
            <span><span className="font-medium text-gray-800">Give this client an offer price</span>
              <span className="block text-xs text-gray-500">Only this client sees and pays it. Your public package keeps its price. Leave this off to use the package price.</span></span>
          </label>
        </div>
      )}

      {!isLinked && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="col-span-2"><Label>Route</Label>
              <select className={field} value={f.route} onChange={set('route')}>{ROUTES.map((x) => <option key={x.v} value={x.v}>{x.l}</option>)}</select></div>
            <div><Label>Departure</Label><input type="date" className={field} value={f.departure_date} onChange={set('departure_date')} /></div>
            <div><Label>Return</Label><input type="date" className={field} value={f.return_date} min={f.departure_date} onChange={set('return_date')} /></div>
            <div className="col-span-2">
              <Label>Nights {nightsFromDates > 0 ? '(from dates)' : ''}</Label>
              <input type="number" min="1" max="60" className={field} disabled={nightsFromDates > 0}
                value={nightsFromDates > 0 ? nightsFromDates : f.nights} onChange={set('nights')} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex gap-2">
              <div className="flex-1"><Label>Makkah hotel</Label><input className={field} value={f.makkah_hotel} onChange={set('makkah_hotel')} placeholder="Hotel name" /></div>
              <div className="w-20"><Label>Stars</Label><input type="number" min="1" max="5" className={field} value={f.makkah_stars} onChange={set('makkah_stars')} /></div>
            </div>
            {hasMadinah && (
              <div className="flex gap-2">
                <div className="flex-1"><Label>Madinah hotel</Label><input className={field} value={f.madinah_hotel} onChange={set('madinah_hotel')} placeholder="Hotel name" /></div>
                <div className="w-20"><Label>Stars</Label><input type="number" min="1" max="5" className={field} value={f.madinah_stars} onChange={set('madinah_stars')} /></div>
              </div>
            )}
          </div>
        </>
      )}

      <div>
        <Label>{isLinked && f.special ? 'Offer price' : 'Price'} per person (USD){d.budget ? ` — client budget: ${d.budget_currency} ${Number(d.budget).toLocaleString()} ${d.budget_per_person ? 'pp' : 'total'}` : ''}</Label>
        {typing && (
        <div className="grid grid-cols-3 gap-3">
          <div>
            <span className="block text-[11px] text-gray-500 mb-1">Adult{d.adults ? ` × ${d.adults}` : ''}</span>
            <input type="number" min="1" step="0.01" className={field} placeholder="Adult" aria-label="Adult price" value={f.adult_price} onChange={setAdult} />
          </div>
          {TIERS.map((t) => (
            <div key={t.key}>
              <span className="block text-[11px] text-gray-500 mb-1">{t.label}{d[t.count] ? ` × ${d[t.count]}` : ''}</span>
              <input type="number" min="0" step="0.01" className={field} placeholder={t.name} aria-label={`${t.name} price`} value={f[t.key]}
                onChange={set(t.key)} onBlur={() => { if (f[t.key] === '') change({ [t.key]: auto(f.adult_price, share(t)) }); }} />
            </div>
          ))}
        </div>
        )}
        {!isLinked && <p className="mt-1 text-xs text-gray-500">
          Child and infant prices fill in from the adult price ({TIERS.map((t) => `${t.name.toLowerCase()} ${Math.round(t.percent * 100)}%`).join(', ')}). You can change them; clear one to go back to automatic.
        </p>}
        {isLinked && f.special && <p className="mt-1 text-xs text-gray-500">Child and infant prices get the same discount as the adult price. You can change them.</p>}
        {tooHigh && <p role="alert" className="mt-1 text-xs text-red-600">An offer price can't be higher than the package price ({usd(linked.adult_price)} adult, {usd(linked.child_price)} child, {usd(linked.infant_price)} infant).</p>}
        {notLower && <p role="alert" className="mt-1 text-xs text-red-600">Make the offer price lower than the package price, or switch the offer price off.</p>}
        {pricing.total != null && (
          <p className="mt-2 text-sm text-gray-800 bg-gray-50 rounded-lg p-3">
            {pricing.rows.filter((x) => x.count > 0).map((x) => `${x.count} × ${usd(x.price)}`).join(' + ')} = <b>{usd(pricing.total)}</b> for {pricing.travellers} traveller{pricing.travellers === 1 ? '' : 's'}
          </p>
        )}
      </div>

      {!isLinked && (
        <>
          <div><Label>Inclusions</Label><OptionGrid options={INCLUSION_OPTIONS} selected={f.inclusions} onChange={(v) => change({ inclusions: v })} color="green" /></div>
          <div><Label>Exclusions</Label><OptionGrid options={EXCLUSION_OPTIONS} selected={f.exclusions} onChange={(v) => change({ exclusions: v })} color="red" /></div>
          <label className="flex items-start gap-2 cursor-pointer rounded-lg border border-gray-200 p-3 text-sm">
            <input type="checkbox" className="mt-0.5 h-4 w-4" checked={f.make_public} onChange={(e) => change({ make_public: e.target.checked })} />
            <span><span className="font-medium text-gray-800">Also list this package publicly</span>
              <span className="block text-xs text-gray-500">Anyone can then find and book it at this price, and you can add photos in My Packages. Leave this off to keep it private to this client.</span></span>
          </label>
          {!complete && (
            <p className={`text-xs rounded-lg p-3 ${f.make_public ? 'text-red-700 bg-red-50' : 'text-amber-800 bg-amber-50'}`}>
              {f.make_public ? 'To list it publicly, add the' : 'You can send this now, but the client can only book and pay straight away once it has the'} travel dates, and the name and stars of each hotel.
            </p>
          )}
        </>
      )}

      <div><Label>Message to client</Label>
        <textarea rows={3} maxLength={1500} className={field} value={f.message} onChange={set('message')}
          placeholder="Anything else the client should know…" /></div>

      <div className="flex items-center gap-2">
        <button onClick={() => send(false)} disabled={busy || !canSend || (f.make_public && !complete)}
          className="flex items-center space-x-1 px-4 py-2 bg-blue-600 text-white text-sm rounded-lg disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          <span>{busy ? 'Sending…' : answered ? 'Update offer' : 'Send offer'}</span>
        </button>
        {!answered && (
          <button onClick={() => send(true)} disabled={busy} className="px-3 py-2 text-sm text-gray-500 hover:bg-gray-100 rounded-lg">Not for me</button>
        )}
      </div>
      {typing && !(Number(f.adult_price) > 0) && <p className="text-xs text-gray-500">Add an adult price to send your offer.</p>}
      {sent && <p role="status" className="flex items-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 className="h-4 w-4 flex-shrink-0" />{sent}</p>}
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
    </div>
  );
};

export default OfferEditor;

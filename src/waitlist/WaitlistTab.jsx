// The Umrah waiting list: the short form, then a passport photo per traveller,
// then packages for their budget once Umrah has reopened. Shown in the pilgrim
// dashboard, and on /umrah-waitlist until the email is confirmed (WaitlistGate).
// `guest`: nobody is signed in; the form also opens their account.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle, Loader2, Mail, Pencil } from 'lucide-react';
import PassportScanCard from './PassportScanCard';
import { apiMessage, checkPhoneCode, createPassword, day, getWaitlist, joinWaitlist, leaveWaitlist, money, monthOptions, requestWaitlistLink, saveWaitlist, sendPhoneCode, travellerLabel, travellersText, whenLabel } from './waitlistApi';

const DIAL = [['254', 'KE'], ['255', 'TZ'], ['252', 'SO'], ['256', 'UG'], ['250', 'RW'], ['257', 'BI'], ['251', 'ET'], ['253', 'DJ'], ['211', 'SS'], ['971', 'AE'], ['966', 'SA'], ['974', 'QA'], ['968', 'OM'], ['44', 'UK'], ['1', 'US/CA']];
function splitPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  const dial = DIAL.find(([d]) => digits.startsWith(d) && digits.length > 9)?.[0];
  if (dial) return [dial, digits.slice(dial.length)];
  return ['254', String(phone || '').startsWith('+') ? `+${digits}` : digits];
}
/** Numbers typed with their own +code win over the menu; a leading 0 is dropped. */
const joinPhone = (dial, number) => (number.trim().startsWith('+') ? number : `+${dial}${number.replace(/\D/g, '').replace(/^0+/, '')}`);

// What a guest typed before we found they already have an account: still
// there after they sign in, so nothing is typed twice.
let unsent = null;
// Numbers proven with a code in this visit: { phone, proof }, never asked twice.
let proven = null;

function EntryForm({ entry, user, onSaved, onCancel, darkMode, guest, onSignIn }) {
  const [[dial, number], setPhone] = useState(() => (!entry && unsent?.phone) || splitPhone(entry?.phone || user?.phone));
  const [form, setForm] = useState({
    travelWhen: entry?.travelWhen || 'asap', adults: entry?.adults ?? 1, children: entry?.children ?? 0, infants: entry?.infants ?? 0,
    budgetAmount: entry?.budgetAmount ?? '', budgetCurrency: entry?.budgetCurrency || 'KES',
    departureCity: entry?.departureCity || '', notes: entry?.notes || '', consent: !!entry,
    ...(guest && { firstName: '', lastName: '', email: '' }),
    ...(!entry && unsent?.form),
  });
  const [busy, setBusy] = useState(false);
  const [hasAccount, setHasAccount] = useState(false);
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const months = useMemo(() => monthOptions(), []);
  // A month chosen long ago may have passed: keep it visible until they pick another.
  const past = /^\d/.test(form.travelWhen) && !months.some(([v]) => v === form.travelWhen);

  const phone = joinPhone(dial, number);
  const [confirming, setConfirming] = useState(false);
  const submit = (e) => {
    e.preventDefault();
    // Messages to this number carry passport names and a link that signs in,
    // so a new or changed number is checked with them first.
    if (phone !== entry?.phone && phone !== proven?.phone) setConfirming(true);
    else save();
  };
  const save = async () => {
    setConfirming(false);
    setBusy(true);
    setError('');
    setHasAccount(false);
    try {
      onSaved(await (guest ? joinWaitlist : saveWaitlist)({
        ...form, adults: Number(form.adults), children: Number(form.children), infants: Number(form.infants),
        budgetAmount: Number(String(form.budgetAmount).replace(/[,\s]/g, '')), phone,
        phoneProof: proven?.phone === phone ? proven.proof : undefined,
      }));
      unsent = null;
    } catch (err) {
      setError(apiMessage(err, 'We could not save your details. Please try again.'));
      const code = err?.response?.data?.code || err?.data?.code;
      if (code === 'PHONE_CODE_REQUIRED') { proven = null; setConfirming(true); } // the proof ran out
      if (['EMAIL_EXISTS', 'CONFIRM_SENT'].includes(code)) { unsent = { form, phone: [dial, number] }; setHasAccount(code === 'EMAIL_EXISTS'); }
      setBusy(false);
    }
  };

  const input = `w-full min-w-0 rounded-lg border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${darkMode ? 'border-gray-600 bg-gray-700 text-white' : 'border-gray-300 bg-white text-gray-900'}`;
  const label = `mb-1 block text-sm font-medium ${darkMode ? 'text-gray-200' : 'text-gray-800'}`;
  const hint = `mt-1 text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`;

  return (
    <form onSubmit={submit} className={`space-y-4 rounded-2xl border p-4 sm:p-6 ${darkMode ? 'border-gray-700 bg-gray-800' : 'border-gray-200 bg-white'}`}>
      {guest && (
        <>
          <div className="grid grid-cols-2 gap-3">
            {[['firstName', 'First name', 'given-name'], ['lastName', 'Last name', 'family-name']].map(([k, l, auto]) => (
              <div key={k}>
                <label className={label} htmlFor={`wl-${k}`}>{l}</label>
                <input id={`wl-${k}`} required maxLength={60} autoComplete={auto} className={input} value={form[k]} onChange={set(k)} />
              </div>
            ))}
          </div>
          <div>
            <label className={label} htmlFor="wl-email">Email</label>
            <input id="wl-email" type="email" required autoComplete="email" className={input} value={form.email} onChange={set('email')} />
            <p className={hint}>We open your free UmrahMarket account with this email.</p>
          </div>
        </>
      )}
      <div>
        <label className={label} htmlFor="wl-when">When would you like to go?</label>
        <select id="wl-when" className={input} value={form.travelWhen} onChange={set('travelWhen')}>
          <option value="asap">{whenLabel('asap')}</option>
          {past && <option value={form.travelWhen}>{whenLabel(form.travelWhen)} (passed)</option>}
          {months.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          <option value="unsure">{whenLabel('unsure')}</option>
        </select>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[['adults', 'Adults', 1], ['children', 'Children', 0], ['infants', 'Infants', 0]].map(([k, l, min]) => (
          <div key={k}>
            <label className={label} htmlFor={`wl-${k}`}>{l}</label>
            <input id={`wl-${k}`} type="number" inputMode="numeric" min={min} max={30} required className={input} value={form[k]} onChange={set(k)} />
          </div>
        ))}
      </div>

      <div>
        <label className={label} htmlFor="wl-budget">Budget per adult</label>
        <div className="flex gap-2">
          <select aria-label="Currency" className={`${input} !w-24 flex-shrink-0`} value={form.budgetCurrency} onChange={set('budgetCurrency')}>
            <option value="KES">KES</option><option value="USD">USD</option>
          </select>
          <input id="wl-budget" inputMode="numeric" required className={input} value={form.budgetAmount} onChange={set('budgetAmount')} placeholder={form.budgetCurrency === 'USD' ? '1,500' : '200,000'} />
        </div>
        <p className={hint}>We use this to send you packages you can afford.</p>
      </div>

      <div>
        <label className={label} htmlFor="wl-phone">WhatsApp number</label>
        <div className="flex gap-2">
          <select aria-label="Country code" className={`${input} !w-28 flex-shrink-0`} value={dial} onChange={(e) => setPhone([e.target.value, number])}>
            {DIAL.map(([d, c]) => <option key={d} value={d}>{c} +{d}</option>)}
          </select>
          <input id="wl-phone" type="tel" required className={input} value={number} onChange={(e) => setPhone([dial, e.target.value])} placeholder="712 345 678" />
        </div>
        <p className={hint}>Another country? Type the number starting with +. Use your own number: our messages to it open your account.</p>
      </div>

      <div>
        <label className={label} htmlFor="wl-city">Travelling from <span className="font-normal text-gray-500">(optional)</span></label>
        <input id="wl-city" className={input} maxLength={60} value={form.departureCity} onChange={set('departureCity')} placeholder="Nairobi, Mombasa…" />
      </div>
      <div>
        <label className={label} htmlFor="wl-notes">Anything we should know? <span className="font-normal text-gray-500">(optional)</span></label>
        <textarea id="wl-notes" rows={2} maxLength={500} className={input} value={form.notes} onChange={set('notes')} placeholder="Wheelchair, hotel close to the Haram…" />
      </div>

      {!entry && (
        <label className={`flex items-start gap-2.5 text-sm ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
          <input type="checkbox" required checked={form.consent} onChange={set('consent')} className="mt-0.5 h-4 w-4 flex-shrink-0 accent-emerald-600" />
          <span>
            UmrahMarket may keep my details and passport for the waiting list, and message me by WhatsApp and email when Umrah reopens. I can leave and delete them at any time. I agree to the{' '}
            <a href="/terms" target="_blank" rel="noopener" className="font-medium underline">Terms</a> and{' '}
            <a href="/privacy-policy" target="_blank" rel="noopener" className="font-medium underline">Privacy Policy</a>.
          </span>
        </label>
      )}
      {confirming && <ConfirmNumber phone={phone} email={guest ? form.email : null} onProven={save} onChange={() => { setConfirming(false); setTimeout(() => document.getElementById('wl-phone')?.focus(), 0); }} />}
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}{hasAccount && <> <button type="button" onClick={onSignIn} className="font-semibold underline">Sign in</button></>}</p>}
      <div className="flex gap-2">
        <button type="submit" disabled={busy} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
          {busy && <Loader2 className="h-4 w-4 animate-spin" />} {entry ? 'Save changes' : 'Join and add my passport'}
        </button>
        {onCancel && <button type="button" onClick={onCancel} className={`rounded-xl px-4 py-3 text-sm font-medium ${darkMode ? 'text-gray-300' : 'text-gray-600 hover:bg-gray-100'}`}>Cancel</button>}
      </div>
    </form>
  );
}

/** "+254722000111" → "+254 722 000 111", easier to check. */
function spacedPhone(phone) {
  const digits = String(phone).replace(/\D/g, '');
  const dial = DIAL.find(([d]) => digits.startsWith(d))?.[0] || '';
  return `+${[dial, ...(digits.slice(dial.length).match(/\d{1,3}/g) || [])].filter(Boolean).join(' ')}`;
}

/** Is this number yours? Then a code sent to it on WhatsApp proves it. */
function ConfirmNumber({ phone, email, onProven, onChange }) {
  const [step, setStep] = useState('ask'); // ask | code
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0); // seconds until another code may be sent
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onChange(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  });
  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const attempt = async (fn, fallback) => {
    setBusy(true);
    setError('');
    try { await fn(); } catch (err) { setError(apiMessage(err, fallback)); }
    setBusy(false);
  };
  const send = () => attempt(async () => {
    const { required } = await sendPhoneCode(phone);
    if (!required) { onProven(); return; }
    setStep('code');
    setCode('');
    setWait(45);
  }, 'We could not send the code. Please try again.');
  const check = () => attempt(async () => {
    const { proof } = await checkPhoneCode(phone, code);
    proven = { phone, proof };
    onProven();
  }, 'We could not check the code. Please try again.');

  const main = 'flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 py-3 font-semibold text-white hover:bg-emerald-700 disabled:opacity-60';
  return (
    <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-labelledby="wl-check-title">
      <div className="w-full max-w-sm rounded-2xl bg-white p-6 text-gray-900 shadow-xl">
        <h3 id="wl-check-title" className="text-lg font-bold">{step === 'ask' ? 'Is this your WhatsApp number?' : 'Enter the code from WhatsApp'}</h3>
        <p className="mt-3 break-words text-2xl font-bold text-emerald-700">{spacedPhone(phone)}</p>
        {step === 'ask' ? (
          <>
            {email && <p className="mt-1 break-all text-sm text-gray-700">Email: <strong>{email}</strong></p>}
            <p className="mt-3 text-sm text-gray-700">
              We send private messages here, and they can include a link that opens your account. If {email ? 'the number or email' : 'the number'} is wrong, someone else could see your details and passports.
            </p>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-gray-700">We sent a code to this number on WhatsApp. It proves the number is yours.</p>
            <label htmlFor="wl-code" className="mt-4 block text-sm font-medium">Code</label>
            {/* Not a <form>: this box sits inside the waiting-list form. */}
            <input id="wl-code" autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={10} value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); if (!busy && code.length >= 4) check(); } }}
              className="mt-1 w-full rounded-lg border border-gray-300 px-3 py-2.5 text-center text-xl font-semibold tracking-widest focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          </>
        )}
        {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2.5 text-sm text-red-700">{error}</p>}
        <div className="mt-5 space-y-2">
          {step === 'ask'
            ? <button type="button" autoFocus disabled={busy} onClick={send} className={main}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} {email ? 'Both are correct, send the code' : 'Yes, send the code'}</button>
            : <button type="button" disabled={busy || code.length < 4} onClick={check} className={main}>{busy && <Loader2 className="h-4 w-4 animate-spin" />} Confirm my number</button>}
          <button type="button" onClick={onChange} className="w-full rounded-xl border border-gray-300 py-3 font-semibold text-gray-800 hover:bg-gray-50">Go back and change</button>
          {step === 'code' && <button type="button" disabled={busy || wait > 0} onClick={send} className="w-full py-2 text-sm font-semibold text-emerald-700 disabled:text-gray-500">{wait > 0 ? `Send another code in ${wait}s` : 'Send another code'}</button>}
        </div>
      </div>
    </div>
  );
}

/** Joined before codes existed: prove the number they already gave. */
function ProveNumber({ entry, onSaved }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setOpen(false);
    setError('');
    try { onSaved(await saveWaitlist({ ...entry, consent: true, phoneProof: proven?.proof })); }
    catch (err) { setError(apiMessage(err, 'We could not save this. Please try again.')); }
  };
  return (
    <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="text-base font-semibold">Confirm your WhatsApp number</p>
      <p className="mt-1">We will send a code to <strong>{spacedPhone(entry.phone)}</strong>, so that your private messages reach you and nobody else. Wrong number? Change it under "Your plan".</p>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 rounded-xl bg-emerald-600 px-4 py-2.5 font-semibold text-white hover:bg-emerald-700">Confirm my number</button>
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      {open && <ConfirmNumber phone={entry.phone} onProven={save} onChange={() => setOpen(false)} />}
    </section>
  );
}

/** Unconfirmed account: which email to open, and a way to get the link again. */
function ConfirmEmail({ email, phone }) {
  const [state, setState] = useState('idle'); // idle | sending | sent | failed
  const resend = async () => {
    setState('sending');
    try { await requestWaitlistLink(email); setState('sent'); } catch { setState('failed'); }
  };
  return (
    <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="flex items-center gap-2 text-base font-semibold"><Mail className="h-5 w-5 flex-shrink-0" /> Open your account</p>
      <p className="mt-1">We sent a link to <strong className="break-all">{email}</strong>{phone && <> and to <strong>{phone}</strong> on WhatsApp</>}. Tap it once to activate your account and see your waiting list in your dashboard. Check your spam folder too.</p>
      {state === 'sent' ? <p role="status" className="mt-2 font-semibold">We have sent a new link. It can take a minute to arrive.</p> : (
        <button type="button" onClick={resend} disabled={state === 'sending'} className="mt-2 font-semibold underline disabled:opacity-60">{state === 'sending' ? 'Sending…' : 'Email me the link again'}</button>
      )}
      <p className="mt-2">Wrong WhatsApp number? Change it under "Your plan" now. Links already sent will stop working.</p>
      {state === 'failed' && <p role="alert" className="mt-2 text-red-700">We could not send it. Please try again in a minute.</p>}
    </section>
  );
}

/** The account was opened without a password: let them create one. */
function CreatePassword({ email, onDone, darkMode }) {
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try { await createPassword(password); onDone(); }
    catch (err) { setError(apiMessage(err, 'We could not save your password. Please try again.')); setBusy(false); }
  };
  return (
    <form onSubmit={save} className={`rounded-2xl border p-4 ${darkMode ? 'border-gray-700 bg-gray-800 text-white' : 'border-gray-200 bg-white text-gray-900'}`}>
      <label htmlFor="wl-password" className="font-semibold">Create a password</label>
      <p className={`mt-1 text-sm ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>Use it with {email} to sign in next time.</p>
      <input type="hidden" autoComplete="username" value={email} readOnly />
      <div className="mt-3 flex gap-2">
        <input id="wl-password" type={show ? 'text' : 'password'} required autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}
          className={`w-full min-w-0 rounded-lg border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${darkMode ? 'border-gray-600 bg-gray-700' : 'border-gray-300'}`} />
        <button type="submit" disabled={busy} className="flex-shrink-0 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">Save</button>
      </div>
      <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} className="accent-emerald-600" /> Show password</label>
      {error && <p role="alert" className="mt-2 text-sm text-red-600">{error}</p>}
    </form>
  );
}

/** Packages on sale now: within the budget first, then others above it. */
function Packages({ packages, open, darkMode }) {
  const fits = packages.filter((p) => p.inBudget);
  const over = packages.filter((p) => !p.inBudget);
  const heading = `font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`;
  const muted = `mt-1 text-sm ${darkMode ? 'text-gray-400' : 'text-gray-600'}`;
  return (
    <section className="space-y-5">
      <div>
        <h3 className={heading}>Packages within your budget</h3>
        {fits.length ? <PackageList packages={fits} open={open} darkMode={darkMode} /> : <p className={muted}>None yet. Agents add new packages often, so check back soon.</p>}
      </div>
      {over.length > 0 && (
        <div>
          <h3 className={heading}>Packages above your budget</h3>
          <PackageList packages={over} open={open} darkMode={darkMode} />
        </div>
      )}
    </section>
  );
}

function PackageList({ packages, open, darkMode }) {
  const box = darkMode ? 'border-gray-700 bg-gray-800 text-white' : 'border-gray-200 bg-white text-gray-900';
  return (
      <ul className="mt-3 grid gap-3 sm:grid-cols-2">
        {packages.map((p) => (
          <li key={p.id} className={`flex gap-3 rounded-2xl border p-3 ${box}`}>
            {p.image && <img src={p.image} alt="" loading="lazy" className="h-24 w-24 flex-shrink-0 rounded-xl object-cover" />}
            <div className="min-w-0 flex-1">
              <Link to={`/package/${p.id}`} className="line-clamp-2 text-sm font-semibold hover:underline">{p.name}</Link>
              <p className="mt-0.5 text-sm"><strong>${Number(p.priceUsd).toLocaleString('en-US')}</strong> per adult</p>
              <p className="text-xs text-gray-500">{[p.duration && `${p.duration} days`, p.availableFrom && `departs ${day(p.availableFrom)}`].filter(Boolean).join(', ')}</p>
              {open
                ? <Link to={`/client/dashboard?bookPackage=${p.id}`} className="mt-2 inline-block rounded-lg bg-emerald-600 px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700">Book</Link>
                : <Link to={`/package/${p.id}`} className="mt-2 inline-block text-sm font-semibold text-emerald-600 underline">View package</Link>}
            </div>
          </li>
        ))}
      </ul>
  );
}

/** Where they are: joined → account → passports → Umrah reopens. */
function Progress({ steps, darkMode }) {
  const next = steps.findIndex(([, done]) => !done);
  return (
    <section>
      <h3 className={`font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Your progress</h3>
      <ol className={`mt-3 space-y-3 rounded-2xl border p-4 text-sm ${darkMode ? 'border-gray-700 bg-gray-800 text-gray-300' : 'border-gray-200 bg-white text-gray-700'}`}>
        {steps.map(([label, done], i) => (
          <li key={label} className="flex items-center gap-3" aria-current={i === next ? 'step' : undefined}>
            {done ? <CheckCircle className="h-5 w-5 flex-shrink-0 text-emerald-600" aria-label="Done:" />
              : <span className={`h-5 w-5 flex-shrink-0 rounded-full border-2 ${i === next ? 'border-emerald-600' : 'border-gray-300'}`} />}
            <span className={i === next ? 'font-semibold' : ''}>{label}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function WaitlistTab({ user, darkMode = false, onPhoneSaved, guest = false, onJoined, onSignIn, onConfirmed }) {
  const [state, setState] = useState(guest ? { entry: null, passports: [], packages: [] } : null); // { account, entry, passports, packages }
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try { setState(await getWaitlist()); }
    catch (err) { setError(apiMessage(err, 'We could not load your waiting list.')); }
  }, []);
  useEffect(() => { if (!guest) load(); }, [load, guest]);

  // They confirm in their email app and come back to this page.
  const confirmed = state?.account?.confirmed;
  useEffect(() => {
    if (confirmed) { onConfirmed?.(); return undefined; }
    if (confirmed === undefined) return undefined;
    const check = () => {
      if (document.visibilityState !== 'visible') return;
      getWaitlist().then((r) => { if (r.account?.confirmed) setState(r); }).catch(() => {});
    };
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => { window.removeEventListener('focus', check); document.removeEventListener('visibilitychange', check); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirmed]);

  const text = darkMode ? 'text-white' : 'text-gray-900';
  const muted = darkMode ? 'text-gray-400' : 'text-gray-600';
  if (error) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-700" role="alert">
        {error} <button type="button" onClick={load} className="font-semibold underline">Try again</button>
      </div>
    );
  }
  if (!state) return <div className="flex justify-center py-16"><Loader2 className="h-7 w-7 animate-spin text-emerald-600" /></div>;

  const { account, entry, passports, packages } = state;
  const saved = (r) => {
    window.scrollTo?.({ top: 0 });
    if (guest) { onJoined(r); return; } // `r` is the new user
    setState(r);
    setEditing(false);
    setNotice('');
    if (r.phoneSaved) onPhoneSaved?.(r.entry.phone);
  };

  if (!entry) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <div>
          <h2 className={`text-xl font-bold ${text}`}>Join the Umrah waiting list</h2>
          <p className={`mt-1 text-sm ${muted}`}>Tell us your plan, then take a photo of your passport. We will message you as soon as Umrah reopens. This is not a booking and you pay nothing.</p>
        </div>
        <EntryForm user={user} onSaved={saved} darkMode={darkMode} guest={guest} onSignIn={onSignIn} />
      </div>
    );
  }

  const total = entry.adults + entry.children + entry.infants;
  const usable = passports.filter((p) => p.status !== 'rejected').length;
  const firstMissing = Array.from({ length: total }, (_, i) => i).find((i) => !passports.some((p) => p.travelerIndex === i));
  const leave = async () => {
    if (!window.confirm('Leave the waiting list? Your details and saved passports will be deleted.')) return;
    try { await leaveWaitlist(); setState({ account, entry: null, passports: [], packages: [] }); }
    catch (err) { setNotice(apiMessage(err, 'We could not remove you. Please try again.')); }
  };
  const details = [
    ['When', whenLabel(entry.travelWhen)],
    ['Travellers', travellersText(entry)],
    ['Budget per adult', money(entry.budgetAmount, entry.budgetCurrency)],
    ['WhatsApp', entry.phoneProven ? `${spacedPhone(entry.phone)} (confirmed)` : spacedPhone(entry.phone)],
    entry.departureCity && ['Travelling from', entry.departureCity],
    entry.notes && ['Notes', entry.notes],
  ].filter(Boolean);

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div className="rounded-2xl bg-gradient-to-r from-emerald-600 to-teal-600 p-5 text-white" role="status">
        <p className="flex items-center gap-2 text-lg font-bold">
          {usable > 0 && <CheckCircle className="h-5 w-5 flex-shrink-0" />}
          {entry.reopenedNotifiedAt ? 'Umrah is open again' : usable > 0 ? 'You are on the waiting list' : 'One step left: add your passport'}
        </p>
        <p className="mt-1 text-sm text-white/90">
          {entry.reopenedNotifiedAt ? 'Choose a package and book. Your saved passports are ready to use.'
            : usable > 0 ? `${usable} of ${total} passport${total === 1 ? '' : 's'} saved. We will WhatsApp and email you as soon as Umrah reopens, with packages for your budget.`
              : 'Take a photo and we will read the details for you.'}
        </p>
      </div>
      {notice && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{notice}</p>}

      {account && !account.confirmed && usable > 0 && <ConfirmEmail email={account.email} phone={account.linkOnWhatsApp ? entry.phone : null} />}
      {account?.codesReady && !entry.phoneProven && !editing && <ProveNumber entry={entry} onSaved={saved} />}
      {account?.confirmed && account.needsPassword && <CreatePassword email={account.email} darkMode={darkMode} onDone={() => setState((s) => ({ ...s, account: { ...s.account, needsPassword: false } }))} />}

      <Progress darkMode={darkMode} steps={[
        ['Your details are saved', true],
        ...(account ? [[account.confirmed ? 'Your account is active' : 'Activate your account', !!account.confirmed]] : []),
        [`${usable} of ${total} passport${total === 1 ? '' : 's'} saved`, usable >= total],
        [entry.reopenedNotifiedAt ? 'Umrah is open again' : 'Umrah reopens, and we message you', !!entry.reopenedNotifiedAt],
        ['Choose a package and book', false],
      ]} />

      {entry.reopenedNotifiedAt && <Packages open packages={packages} darkMode={darkMode} />}

      <section>
        <h3 className={`font-semibold ${text}`}>Passports</h3>
        <ul className="mt-3 space-y-3">
          {Array.from({ length: total }, (_, i) => (
            <PassportScanCard key={i} index={i} label={travellerLabel(entry, i)} passport={passports.find((p) => p.travelerIndex === i)}
              onChange={setState} darkMode={darkMode} primary={i === firstMissing} />
          ))}
        </ul>
      </section>

      <section>
        <div className="flex items-center justify-between">
          <h3 className={`font-semibold ${text}`}>Your plan</h3>
          {!editing && <button type="button" onClick={() => setEditing(true)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-emerald-700"><Pencil className="h-3.5 w-3.5" /> Change</button>}
        </div>
        <div className="mt-3">
          {editing ? <EntryForm entry={entry} user={user} onSaved={saved} onCancel={() => setEditing(false)} darkMode={darkMode} /> : (
            <dl className={`divide-y rounded-2xl border px-4 ${darkMode ? 'divide-gray-700 border-gray-700 bg-gray-800' : 'divide-gray-100 border-gray-200 bg-white'}`}>
              {details.map(([k, v]) => (
                <div key={k} className="flex justify-between gap-4 py-2.5 text-sm"><dt className={muted}>{k}</dt><dd className={`min-w-0 break-words text-right font-medium ${text}`}>{v}</dd></div>
              ))}
            </dl>
          )}
        </div>
      </section>
      {!entry.reopenedNotifiedAt && account?.confirmed && <Packages packages={packages} darkMode={darkMode} />}

      <button type="button" onClick={leave} className="text-sm text-red-600 hover:underline">Leave the waiting list and delete my details</button>
    </div>
  );
}

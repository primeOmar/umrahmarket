/**
 * PayoutDetailsModal: the agency tells us where to send its money.
 *
 * Two destinations, matching what the payments system can pay out to:
 *   • M-Pesa: Paybill (+ account number), Till (Buy Goods) or a Safaricom phone
 *   • Bank:   any bank our settlement provider supports, in KES or USD
 *
 * Security notes
 *   • The backend never returns full numbers to the agent: existing details
 *     show as "•••• 1234". Replacing them means typing them again.
 *   • Bank account numbers are typed twice so a typo can't route money to a
 *     stranger's account.
 *   • Saved details go to "pending" until our team verifies them; nothing is
 *     paid to them before that.
 *
 * Props
 *   isOpen, onClose()
 *   onSaved(details)  called after any successful save with the fresh summary
 *   context           'documents' | 'package' | 'settings' (changes the copy)
 */
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  X, Smartphone, Landmark, Loader2, CheckCircle2, Clock, AlertCircle, ShieldCheck, Lock,
} from 'lucide-react';
import {
  getMyPayoutDetails, getPayoutBanks, saveBankPayoutDetails, saveMpesaPayoutDetails,
} from '../../../api';

const GREEN = '#0D3D2B';
const GOLD = '#C9A84C';

const COPY = {
  documents: {
    eyebrow: 'Documents received',
    title: 'Where should we send your money?',
    body: 'Thanks for uploading your documents. Add the M-Pesa or bank account where you want to receive payments for your bookings.',
  },
  package: {
    eyebrow: 'Last step',
    title: 'Add your payout details',
    body: 'Your package is saved. Before pilgrims can pay you, tell us where to send your money.',
  },
  required: {
    eyebrow: 'Account approved',
    title: 'Add your bank details',
    body: 'Your documents are approved. Add the bank account where you want to receive payments for your bookings. We verify it and set up your payments, then pilgrims can pay you by card. This reminder shows until your bank account is added.',
  },
  settings: {
    eyebrow: 'Payouts',
    title: 'Payout details',
    body: 'Where we send the money from your bookings.',
  },
};

const STATUS = {
  pending:  { label: 'Pending verification', cls: 'bg-amber-50 text-amber-700 border-amber-200', Icon: Clock },
  approved: { label: 'Verified',             cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', Icon: CheckCircle2 },
  rejected: { label: 'Needs changes',        cls: 'bg-red-50 text-red-700 border-red-200', Icon: AlertCircle },
};

const inputCls = 'w-full px-3.5 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-600/30 disabled:bg-gray-50';
const fieldBorder = (err) => (err ? 'border-red-300 bg-red-50/40' : 'border-gray-200');

const Field = ({ label, hint, error, children }) => (
  <label className="block">
    <span className="block text-xs font-semibold text-gray-700 mb-1">{label}</span>
    {children}
    {error
      ? <span className="block text-xs text-red-600 mt-1">{error}</span>
      : hint ? <span className="block text-xs text-gray-400 mt-1">{hint}</span> : null}
  </label>
);

const StatusPill = ({ status }) => {
  const s = STATUS[status];
  if (!s) return null;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold ${s.cls}`}>
      <s.Icon className="h-3 w-3" />{s.label}
    </span>
  );
};

const OnFile = ({ detail, onReplace }) => (
  <div className="rounded-2xl border border-gray-200 p-4 space-y-2">
    <div className="flex items-center justify-between gap-2 flex-wrap">
      <p className="text-sm font-semibold text-gray-900">
        {detail.method === 'bank'
          ? `${detail.bankName} · ${detail.accountNumber} (${detail.currency})`
          : `${detail.channel === 'PHONE' ? 'Phone' : detail.channel === 'TILL' ? 'Till' : 'Paybill'} ${detail.number}`}
      </p>
      <StatusPill status={detail.status} />
    </div>
    {detail.method === 'bank' && <p className="text-xs text-gray-500">Account name: {detail.accountName}</p>}
    {detail.status === 'rejected' && detail.rejectionReason && (
      <p className="text-xs text-red-700 bg-red-50 rounded-lg px-3 py-2">Our team: {detail.rejectionReason}</p>
    )}
    {detail.status === 'pending' && (
      <p className="text-xs text-gray-500">We'll verify these details before sending any payout. This usually takes one working day.</p>
    )}
    <button type="button" onClick={onReplace} className="text-xs font-semibold underline" style={{ color: GREEN }}>
      {detail.status === 'rejected' ? 'Fix these details' : 'Replace these details'}
    </button>
  </div>
);

const digits = (v) => String(v || '').replace(/[^\d]/g, '');

// ── M-Pesa form ─────────────────────────────────────────────────────────────
const MpesaForm = ({ onSaved }) => {
  const [form, setForm] = useState({ channel: 'PAYBILL', number: '', accountRef: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const local = {};
    if (form.channel === 'PHONE') {
      if (!/^(?:\+?254|0)?[17]\d{8}$/.test(form.number.replace(/\s/g, ''))) local.number = 'Enter a Safaricom number like 0712 345 678';
    } else if (!/^\d{5,7}$/.test(digits(form.number))) {
      local.number = `${form.channel === 'TILL' ? 'Till' : 'Paybill'} number must be 5–7 digits`;
    }
    if (form.channel === 'PAYBILL' && !/^[A-Za-z0-9-]{1,13}$/.test(form.accountRef.trim())) local.accountRef = '1–13 letters or digits';
    if (Object.keys(local).length) { setErrors(local); return; }

    setSaving(true);
    try {
      const res = await saveMpesaPayoutDetails({
        channel: form.channel,
        number: form.number,
        ...(form.channel === 'PAYBILL' ? { accountRef: form.accountRef.trim() } : {}),
      });
      onSaved(res);
    } catch (err) {
      setErrors(err.data?.fields || {});
      setError(err.message || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" autoComplete="off">
      <div className="grid grid-cols-3 gap-2">
        {[['PAYBILL', 'Paybill'], ['TILL', 'Till (Buy Goods)'], ['PHONE', 'Phone number']].map(([v, label]) => (
          <button key={v} type="button"
            onClick={() => { setForm((f) => ({ ...f, channel: v, number: '', accountRef: '' })); setErrors({}); }}
            className={`px-3 py-2 rounded-xl text-xs font-semibold border transition-colors ${form.channel === v ? 'text-white border-transparent' : 'text-gray-700 border-gray-200 hover:bg-gray-50'}`}
            style={form.channel === v ? { background: GREEN } : undefined}>
            {label}
          </button>
        ))}
      </div>

      <Field
        label={form.channel === 'PHONE' ? 'Safaricom phone number' : form.channel === 'TILL' ? 'Till number' : 'Paybill (business) number'}
        hint={form.channel === 'PHONE' ? 'Must be registered for M-Pesa in the agency owner’s name.' : undefined}
        error={errors.number}>
        <input value={form.number} onChange={set('number')} inputMode="numeric" maxLength={16}
          placeholder={form.channel === 'PHONE' ? '0712 345 678' : form.channel === 'TILL' ? 'e.g. 123456' : 'e.g. 522522'}
          className={`${inputCls} ${fieldBorder(errors.number)}`} />
      </Field>

      {form.channel === 'PAYBILL' && (
        <Field label="Account number" hint="The account number customers enter when paying this Paybill." error={errors.accountRef}>
          <input value={form.accountRef} onChange={set('accountRef')} maxLength={13}
            className={`${inputCls} ${fieldBorder(errors.accountRef)}`} />
        </Field>
      )}

      {error && <p className="text-sm text-red-600 flex items-start gap-1.5"><AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />{error}</p>}

      <button disabled={saving} className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-60"
        style={{ background: `linear-gradient(135deg, ${GREEN}, #1a6b4a)` }}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
        Save M-Pesa details
      </button>
    </form>
  );
};

// ── Bank form ───────────────────────────────────────────────────────────────
const BankForm = ({ onSaved }) => {
  const [form, setForm] = useState({ currency: 'KES', bankCode: '', accountName: '', accountNumber: '', confirmNumber: '' });
  const [banks, setBanks] = useState([]);
  const [banksState, setBanksState] = useState('loading'); // loading | ready | error
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    setBanksState('loading');
    getPayoutBanks(form.currency)
      .then((res) => { if (alive) { setBanks(res.data || []); setBanksState('ready'); } })
      .catch(() => { if (alive) { setBanks([]); setBanksState('error'); } });
    return () => { alive = false; };
  }, [form.currency]);

  const set = (k) => (e) => { setForm((f) => ({ ...f, [k]: e.target.value })); setErrors((x) => ({ ...x, [k]: undefined })); };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    const local = {};
    if (!form.bankCode) local.bankCode = 'Choose your bank';
    if (form.accountName.trim().length < 2) local.accountName = 'Enter the account name exactly as the bank has it';
    const num = digits(form.accountNumber);
    if (!/^\d{6,20}$/.test(num)) local.accountNumber = 'Account number must be 6–20 digits';
    else if (num !== digits(form.confirmNumber)) local.confirmNumber = 'The account numbers do not match';
    if (Object.keys(local).length) { setErrors(local); return; }

    setSaving(true);
    try {
      const res = await saveBankPayoutDetails({
        currency: form.currency, bankCode: form.bankCode,
        accountName: form.accountName.trim(), accountNumber: num,
      });
      onSaved(res);
    } catch (err) {
      setErrors(err.data?.fields || {});
      setError(err.message || 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4" autoComplete="off">
      <div className="grid grid-cols-3 gap-3">
        <Field label="Currency" error={errors.currency}>
          <select value={form.currency} onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value, bankCode: '' }))}
            className={`${inputCls} ${fieldBorder(errors.currency)}`}>
            <option value="KES">KES</option>
            <option value="USD">USD</option>
          </select>
        </Field>
        <div className="col-span-2">
          <Field label="Bank" error={errors.bankCode || (banksState === 'error' ? 'Bank list unavailable right now. Try again shortly, or use M-Pesa.' : undefined)}>
            <select value={form.bankCode} onChange={set('bankCode')} disabled={banksState !== 'ready'}
              className={`${inputCls} ${fieldBorder(errors.bankCode)}`}>
              <option value="">{banksState === 'loading' ? 'Loading banks…' : 'Select your bank'}</option>
              {banks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
          </Field>
        </div>
      </div>

      <Field label="Account name" hint="Exactly as it appears on your bank statement." error={errors.accountName}>
        <input value={form.accountName} onChange={set('accountName')} maxLength={100}
          className={`${inputCls} ${fieldBorder(errors.accountName)}`} />
      </Field>

      <div className="grid sm:grid-cols-2 gap-3">
        <Field label="Account number" error={errors.accountNumber}>
          <input value={form.accountNumber} onChange={set('accountNumber')} inputMode="numeric" maxLength={30}
            className={`${inputCls} font-mono ${fieldBorder(errors.accountNumber)}`} />
        </Field>
        <Field label="Confirm account number" error={errors.confirmNumber}>
          <input value={form.confirmNumber} onChange={set('confirmNumber')} inputMode="numeric" maxLength={30}
            onPaste={(e) => e.preventDefault()}
            className={`${inputCls} font-mono ${fieldBorder(errors.confirmNumber)}`} />
        </Field>
      </div>

      {error && <p className="text-sm text-red-600 flex items-start gap-1.5"><AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />{error}</p>}

      <button disabled={saving || banksState !== 'ready'} className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold text-white disabled:opacity-60"
        style={{ background: `linear-gradient(135deg, ${GREEN}, #1a6b4a)` }}>
        {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Lock className="h-4 w-4" />}
        Save bank details
      </button>
    </form>
  );
};

// ── Modal ───────────────────────────────────────────────────────────────────
export default function PayoutDetailsModal({ isOpen, onClose, onSaved, context = 'settings' }) {
  const [details, setDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [tab, setTab] = useState('mpesa');
  const [editing, setEditing] = useState({ bank: false, mpesa: false });
  const [justSaved, setJustSaved] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      const res = await getMyPayoutDetails();
      setDetails(res.data);
      return res.data;
    } catch (err) {
      setLoadError(err.message || 'Could not load your payout details');
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    setEditing({ bank: false, mpesa: false });
    setJustSaved('');
    if (context === 'required') setTab('bank');
    load();
  }, [isOpen, load, context]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const copy = COPY[context] || COPY.settings;
  const current = details?.[tab] || null;
  const showForm = !current || editing[tab];

  const handleSaved = async (res) => {
    setJustSaved(res?.message || 'Saved.');
    setEditing((e) => ({ ...e, [tab]: false }));
    const fresh = await load();
    if (fresh) onSaved?.(fresh);
  };

  const otherMissing = useMemo(() => {
    if (!details) return null;
    if (tab === 'mpesa' && !details.bank) return 'bank';
    if (tab === 'bank' && !details.mpesa) return 'mpesa';
    return null;
  }, [details, tab]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4"
      style={{ background: 'rgba(5,20,12,0.65)', backdropFilter: 'blur(8px)' }}
      role="dialog" aria-modal="true" aria-labelledby="payout-modal-title">
      <div className="w-full max-w-lg bg-white rounded-3xl flex flex-col max-h-[92vh]"
        style={{ border: '1px solid #C8DFC8', boxShadow: '0 24px 80px rgba(13,61,43,0.18)' }}>
        <div className="flex items-start justify-between px-6 pt-5 pb-3">
          <div>
            <p className="text-xs font-bold tracking-widest uppercase mb-1" style={{ color: GOLD }}>{copy.eyebrow}</p>
            <h2 id="payout-modal-title" className="text-lg font-bold" style={{ color: GREEN }}>{copy.title}</h2>
            <p className="text-sm text-gray-500 mt-1">{copy.body}</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-6 flex gap-2">
          {[['mpesa', 'M-Pesa', Smartphone], ['bank', 'Bank account', Landmark]].map(([id, label, Icon]) => (
            <button key={id} type="button" onClick={() => { setTab(id); setJustSaved(''); }}
              className={`flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl text-sm font-semibold border transition-colors ${tab === id ? 'border-transparent text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
              style={tab === id ? { background: GREEN } : undefined}>
              <Icon className="h-4 w-4" />{label}
              {details?.[id] && <StatusPill status={details[id].status} />}
            </button>
          ))}
        </div>

        <div className="px-6 py-5 overflow-y-auto flex-1">
          {loading && !details ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
          ) : loadError ? (
            <div className="text-sm text-red-600 flex items-start gap-2">
              <AlertCircle className="h-4 w-4 mt-0.5" /><span>{loadError} <button className="underline" onClick={load}>Retry</button></span>
            </div>
          ) : (
            <div className="space-y-4">
              {justSaved && (
                <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">
                  <CheckCircle2 className="h-4 w-4 mt-0.5 flex-shrink-0" /><span>{justSaved}</span>
                </div>
              )}
              {current && !editing[tab] && (
                <OnFile detail={current} onReplace={() => { setEditing((e) => ({ ...e, [tab]: true })); setJustSaved(''); }} />
              )}
              {showForm && (tab === 'mpesa' ? <MpesaForm onSaved={handleSaved} /> : <BankForm onSaved={handleSaved} />)}
              {justSaved && otherMissing && (
                <button type="button" onClick={() => { setTab(otherMissing); setJustSaved(''); }}
                  className="text-sm font-semibold underline" style={{ color: GREEN }}>
                  Also add {otherMissing === 'bank' ? 'a bank account' : 'M-Pesa'} (optional)
                </button>
              )}
            </div>
          )}
        </div>

        <div className="px-6 py-4 flex items-center justify-between gap-3" style={{ borderTop: '1px solid #E0EFE0' }}>
          <p className="text-[11px] text-gray-400 flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5" /> Encrypted and verified by our team before use
          </p>
          <button type="button" onClick={onClose}
            className="px-4 py-2 rounded-xl text-sm font-semibold"
            style={{ color: GREEN, background: '#F0F8F0', border: '1px solid #C8DFC8' }}>
            {context === 'required' ? (details?.bank && details.bank.status !== 'rejected' ? 'Done' : 'Remind me later') : (details?.hasAny ? 'Done' : 'Remind me later')}
          </button>
        </div>
      </div>
    </div>
  );
}

// "Pay in bits" deposit form. Used in the booking flow (new plan) and in the
// dashboard (another payment on an existing plan).
//   Card   → Paystack checkout; the pilgrim comes back to /payment-plans/callback.
//            Kenyan cards pay the amount only; international cards +1.3%
//            (higher processing cost), explained before paying.
//   M-Pesa → Safaricom Daraja STK push to the pilgrim's phone; we wait here
//            and poll the backend until Safaricom confirms. The pilgrim pays
//            the M-Pesa transaction fee on top (bands from the server).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Loader2, ShieldCheck, Info, CreditCard, CalendarClock, Smartphone, CheckCircle2, XCircle } from 'lucide-react';
import {
  createPlan, startPlanDeposit, verifyPlanDeposit, planError, fmtKes, fmtDate, feeFor, mpesaFeeFor, rememberCheckout,
} from './paymentPlansApi';

const MAX_CHARGE = { mpesa: 250_000, card: 1_000_000 };
const POLL_MS = 4000;
const POLL_FOR_MS = 150_000;

/** 07xx / 01xx / +2547xx / 7xx → 2547xxxxxxxx, or null (mirrors the backend). */
const normalisePhone = (raw) => {
  const d = String(raw || '').replace(/\D/g, '');
  let out = null;
  if (d.startsWith('254') && d.length === 12) out = d;
  else if (d.startsWith('0') && d.length === 10) out = `254${d.slice(1)}`;
  else if ((d.startsWith('7') || d.startsWith('1')) && d.length === 9) out = `254${d}`;
  return out && /^254[17]\d{8}$/.test(out) ? out : null;
};
const localPhone = (raw) => {
  const n = normalisePhone(raw);
  return n ? `0${n.slice(3)}` : '';
};

export default function PayInBitsForm({ mode = 'new', packageId, packageName, travelers, plan, config, onCancel, onPaid }) {
  const totalKes = mode === 'new' ? Number(config?.totalKes) : Number(plan?.totalKes);
  const paidKes = mode === 'new' ? 0 : Number(plan?.paidKes || 0);
  const deadline = mode === 'new' ? config?.deadline : plan?.deadline;
  const balance = Math.max(0, Math.ceil(totalKes - paidKes));
  const fees = { cardPct: 0, mpesaPct: 0, intlCardPct: 1.3, ...(config?.fees || {}) };
  const available = config?.channels || { mpesa: true, card: true };

  const minKes = useMemo(() => {
    if (paidKes <= 0) {
      const first = config?.minFirstDepositKes
        ?? Math.max(config?.minDepositKes || 1000, Math.ceil((totalKes * (config?.minFirstPct ?? 10)) / 100));
      return Math.min(first, balance);
    }
    return Math.min(config?.minDepositKes || 1000, balance);
  }, [config, totalKes, paidKes, balance]);

  const [channel, setChannel] = useState(available.mpesa !== false ? 'mpesa' : 'card');
  const [amount, setAmount] = useState(String(minKes || ''));
  const [phone, setPhone] = useState(localPhone(config?.phone));
  const [cardRegion, setCardRegion] = useState('local');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // M-Pesa prompt state: null | { phase: 'waiting'|'success'|'failed'|'slow', reference, message, receiptNo }
  const [stk, setStk] = useState(null);
  const pollRef = useRef(null);

  useEffect(() => () => clearTimeout(pollRef.current), []);

  const pct = channel === 'mpesa' ? fees.mpesaPct : cardRegion === 'international' ? fees.intlCardPct : fees.cardPct;
  const value = Math.round(Number(String(amount).replace(/[^\d]/g, '')) || 0);
  const mpesaB = channel === 'mpesa' ? mpesaFeeFor(value, config?.mpesaFeeBands) : null;
  const b = channel === 'mpesa' ? (mpesaB || { principal: value, fee: 0, total: value }) : feeFor(value, pct);
  const feeLabel = channel === 'mpesa' ? 'M-Pesa transaction fee' : `International card charge (${pct}%)`;
  const mpesaPhone = normalisePhone(phone);

  const problem =
    !value ? 'Enter an amount.'
      : value < minKes ? `The ${paidKes <= 0 ? 'first payment' : 'minimum payment'} is ${fmtKes(minKes)}.`
        : value > balance ? `Your balance is ${fmtKes(balance)}.`
          : b.total > MAX_CHARGE[channel] ? `${channel === 'mpesa' ? 'M-Pesa' : 'Card'} payments are limited to ${fmtKes(MAX_CHARGE[channel])} each including the fee. Pay in smaller parts.`
            : channel === 'mpesa' && !mpesaB ? 'M-Pesa is not available for this amount right now. Please pay by card.'
            : channel === 'mpesa' && !mpesaPhone ? 'Enter the Safaricom number that will pay, e.g. 0712 345 678.'
              : null;

  const quick = [...new Set([minKes, Math.ceil(balance / 4), Math.ceil(balance / 2), balance])]
    .filter((v) => v >= minKes && v <= balance && v > 0);

  const poll = (reference, startedAt) => {
    pollRef.current = setTimeout(async () => {
      try {
        const r = await verifyPlanDeposit(reference);
        if (r?.status === 'SUCCESS') {
          setStk({ phase: 'success', reference, receiptNo: r.receiptNo, plan: r.plan });
          onPaid?.(r.plan);
          return;
        }
        if (r?.status === 'FAILED') {
          setStk({ phase: 'failed', reference, message: r.message || 'The M-Pesa payment was not completed. No money was taken.' });
          return;
        }
      } catch (err) {
        const d = err?.data || err?.response?.data;
        if (d?.status === 'FAILED') {
          setStk({ phase: 'failed', reference, message: d.message || 'The M-Pesa payment was not completed. No money was taken.' });
          return;
        }
        // Network hiccup or rate limit: keep waiting.
      }
      if (Date.now() - startedAt > POLL_FOR_MS) { setStk((s) => ({ ...s, phase: 'slow' })); return; }
      poll(reference, startedAt);
    }, POLL_MS);
  };

  const pay = async () => {
    if (problem || !agree || busy) return;
    setBusy(true);
    setError('');
    try {
      let planId = plan?.id;
      if (mode === 'new') {
        const created = await createPlan({ packageId, travelers });
        if (!created?.success) throw new Error(created?.message || 'Could not start the payment plan.');
        planId = created.data.id;
      }
      const res = await startPlanDeposit(planId, {
        amountKes: value, channel,
        phone: channel === 'mpesa' ? mpesaPhone : undefined,
        cardRegion: channel === 'card' ? cardRegion : undefined,
      });
      if (!res?.success) throw new Error(res?.message || 'Could not start the payment.');
      if (res.mode === 'mpesa') {
        setStk({ phase: 'waiting', reference: res.reference, message: res.message });
        setBusy(false);
        poll(res.reference, Date.now());
        return;
      }
      if (!res.authorizationUrl) throw new Error('Could not start the payment.');
      rememberCheckout({ planId, reference: res.reference, packageName });
      window.location.assign(res.authorizationUrl);
    } catch (err) {
      setError(planError(err, 'Could not start the payment. Please try again.'));
      setBusy(false);
    }
  };

  if (mode === 'existing' && plan?.status === 'OVERDUE') {
    return (
      <div className="space-y-4">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
          The deadline for this payment plan has passed. The {fmtKes(paidKes)} you paid is safe:
          open <strong>Payment Plans</strong> in your dashboard to move it to another package.
        </div>
        <div className="flex flex-col-reverse sm:flex-row gap-2">
          {onCancel && <button type="button" onClick={onCancel} className="rounded-xl border border-gray-200 px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50">Back</button>}
          <a href="/client/dashboard?tab=plans" className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-center text-sm font-semibold text-white">Open my payment plans</a>
        </div>
      </div>
    );
  }

  // ── Waiting for / result of the M-Pesa prompt ─────────────────────────────
  if (stk) {
    const toPlans = () => {
      if (mode === 'new') window.location.assign('/client/dashboard?tab=plans');
      else onCancel?.();
    };
    return (
      <div className="space-y-4 text-center" aria-live="polite">
        {stk.phase === 'waiting' && (
          <>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-50"><Smartphone className="h-7 w-7 text-emerald-600" /></div>
            <p className="text-lg font-semibold text-gray-900">Check your phone</p>
            <p className="text-sm text-gray-600">
              We sent an M-Pesa prompt to <strong>{localPhone(mpesaPhone)}</strong> for <strong>{fmtKes(b.total)}</strong>.
              Enter your M-Pesa PIN to complete the payment.
            </p>
            <p className="flex items-center justify-center gap-2 text-sm text-gray-500"><Loader2 className="h-4 w-4 animate-spin" /> Waiting for Safaricom to confirm…</p>
            <p className="text-xs text-gray-400">Safaricom's usual M-Pesa transaction charge applies on your side.</p>
          </>
        )}
        {stk.phase === 'success' && (
          <>
            <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />
            <p className="text-lg font-semibold text-gray-900">Payment received</p>
            <p className="text-sm text-gray-600">
              {fmtKes(b.principal)} has been added to your package.{stk.receiptNo ? ` Receipt ${stk.receiptNo}.` : ''} We have sent the receipt to your email.
            </p>
            <button type="button" onClick={toPlans} className="w-full rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white">
              {mode === 'new' ? 'Open my payment plans' : 'Done'}
            </button>
          </>
        )}
        {stk.phase === 'failed' && (
          <>
            <XCircle className="mx-auto h-14 w-14 text-red-500" />
            <p className="text-lg font-semibold text-gray-900">Payment not completed</p>
            <p className="text-sm text-gray-600">{stk.message}</p>
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              {onCancel && <button type="button" onClick={onCancel} className="rounded-xl border border-gray-200 px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50">Close</button>}
              <button type="button" onClick={() => setStk(null)} className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white">Try again</button>
            </div>
          </>
        )}
        {stk.phase === 'slow' && (
          <>
            <Info className="mx-auto h-12 w-12 text-amber-500" />
            <p className="text-lg font-semibold text-gray-900">Still waiting for Safaricom</p>
            <p className="text-sm text-gray-600">
              If you entered your PIN and money left your M-Pesa, the payment will show in <strong>Payment Plans</strong> within a few minutes
              and we will email your receipt. Do not pay again until it appears.
            </p>
            <div className="flex flex-col-reverse sm:flex-row gap-2">
              <button type="button" onClick={() => { setStk({ ...stk, phase: 'waiting' }); poll(stk.reference, Date.now()); }}
                className="rounded-xl border border-gray-200 px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50">Check again</button>
              <button type="button" onClick={toPlans} className="flex-1 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white">
                {mode === 'new' ? 'Open my payment plans' : 'Close'}
              </button>
            </div>
          </>
        )}
      </div>
    );
  }

  const options = [
    { id: 'mpesa', label: 'M-Pesa', note: 'M-Pesa transaction fee added' },
    { id: 'card', label: 'Card', note: `Kenyan cards: no extra charge` },
  ].filter((o) => available[o.id] !== false);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-emerald-100 bg-emerald-50/60 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700">Package price</p>
            <p className="text-xl font-bold text-gray-900">{fmtKes(totalKes)}</p>
            {packageName && <p className="text-xs text-gray-500 mt-0.5 line-clamp-2">{packageName}</p>}
          </div>
          <div className="text-right flex-shrink-0">
            <p className="text-xs text-gray-500 flex items-center justify-end gap-1"><CalendarClock className="h-3.5 w-3.5" /> Pay in full by</p>
            <p className="text-sm font-semibold text-gray-900">{fmtDate(deadline)}</p>
            {paidKes > 0 && <p className="text-xs text-emerald-700 mt-1">Paid {fmtKes(paidKes)} · Balance {fmtKes(balance)}</p>}
          </div>
        </div>
      </div>

      <div>
        <p className="text-sm font-medium text-gray-700 mb-2">Pay with</p>
        <div className={`grid gap-2 ${options.length > 1 ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {options.map((o) => (
            <button key={o.id} type="button" onClick={() => setChannel(o.id)}
              className={`rounded-xl border-2 px-3 py-2.5 text-left transition-colors ${channel === o.id ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200 hover:border-gray-300'}`}>
              <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">
                {o.id === 'card' ? <CreditCard className="h-4 w-4" /> : <span className="text-[9px] font-black leading-none text-green-700">M-PESA</span>}
                {o.label}
              </span>
              <span className="block text-[11px] text-gray-500 mt-0.5">{o.note}</span>
            </button>
          ))}
        </div>
      </div>

      {channel === 'card' && (
        <div>
          <p className="text-sm font-medium text-gray-700 mb-2">Where was your card issued?</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { id: 'local', label: 'Kenyan card', note: 'No extra charge' },
              { id: 'international', label: 'International card', note: `+${fees.intlCardPct}% card charge` },
            ].map((o) => (
              <button key={o.id} type="button" onClick={() => setCardRegion(o.id)}
                className={`rounded-xl border-2 px-3 py-2 text-left transition-colors ${cardRegion === o.id ? 'border-emerald-500 bg-emerald-50' : 'border-gray-200 hover:border-gray-300'}`}>
                <span className="block text-sm font-semibold text-gray-900">{o.label}</span>
                <span className="block text-[11px] text-gray-500 mt-0.5">{o.note}</span>
              </button>
            ))}
          </div>
          {cardRegion === 'international' && (
            <div className="mt-2 flex gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800" role="note">
              <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
              <p>
                Cards issued outside Kenya cost more to process: the card networks charge higher fees for international payments.
                To cover this, an extra <strong>{fees.intlCardPct}%</strong> ({fmtKes(feeFor(value, fees.intlCardPct).fee)}) is added to this payment.
                It does not count toward your package and is not refundable. Paying by M-Pesa or a Kenyan card avoids it.
              </p>
            </div>
          )}
        </div>
      )}

      {channel === 'mpesa' && (
        <div>
          <label className="text-sm font-medium text-gray-700" htmlFor="pib-phone">M-Pesa number</label>
          <input id="pib-phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="0712 345 678" value={phone}
            onChange={(e) => setPhone(e.target.value.replace(/[^\d+ ]/g, '').slice(0, 16))}
            className="mt-1 w-full rounded-xl border border-gray-200 px-4 py-3 text-base focus:outline-none focus:ring-2 focus:ring-emerald-500" />
          <p className="mt-1 text-xs text-gray-500">You will get a prompt on this phone to enter your M-Pesa PIN.</p>
        </div>
      )}

      <div>
        <label className="text-sm font-medium text-gray-700" htmlFor="pib-amount">Amount toward the package (KES)</label>
        <input id="pib-amount" inputMode="numeric" autoComplete="off" value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/[^\d]/g, '').slice(0, 9))}
          className="mt-1 w-full rounded-xl border border-gray-200 px-4 py-3 text-lg font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500" />
        <div className="mt-2 flex flex-wrap gap-2">
          {quick.map((v) => (
            <button key={v} type="button" onClick={() => setAmount(String(v))}
              className="rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-600 hover:border-emerald-400 hover:text-emerald-700">
              {v === balance ? `Full balance ${fmtKes(v)}` : fmtKes(v)}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-gray-500">Minimum {fmtKes(minKes)}{paidKes <= 0 ? ' for the first payment' : ''}. You can pay the rest in as many parts as you like before the deadline.</p>
      </div>

      <div className="rounded-xl border border-gray-100 bg-gray-50 p-3 text-sm">
        <div className="flex justify-between text-gray-600"><span>Toward your package</span><span>{fmtKes(b.principal)}</span></div>
        {b.fee > 0 && <div className="flex justify-between text-gray-600"><span>{feeLabel}</span><span>{fmtKes(b.fee)}</span></div>}
        <div className="mt-1 flex justify-between border-t border-gray-200 pt-1 font-semibold text-gray-900"><span>You pay now</span><span>{fmtKes(b.total)}</span></div>
        {channel === 'mpesa' && (
          <p className="mt-2 text-[11px] text-gray-500">The M-Pesa transaction fee is paid on top of your payment and does not count toward the package price. It is not refundable.</p>
        )}
      </div>

      <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
        <Info className="h-4 w-4 flex-shrink-0 mt-0.5" />
        <p>
          Umrah Market holds your money until the package is fully paid; then your booking is confirmed and the agent is paid.
          If you have not paid in full by <strong>{fmtDate(deadline)}</strong>,
          your money is not lost: it is moved to another Umrah package of your choice.
        </p>
      </div>

      <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500" />
        <span>I understand the {b.fee > 0 ? `${channel === 'mpesa' ? 'M-Pesa transaction fee' : 'international card charge'} and the ` : ''}deadline above.</span>
      </label>

      {(error || (value > 0 && problem)) && <p className="text-sm text-red-600">{error || problem}</p>}

      <div className="flex flex-col-reverse sm:flex-row gap-2">
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={busy}
            className="rounded-xl border border-gray-200 px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">Back</button>
        )}
        <button type="button" onClick={pay} disabled={!!problem || !agree || busy}
          className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-3 text-sm font-semibold text-white shadow-md disabled:opacity-50 disabled:cursor-not-allowed">
          {busy
            ? <><Loader2 className="h-4 w-4 animate-spin" /> {channel === 'mpesa' ? 'Sending M-Pesa prompt…' : 'Opening Paystack…'}</>
            : <>{channel === 'mpesa' ? `Send M-Pesa prompt for ${fmtKes(b.total)}` : `Pay ${fmtKes(b.total)} by card`}</>}
        </button>
      </div>
      <p className="flex items-center justify-center gap-1 text-center text-[11px] text-gray-400">
        <ShieldCheck className="h-3.5 w-3.5 flex-shrink-0" />
        {channel === 'mpesa' ? 'M-Pesa goes straight to Umrah Market\'s paybill. We never see your PIN.' : 'Card payments are secured by Paystack. We never see your card details.'}
      </p>
    </div>
  );
}

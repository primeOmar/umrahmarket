// /payment-plans/callback — Paystack sends the pilgrim back here after a
// payment-plan deposit (?reference=…&trxref=…&plan=…). The backend asks
// Paystack server-to-server; the query string alone is never trusted.
import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { CheckCircle2, Loader2, XCircle, Clock, PartyPopper } from 'lucide-react';
import AuthModal from '../components/AuthModal';
import { setPostAuthRedirect } from '../utils/postAuthRedirect';
import { verifyPlanDeposit, planError, fmtKes, fmtDate, recallCheckout, forgetCheckout } from './paymentPlansApi';

const POLL_MS = 3000;
const MAX_WAIT_MS = 60_000;
const PLANS_PATH = '/client/dashboard?tab=plans';

export default function PaymentPlanCallback({ currentUser, authReady, onAuthSuccess }) {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const reference = params.get('reference') || params.get('trxref') || recallCheckout()?.reference || '';

  const [state, setState] = useState({ phase: 'checking' });
  const [showAuth, setShowAuth] = useState(false);
  const startedRef = useRef(0);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!authReady || !currentUser || !reference) return undefined;
    let cancelled = false;
    startedRef.current = Date.now();

    const check = async () => {
      try {
        const r = await verifyPlanDeposit(reference);
        if (cancelled) return;
        if (r.status === 'SUCCESS') {
          forgetCheckout();
          setState({ phase: 'success', plan: r.plan, receiptNo: r.receiptNo });
          return;
        }
        if (r.status === 'FAILED') {
          forgetCheckout();
          setState({ phase: 'failed', message: r.message });
          return;
        }
      } catch (err) {
        if (cancelled) return;
        const status = err?.status || err?.response?.status;
        if (status === 404 || status === 400) {
          setState({ phase: 'failed', message: planError(err) });
          return;
        }
      }
      if (Date.now() - startedRef.current > MAX_WAIT_MS) {
        setState({ phase: 'pending' });
        return;
      }
      timerRef.current = setTimeout(check, POLL_MS);
    };

    check();
    return () => { cancelled = true; clearTimeout(timerRef.current); };
  }, [authReady, currentUser, reference]);

  const card = (children) => (
    <div className="flex min-h-[70vh] items-center justify-center bg-gray-50 px-4 py-10">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 sm:p-8 text-center shadow-lg">{children}</div>
    </div>
  );
  const backBtn = (label) => (
    <Link to={PLANS_PATH} className="mt-6 inline-block w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white">{label}</Link>
  );

  if (!authReady) return card(<Loader2 className="mx-auto h-8 w-8 animate-spin text-emerald-600" />);

  if (!reference) {
    return card(
      <>
        <XCircle className="mx-auto h-12 w-12 text-red-500" />
        <p className="mt-4 text-lg font-bold text-gray-900">Payment reference missing</p>
        <p className="mt-2 text-sm text-gray-600">If you completed a payment it will still be added to your plan automatically, and you will get a receipt by email.</p>
        {backBtn('Go to my payment plans')}
      </>
    );
  }

  if (!currentUser) {
    return card(
      <>
        <Clock className="mx-auto h-12 w-12 text-amber-500" />
        <p className="mt-4 text-lg font-bold text-gray-900">Please sign in to confirm your payment</p>
        <p className="mt-2 text-sm text-gray-600">Your session ended while you were paying. Sign in and we will confirm it straight away.</p>
        <button
          type="button"
          onClick={() => { setPostAuthRedirect(`${location.pathname}${location.search}`); setShowAuth(true); }}
          className="mt-6 w-full rounded-xl bg-emerald-600 py-3 text-sm font-semibold text-white"
        >
          Sign in
        </button>
        {showAuth && (
          <AuthModal onClose={() => setShowAuth(false)} onAuthSuccess={(user) => { setShowAuth(false); onAuthSuccess?.(user); }} />
        )}
      </>
    );
  }

  if (state.phase === 'success') {
    const p = state.plan;
    const done = p?.status === 'COMPLETED';
    return card(
      <>
        {done ? <PartyPopper className="mx-auto h-14 w-14 text-emerald-600" /> : <CheckCircle2 className="mx-auto h-14 w-14 text-emerald-600" />}
        <p className="mt-4 text-xl font-extrabold text-gray-900">{done ? 'Mabrook! Your package is fully paid' : 'Alhamdulillah! Payment received'}</p>
        {p?.packageName && <p className="mt-1 text-sm text-gray-500 line-clamp-2">{p.packageName}</p>}
        {p && (
          <div className="mt-4 rounded-2xl bg-emerald-50 p-4 text-left text-sm">
            <div className="flex justify-between"><span className="text-gray-600">Paid so far</span><span className="font-semibold">{fmtKes(p.paidKes)}</span></div>
            <div className="flex justify-between"><span className="text-gray-600">Package price</span><span className="font-semibold">{fmtKes(p.totalKes)}</span></div>
            {!done && <div className="flex justify-between"><span className="text-gray-600">Balance</span><span className="font-semibold">{fmtKes(p.balanceKes)}</span></div>}
            {!done && <div className="flex justify-between"><span className="text-gray-600">Pay in full by</span><span className="font-semibold">{fmtDate(p.deadline)}</span></div>}
            <div className="mt-3 h-2.5 rounded-full bg-white overflow-hidden">
              <div className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-amber-400" style={{ width: `${Math.max(3, p.percent)}%` }} />
            </div>
          </div>
        )}
        <p className="mt-3 text-xs text-gray-500">
          {done ? 'Your booking is confirmed. Your agent will be in touch about your travel arrangements.' : `Receipt ${state.receiptNo || ''} has been sent to your email.`}
        </p>
        {backBtn(done ? 'View my booking' : 'Back to my payment plans')}
      </>
    );
  }

  if (state.phase === 'failed') {
    return card(
      <>
        <XCircle className="mx-auto h-14 w-14 text-red-500" />
        <p className="mt-4 text-lg font-bold text-gray-900">The payment did not go through</p>
        <p className="mt-2 text-sm text-gray-600">{state.message || 'No money was taken. You can try again from your payment plans.'}</p>
        {backBtn('Try again')}
      </>
    );
  }

  if (state.phase === 'pending') {
    return card(
      <>
        <Clock className="mx-auto h-14 w-14 text-amber-500" />
        <p className="mt-4 text-lg font-bold text-gray-900">Still confirming your payment</p>
        <p className="mt-2 text-sm text-gray-600">This can take a few minutes. We will add it to your plan automatically and email your receipt as soon as it is confirmed.</p>
        {backBtn('Go to my payment plans')}
      </>
    );
  }

  return card(
    <>
      <Loader2 className="mx-auto h-10 w-10 animate-spin text-emerald-600" />
      <p className="mt-4 text-lg font-bold text-gray-900">Confirming your payment…</p>
      <p className="mt-2 text-sm text-gray-600">Please don't close this page.</p>
    </>
  );
}

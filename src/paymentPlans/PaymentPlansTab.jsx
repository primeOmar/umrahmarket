// Client dashboard → "Payment Plans": packages being paid in bits.
// See how much is paid, add another payment (Paystack), download receipts,
// and move the money to another package if the deadline passes.
import React, { useCallback, useEffect, useState } from 'react';
import {
  Loader2, Plus, Receipt, ChevronDown, ChevronUp, CalendarClock, CheckCircle2, AlertTriangle, ArrowRightLeft, X, Download, RefreshCw,
} from 'lucide-react';
import PayInBitsForm from './PayInBitsForm';
import {
  listPlans, getPlan, getPlanConfig, transferPlan, downloadPlanReceipt, planError, fmtKes, fmtDate,
} from './paymentPlansApi';

const STATUS = {
  ACTIVE:      { label: 'Paying',          cls: 'bg-emerald-100 text-emerald-700' },
  COMPLETED:   { label: 'Fully paid',      cls: 'bg-blue-100 text-blue-700' },
  OVERDUE:     { label: 'Deadline passed', cls: 'bg-amber-100 text-amber-800' },
  TRANSFERRED: { label: 'Moved',           cls: 'bg-gray-100 text-gray-600' },
  CANCELLED:   { label: 'Cancelled',       cls: 'bg-gray-100 text-gray-600' },
};

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', onKey); };
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-label={title} className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white p-5 sm:p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-lg font-bold text-gray-900">{title}</h3>
          <button onClick={onClose} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function Receipts({ planId }) {
  const [txs, setTxs] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    getPlan(planId)
      .then((r) => { if (!cancelled) setTxs(r?.data?.transactions || []); })
      .catch((err) => { if (!cancelled) setError(planError(err, 'Could not load your payments.')); });
    return () => { cancelled = true; };
  }, [planId]);

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!txs) return <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />;
  const shown = txs.filter((t) => t.status === 'SUCCESS' && t.kind !== 'TRANSFER_OUT');
  const pending = txs.filter((t) => t.status === 'PENDING');
  return (
    <div className="space-y-2">
      {pending.length > 0 && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{pending.length} payment{pending.length > 1 ? 's are' : ' is'} still being confirmed. It will appear here once the payment is confirmed.</p>
      )}
      {shown.length === 0 && <p className="text-sm text-gray-500">No payments yet.</p>}
      {shown.map((t) => (
        <div key={t.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gray-100 px-3 py-2">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-gray-900">{fmtKes(t.principalKes)}{t.kind === 'TRANSFER_IN' ? ' (moved from another plan)' : ''}</p>
            <p className="text-[11px] text-gray-500">
              {fmtDate(t.paidAt)} · {t.receiptNo}{t.kind === 'DEPOSIT' ? ` · ${t.channel === 'mpesa' ? `M-Pesa${t.mpesaReceipt ? ` ${t.mpesaReceipt}` : ''}` : t.cardRegion === 'international' ? 'International card' : 'Card'}${t.feeKes > 0 ? ` · ${t.channel === 'mpesa' ? 'M-Pesa fee' : 'card charge'} ${fmtKes(t.feeKes)}` : ''}` : ''}
            </p>
          </div>
          <button
            onClick={async () => { setBusyId(t.id); try { await downloadPlanReceipt(t.id, t.receiptNo); } catch (err) { setError(planError(err, 'Could not download the receipt.')); } finally { setBusyId(null); } }}
            className="flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
          >
            {busyId === t.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} Receipt
          </button>
        </div>
      ))}
    </div>
  );
}

function TransferForm({ plan, packages, onDone, onCancel }) {
  const options = (packages || []).filter((p) => p.id !== plan.packageId);
  const [packageId, setPackageId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    if (!packageId || busy) return;
    setBusy(true);
    setError('');
    try {
      const r = await transferPlan(plan.id, { packageId, travelers: plan.travelers || undefined });
      if (!r?.success) throw new Error(r?.message);
      onDone(r.data);
    } catch (err) {
      setError(planError(err, 'Could not move your money.'));
      setBusy(false);
    }
  };
  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">
        All <strong>{fmtKes(plan.paidKes)}</strong> you paid will move to the package you choose. If it costs more, you pay the balance before its new deadline.
      </p>
      {options.length === 0 ? (
        <p className="rounded-xl bg-gray-50 p-3 text-sm text-gray-500">No other packages are available right now. Please check again soon.</p>
      ) : (
        <select value={packageId} onChange={(e) => setPackageId(e.target.value)}
          className="w-full rounded-xl border border-gray-200 px-3 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500">
          <option value="">Choose a package…</option>
          {options.map((p) => (
            <option key={p.id} value={p.id}>{p.name}{p.agent_name || p.agentName ? ` — ${p.agent_name || p.agentName}` : ''}</option>
          ))}
        </select>
      )}
      {error && <p className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-col-reverse sm:flex-row gap-2">
        <button onClick={onCancel} disabled={busy} className="rounded-xl border border-gray-200 px-4 py-3 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
        <button onClick={submit} disabled={!packageId || busy}
          className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRightLeft className="h-4 w-4" />} Move my money
        </button>
      </div>
    </div>
  );
}

export default function PaymentPlansTab({ packages, onBrowse, darkMode }) {
  const [plans, setPlans] = useState(null);
  const [config, setConfig] = useState(null);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null);         // plan id with receipts expanded
  const [payFor, setPayFor] = useState(null);     // plan
  const [moveFor, setMoveFor] = useState(null);   // plan
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const [r, c] = await Promise.all([listPlans(), getPlanConfig().catch(() => null)]);
      setPlans(r?.data || []);
      setConfig(c?.data || null);
    } catch (err) {
      setError(planError(err, 'Could not load your payment plans.'));
      setPlans([]);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const card = darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200';
  const title = darkMode ? 'text-white' : 'text-gray-900';

  if (!plans) return <div className="flex justify-center py-16"><Loader2 className="h-6 w-6 animate-spin text-emerald-600" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className={`text-xl font-bold ${title}`}>Payment Plans</h2>
          <p className="text-sm text-gray-500 mt-0.5">Pay a deposit on your Umrah package now and the rest before the deadline. Your booking is confirmed once it is fully paid.</p>
        </div>
        <button onClick={load} className="flex items-center gap-1.5 rounded-xl border border-gray-200 px-3 py-2 text-sm text-gray-600 hover:bg-gray-50">
          <RefreshCw className="h-4 w-4" /> Refresh
        </button>
      </div>

      {error && <p className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
      {notice && <p className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{notice}</p>}

      {plans.length === 0 && (
        <div className={`rounded-2xl border p-6 text-center ${card}`}>
          <p className={`font-semibold ${title}`}>No payment plans yet</p>
          <p className="mt-1 text-sm text-gray-500">Choose a package, tap <strong>Book</strong>, then choose <strong>Pay deposit</strong> at the payment step. Pay a deposit now and the rest whenever you can before the deadline.</p>
          {onBrowse && <button onClick={onBrowse} className="mt-4 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white">Browse packages</button>}
        </div>
      )}

      {plans.map((p) => {
        const s = STATUS[p.status] || STATUS.ACTIVE;
        const canPay = p.status === 'ACTIVE' && p.balanceKes > 0 && (config?.depositsOpen ?? config?.enabled) !== false;   // existing plans can pay while channels are on
        return (
          <div key={p.id} className={`rounded-2xl border p-4 sm:p-5 ${card}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className={`font-semibold leading-snug break-words ${title}`}>{p.packageName || 'Umrah package'}</p>
                <p className="text-xs text-gray-500 mt-0.5">{p.agentName || ''}{p.departureDate ? ` · Departs ${fmtDate(p.departureDate)}` : ''}</p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.cls}`}>{s.label}</span>
            </div>

            <div className="mt-4">
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Paid <strong className={title}>{fmtKes(p.paidKes)}</strong> of {fmtKes(p.totalKes)}</span>
                <span className="font-semibold text-emerald-600">{p.percent}%</span>
              </div>
              <div className="mt-2 h-3 rounded-full bg-gray-100 overflow-hidden">
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-amber-400 transition-all" style={{ width: `${Math.max(2, p.percent)}%` }} />
              </div>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:text-sm">
              <div className="rounded-xl bg-gray-50 px-3 py-2"><p className="text-gray-500">Balance</p><p className="font-semibold text-gray-900">{fmtKes(p.balanceKes)}</p></div>
              <div className="rounded-xl bg-gray-50 px-3 py-2">
                <p className="text-gray-500 flex items-center gap-1"><CalendarClock className="h-3.5 w-3.5" /> Pay by</p>
                <p className="font-semibold text-gray-900">
                  {fmtDate(p.deadline)}
                  {p.status === 'ACTIVE' && p.daysToDeadline != null && p.daysToDeadline >= 0 && (
                    <span className={`ml-1 font-normal ${p.daysToDeadline <= 7 ? 'text-red-600' : 'text-gray-500'}`}>({p.daysToDeadline === 0 ? 'today' : `${p.daysToDeadline}d left`})</span>
                  )}
                </p>
              </div>
            </div>

            {p.status === 'COMPLETED' && (
              <p className="mt-3 flex items-center gap-2 rounded-xl bg-blue-50 px-3 py-2 text-sm text-blue-800"><CheckCircle2 className="h-4 w-4 flex-shrink-0" /> Fully paid. Your booking is confirmed; see My Bookings.</p>
            )}
            {p.status === 'OVERDUE' && (
              <p className="mt-3 flex items-start gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800"><AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" /> The deadline has passed. Your {fmtKes(p.paidKes)} is safe: move it to another package.</p>
            )}

            <div className="mt-4 flex flex-col sm:flex-row gap-2">
              {canPay && (
                <button onClick={() => setPayFor(p)} className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 px-4 py-2.5 text-sm font-semibold text-white">
                  <Plus className="h-4 w-4" /> Add a payment
                </button>
              )}
              {p.status === 'OVERDUE' && p.paidKes > 0 && (
                <button onClick={() => setMoveFor(p)} className="flex-1 flex items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-white">
                  <ArrowRightLeft className="h-4 w-4" /> Move to another package
                </button>
              )}
              <button onClick={() => setOpen(open === p.id ? null : p.id)}
                className="flex items-center justify-center gap-2 rounded-xl border border-gray-200 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
                <Receipt className="h-4 w-4" /> Payments & receipts {open === p.id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>
            </div>
            {open === p.id && <div className="mt-3"><Receipts planId={p.id} /></div>}
          </div>
        );
      })}

      {payFor && (
        <Modal title="Add a payment" onClose={() => setPayFor(null)}>
          <PayInBitsForm mode="existing" plan={payFor} packageName={payFor.packageName} config={config} onCancel={() => { setPayFor(null); load(); }} onPaid={() => load()} />
        </Modal>
      )}
      {moveFor && (
        <Modal title="Move your money" onClose={() => setMoveFor(null)}>
          <TransferForm
            plan={moveFor}
            packages={packages}
            onCancel={() => setMoveFor(null)}
            onDone={(to) => { setMoveFor(null); setNotice(`Moved to ${to.packageName || 'your new package'}. Balance ${fmtKes(to.balanceKes)} by ${fmtDate(to.deadline)}.`); load(); }}
          />
        </Modal>
      )}
    </div>
  );
}

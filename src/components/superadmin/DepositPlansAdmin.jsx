// Superadmin → Payments → Payment plans (packages paid in bits: Paystack card
// or Daraja M-Pesa). On/off switches with a readiness checklist, then a
// read-only view of every plan and its deposits. When a plan is fully paid it
// becomes a normal payment awaiting disbursement: pay the agency and mark it
// disbursed in Accounting, exactly like other manual payouts.
// `request(method, url, body)` → parsed JSON, throws on HTTP error.
import React, { useCallback, useEffect, useState } from 'react';
import { Loader2, RefreshCw, X, ExternalLink, CheckCircle2, AlertTriangle, Power } from 'lucide-react';
import toast from 'react-hot-toast';

const fmtKes = (n) => `KES ${Math.round(Number(n) || 0).toLocaleString('en-KE')}`;
const fmtDate = (d) => (d ? new Date(String(d).length <= 10 ? `${d}T00:00:00Z` : d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const FILTERS = ['ALL', 'ACTIVE', 'COMPLETED', 'OVERDUE', 'TRANSFERRED'];
const PILL = {
  ACTIVE: 'bg-emerald-100 text-emerald-700',
  COMPLETED: 'bg-blue-100 text-blue-700',
  OVERDUE: 'bg-amber-100 text-amber-800',
  TRANSFERRED: 'bg-gray-100 text-gray-600',
  CANCELLED: 'bg-gray-100 text-gray-600',
};

// ── On/off switches: pay in bits is turned on here once everything is ready ──
const Check = ({ ok, label, hint }) => (
  <li className="flex items-start gap-2 text-xs">
    {ok ? <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-600" /> : <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-amber-600" />}
    <span className={ok ? 'text-gray-700' : 'text-amber-800'}>{label}{hint ? <span className="block text-[11px] text-gray-500">{hint}</span> : null}</span>
  </li>
);

const Switch = ({ on, busy, disabled, onClick, label }) => (
  <button type="button" onClick={onClick} disabled={busy || disabled} aria-pressed={on}
    className={`inline-flex min-w-[96px] items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${on ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-gray-200 bg-gray-100 text-gray-600'}`}>
    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Power className="h-3.5 w-3.5" />}
    {on ? 'On' : 'Off'}<span className="sr-only"> {label}</span>
  </button>
);

function PlanSwitches({ request }) {
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try { setS((await request('GET', '/superadmin/deposit-plans/settings')).data); }
    catch (e) { setError(e.message || 'Failed to load settings'); }
  }, [request]);
  useEffect(() => { load(); }, [load]);

  const save = async (key, value) => {
    setBusy(key);
    try {
      const r = await request('PATCH', '/superadmin/deposit-plans/settings', { [key]: value });
      setS(r.data);
      toast.success('Saved');
    } catch (e) {
      toast.error(e.body?.message || e.message || 'Could not save');
    } finally { setBusy(null); }
  };

  if (error) return <p className="text-sm text-red-600">{error}</p>;
  if (!s) return <Loader2 className="h-5 w-5 animate-spin text-blue-600" />;
  const r = s.readiness;
  const locked = !s.migrated;
  const row = (key, title, sub, on, liveOn, extra) => (
    <div className="flex flex-wrap items-center gap-3 py-3">
      <div className="min-w-[200px] flex-1">
        <p className="text-sm font-semibold text-gray-900">{title}</p>
        <p className="text-xs text-gray-500">{sub}</p>
        {on && !liveOn && !s.emergencyStop ? <p className="text-xs text-amber-700 mt-0.5">Switched on but not live yet: see the checklist.</p> : null}
        {extra}
      </div>
      <Switch on={on} busy={busy === key} disabled={locked} onClick={() => save(key, !on)} label={title} />
    </div>
  );

  return (
    <div className="rounded-xl border border-gray-200 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-gray-900">Switch on / off</p>
          <p className="text-xs text-gray-500">Starts off. Turn on each channel, then pay in bits, once the checklist is complete.</p>
        </div>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.live.newPlans ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>
          {s.live.newPlans ? 'Live for pilgrims' : 'Not live'}
        </span>
      </div>

      {locked && <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800">Run <code>sql/2026-12-10_deposit_plans.sql</code> in Supabase first. Until then the switches are locked.</p>}
      {s.emergencyStop && <p className="mt-3 rounded-lg bg-red-50 p-2 text-xs text-red-700">Emergency stop: DEPOSIT_PLANS_ENABLED=false is set on the server, so everything is off. Remove it on Render to use these switches.</p>}

      <div className="divide-y divide-gray-100">
        {row('cardEnabled', 'Card deposits (Paystack)', 'Kenyan cards free; international cards +1.3%.', s.cardEnabled, s.live.card,
          r.card.missing.length ? <p className="text-xs text-amber-700 mt-0.5">Server is missing: {r.card.missing.join(', ')}</p> : null)}
        {row('mpesaEnabled', 'M-Pesa deposits (Daraja STK push)', 'Pilgrim pays the amount + the M-Pesa transaction fee.', s.mpesaEnabled, s.live.mpesa,
          r.mpesa.missing.length ? <p className="text-xs text-amber-700 mt-0.5">Server is missing: {r.mpesa.missing.join(', ')}</p> : null)}
        {row('enabled', 'Pay in bits (new plans)', 'Off: no new plans start; existing plans can still pay by the channels that are on. To pause everything, turn the channels off too.', s.enabled, s.live.newPlans)}
      </div>

      <div className="mt-2 rounded-lg bg-gray-50 p-3">
        <p className="mb-2 text-xs font-semibold text-gray-700">Checklist</p>
        <ul className="space-y-1.5">
          <Check ok={s.migrated} label="Database migration run" />
          <Check ok={r.encryptionKey} label="PAYOUT_DETAILS_ENC_KEY set (64 hex characters)" hint="Needed for agencies' bank / M-Pesa payout details. Never change it once set." />
          <Check ok={r.card.ready} label="Paystack secret key set" hint={r.card.ready ? null : 'PAYSTACK_SECRET_KEY on Render'} />
          <Check ok={!!r.holdingSubaccount} label={r.holdingSubaccount ? `Card money goes to holding subaccount ${r.holdingSubaccount}` : 'Optional: PAYSTACK_HOLDING_SUBACCOUNT not set'} hint={r.holdingSubaccount ? null : 'Without it, card deposits settle to the main Paystack account.'} />
          <Check ok={r.mpesaTariff} label="M-Pesa transaction fee bands added" hint={r.mpesaTariff ? 'Pilgrims pay this fee on top of each M-Pesa payment.' : 'Payments → M-Pesa tariffs: add the current collection bands. Pilgrims pay this fee on top.'} />
          <Check ok={r.mpesa.ready} label="Daraja keys and M-Pesa callback URL set" hint={r.mpesa.ready ? null : r.mpesa.missing.join(', ')} />
        </ul>
        <p className="mt-3 text-xs font-semibold text-gray-700">Set these in the provider dashboards</p>
        <ul className="mt-1 space-y-1 text-[11px] text-gray-600 break-all">
          <li>Paystack webhook URL: <code>{s.urls.paystackWebhook}</code></li>
          <li>Paystack return page: <code>{s.urls.paystackCallback}</code> (sent automatically)</li>
          <li>Daraja callback: <code>{s.urls.mpesaCallback || 'not set'}</code> (sent automatically; must be reachable over HTTPS)</li>
        </ul>
      </div>
    </div>
  );
}

function PlanDetail({ request, planId, onClose }) {
  const [plan, setPlan] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    request('GET', `/superadmin/deposit-plans/${planId}`)
      .then((r) => setPlan(r.data))
      .catch((e) => setError(e.message || 'Failed to load'));
  }, [request, planId]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full sm:max-w-2xl max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-5 shadow-2xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-bold text-gray-900">Plan deposits</h3>
          <button onClick={onClose} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        {!plan && !error && <Loader2 className="h-5 w-5 animate-spin text-blue-600" />}
        {plan && (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="text-left text-gray-500 border-b">
                <th className="py-2 pr-3">Date</th><th className="py-2 pr-3">Kind</th><th className="py-2 pr-3">Status</th>
                <th className="py-2 pr-3 text-right">Toward package</th><th className="py-2 pr-3 text-right">Fee</th>
                <th className="py-2 pr-3">Channel</th><th className="py-2">Reference</th>
              </tr></thead>
              <tbody>
                {(plan.transactions || []).map((t) => (
                  <tr key={t.id} className="border-b border-gray-50">
                    <td className="py-2 pr-3 whitespace-nowrap">{fmtDate(t.paid_at || t.created_at)}</td>
                    <td className="py-2 pr-3">{t.kind}</td>
                    <td className="py-2 pr-3">{t.status}</td>
                    <td className="py-2 pr-3 text-right whitespace-nowrap">{fmtKes(t.principal_kes)}</td>
                    <td className="py-2 pr-3 text-right whitespace-nowrap">{fmtKes(t.fee_kes)}</td>
                    <td className="py-2 pr-3">{t.paystack_channel || t.channel || '—'}</td>
                    <td className="py-2 font-mono break-all">{t.paystack_reference || t.receipt_no || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export default function DepositPlansSection({ request }) {
  const [status, setStatus] = useState('ALL');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [detail, setDetail] = useState(null);

  const load = useCallback(async () => {
    setRows(null);
    setError('');
    try {
      const r = await request('GET', `/superadmin/deposit-plans${status === 'ALL' ? '' : `?status=${status}`}`);
      setRows(r.data || []);
    } catch (e) {
      setError(e.message || 'Failed to load payment plans (has the deposit plans migration been run?)');
      setRows([]);
    }
  }, [request, status]);
  useEffect(() => { load(); }, [load]);

  const held = (rows || []).filter((r) => ['ACTIVE', 'OVERDUE'].includes(r.status)).reduce((s, r) => s + Number(r.paidKes || 0), 0);
  const toPay = (rows || []).filter((r) => r.status === 'COMPLETED' && r.disbursed === false);

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-semibold text-gray-900">Payment plans (pay in bits)</h2>
          <p className="text-xs text-gray-500 mt-0.5 max-w-2xl">
            Deposits settle into the holding account. When a plan is fully paid, its booking is created and the payment appears in
            Accounting as <strong>pending disbursement</strong>: send the agency its share there (package price minus the standard 6%, in full) and mark it disbursed. The transfer cost is paid by Umrah Market out of the 6%; you can record it for the books.
          </p>
        </div>
        <button onClick={load} className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-50"><RefreshCw className="h-3.5 w-3.5" /> Refresh</button>
      </div>

      <PlanSwitches request={request} />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-gray-50 p-3"><p className="text-xs text-gray-500">Held for open plans (this view)</p><p className="text-lg font-bold text-gray-900">{fmtKes(held)}</p></div>
        <div className="rounded-xl bg-amber-50 p-3"><p className="text-xs text-amber-700">Cleared, agency not yet paid</p><p className="text-lg font-bold text-amber-900">{toPay.length}</p></div>
        <div className="rounded-xl bg-gray-50 p-3"><p className="text-xs text-gray-500">Plans shown</p><p className="text-lg font-bold text-gray-900">{rows?.length ?? '—'}</p></div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setStatus(f)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium ${status === f ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {f === 'ALL' ? 'All' : f.charAt(0) + f.slice(1).toLowerCase()}
          </button>
        ))}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {!rows ? <Loader2 className="h-5 w-5 animate-spin text-blue-600" /> : rows.length === 0 ? (
        <p className="text-sm text-gray-500">No payment plans.</p>
      ) : (
        <div className="overflow-x-auto -mx-4 sm:mx-0">
          <table className="w-full min-w-[860px] text-sm">
            <thead>
              <tr className="text-left text-xs text-gray-500 border-b">
                <th className="py-2 px-3">Pilgrim</th><th className="py-2 px-3">Package / agency</th><th className="py-2 px-3">Status</th>
                <th className="py-2 px-3 text-right">Paid / total</th><th className="py-2 px-3">Deadline</th><th className="py-2 px-3">Agency paid</th><th className="py-2 px-3" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="border-b border-gray-50 align-top">
                  <td className="py-2.5 px-3"><p className="font-medium text-gray-900">{r.pilgrimName || '—'}</p><p className="text-xs text-gray-500">{r.pilgrimEmail}</p><p className="text-xs text-gray-500">{r.pilgrimPhone}</p></td>
                  <td className="py-2.5 px-3 max-w-xs"><p className="text-gray-900 line-clamp-2">{r.packageName || '—'}</p><p className="text-xs text-gray-500">{r.agentName || r.agentNameFallback || '—'}{r.agentNumber ? ` · ${r.agentNumber}` : ''}</p></td>
                  <td className="py-2.5 px-3"><span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${PILL[r.status] || PILL.ACTIVE}`}>{r.status}</span></td>
                  <td className="py-2.5 px-3 text-right whitespace-nowrap"><p className="font-semibold text-gray-900">{fmtKes(r.paidKes)}</p><p className="text-xs text-gray-500">of {fmtKes(r.totalKes)} · {r.percent}%</p><p className="text-xs text-gray-400">fees {fmtKes(r.feesPaidKes)}</p></td>
                  <td className="py-2.5 px-3 whitespace-nowrap">{fmtDate(r.deadline)}</td>
                  <td className="py-2.5 px-3 whitespace-nowrap">
                    {r.status !== 'COMPLETED' ? <span className="text-xs text-gray-400">—</span>
                      : r.disbursed ? <span className="text-xs font-medium text-green-700">Yes · {fmtDate(r.disbursedAt)}</span>
                        : <span className="text-xs font-semibold text-amber-700">Pending: pay in Accounting</span>}
                  </td>
                  <td className="py-2.5 px-3"><button onClick={() => setDetail(r.id)} className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline">Deposits <ExternalLink className="h-3 w-3" /></button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {detail && <PlanDetail request={request} planId={detail} onClose={() => setDetail(null)} />}
    </div>
  );
}

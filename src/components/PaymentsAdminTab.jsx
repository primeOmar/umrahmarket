/**
 * PaymentsAdminTab.jsx: superadmin controls for the multi-provider payments.
 *
 *  - Providers: which methods checkout offers and in what order. PesaPal is
 *    protected (it can't be switched off here).
 *  - M-Pesa: tariff bands, agency payout accounts, the automatic payout queue
 *    (review / approve / cancel).
 *  - Paystack: agency subaccounts (where the split sends the agency's share).
 *
 * Props: request(method, url, body) → parsed JSON (throws on HTTP error, with
 * err.status / err.body set), agents: [{ id, name, email }].
 */
import React, { useState, useEffect, useCallback } from 'react';
import {
  CreditCard, Smartphone, RefreshCw, Loader2, AlertCircle, CheckCircle2, Shield,
  Plus, X, Clock, Landmark,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { PayoutSubmissionsSection } from './superadmin/AgentPayoutReview';
import DepositPlansSection from './superadmin/DepositPlansAdmin';

const fmtKes = (n) => (n == null ? '—' : `KES ${Number(n).toLocaleString('en-KE', { minimumFractionDigits: 2 })}`);
const fmtDate = (v) => (v ? new Date(v).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }) : '—');
const shortId = (id) => (id ? String(id).slice(0, 8).toUpperCase() : '—');

const Card = ({ title, subtitle, actions, children }) => (
  <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
    <div className="px-4 sm:px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h3 className="font-semibold text-gray-900 text-sm">{title}</h3>
        {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
      </div>
      {actions}
    </div>
    <div className="p-4 sm:p-5 min-w-0">{children}</div>
  </div>
);

const Field = ({ label, children }) => (
  <label className="block">
    <span className="block text-xs font-medium text-gray-600 mb-1">{label}</span>
    {children}
  </label>
);
const inputCls = 'w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500';
const btnCls = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium transition-colors disabled:opacity-50';

const Empty = ({ children }) => <p className="text-sm text-gray-400 text-center py-6">{children}</p>;

const ErrorNote = ({ error }) => error ? (
  <div className="flex items-start gap-2 p-3 bg-red-50 border border-red-200 rounded-xl text-sm text-red-700">
    <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
    <span>{error}{/migration|500/i.test(error) ? ' (Has the multi-provider payments migration been run?)' : ''}</span>
  </div>
) : null;

// GET a URL through request(); reloads when the URL changes.
const useLoad = (request, url) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const load = useCallback(async () => {
    setLoading(true); setError(null);
    try { setData(await request('GET', url)); } catch (e) { setError(e.message || 'Failed to load'); } finally { setLoading(false); }
  }, [request, url]);
  useEffect(() => { load(); }, [load]);
  return { data, loading, error, reload: load };
};

const agentLabel = (agents, id, fallback) => {
  const a = agents.find((x) => x.id === id);
  return a ? `${a.name || a.email}` : (fallback || shortId(id));
};

// ── Providers ───────────────────────────────────────────────────────────────
const ProvidersSection = ({ request }) => {
  const { data, loading, error, reload } = useLoad(request, '/superadmin/payments/providers');
  const [busy, setBusy] = useState(null);
  const providers = data?.data || [];

  const update = async (code, body) => {
    setBusy(code);
    try {
      await request('PATCH', `/superadmin/payments/providers/${code}`, body);
      toast.success('Saved');
      await reload();
    } catch (e) {
      toast.error(e.message || 'Failed to save');
    } finally { setBusy(null); }
  };

  return (
    <Card
      title="Checkout payment methods"
      subtitle={data?.source === 'defaults' ? 'Using built-in defaults (migration not run yet): changes are disabled.' : 'What customers can choose at checkout, in this order.'}
      actions={<button onClick={reload} className={`${btnCls} border border-gray-200 text-gray-700 hover:bg-gray-50`}><RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />Refresh</button>}
    >
      <ErrorNote error={error} />
      {loading && !data ? <Loader2 className="w-5 h-5 animate-spin text-blue-600 mx-auto" /> : (
        <div className="divide-y divide-gray-100">
          {providers.map((p) => (
            <div key={p.code} className="py-3 flex flex-wrap items-center gap-4">
              <div className="w-9 h-9 rounded-xl bg-gray-100 flex items-center justify-center">
                {p.method === 'mpesa' ? <Smartphone className="w-4 h-4 text-green-700" /> : <CreditCard className="w-4 h-4 text-gray-700" />}
              </div>
              <div className="flex-1 min-w-0 basis-full sm:basis-auto sm:min-w-[180px]">
                <p className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                  {p.displayName}
                  {p.protected && <span className="inline-flex items-center gap-1 text-[11px] font-medium text-gray-500"><Shield className="w-3 h-3" />Protected</span>}
                </p>
                <p className="text-xs text-gray-500">
                  {p.currencies.join(' · ')} · {p.settlementMode === 'provider_split' ? 'Agency paid by Paystack split'
                    : p.settlementMode === 'automated_b2b_b2c' ? 'Agency paid by automatic M-Pesa payout' : 'Agency paid manually (Accounting tab)'}
                </p>
                {p.missingEnv?.length > 0 && (
                  <p className="text-xs text-amber-700 mt-0.5">Server is missing: {p.missingEnv.join(', ')}</p>
                )}
              </div>
              <Field label="Order">
                <input
                  type="number" min={1} max={100} defaultValue={p.checkoutPriority}
                  disabled={data?.source === 'defaults' || busy === p.code}
                  onBlur={(e) => { const n = Number(e.target.value); if (n !== p.checkoutPriority) update(p.code, { checkoutPriority: n }); }}
                  className={`${inputCls} w-20`}
                />
              </Field>
              <button
                disabled={p.protected || data?.source === 'defaults' || busy === p.code}
                onClick={() => update(p.code, { enabled: !p.enabled })}
                title={p.protected ? 'PesaPal cannot be disabled here' : ''}
                className={`${btnCls} min-w-[110px] justify-center ${p.enabled ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-gray-100 text-gray-600'}`}
              >
                {busy === p.code ? <Loader2 className="w-4 h-4 animate-spin" /> : p.enabled ? <CheckCircle2 className="w-4 h-4" /> : <X className="w-4 h-4" />}
                {p.enabled ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};

// ── M-Pesa: config + tariffs ────────────────────────────────────────────────
const TariffsSection = ({ request }) => {
  const cfg = useLoad(request, '/superadmin/payments/safaricom/config');
  const tariffs = useLoad(request, '/superadmin/payments/safaricom/tariffs');
  const [form, setForm] = useState({ kind: 'collection', minAmount: '', maxAmount: '', fee: '', version: '' });
  const [saving, setSaving] = useState(false);
  const c = cfg.data?.data;

  const add = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await request('POST', '/superadmin/payments/safaricom/tariffs', {
        ...form, minAmount: Number(form.minAmount), maxAmount: Number(form.maxAmount), fee: Number(form.fee),
      });
      toast.success('Tariff band added');
      setForm((f) => ({ ...f, minAmount: '', maxAmount: '', fee: '' }));
      tariffs.reload();
    } catch (err) { toast.error(err.message); } finally { setSaving(false); }
  };

  const rows = [...(tariffs.data?.data || [])].sort((a, b) => a.kind.localeCompare(b.kind) || a.min_amount - b.min_amount);
  return (
    <div className="space-y-4">
      <Card title="Automatic M-Pesa payouts" subtitle="Controlled by server settings; shown here read-only.">
        <ErrorNote error={cfg.error} />
        {c && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 text-sm">
            <div><p className="text-xs text-gray-500">Automatic payouts</p><p className={`font-semibold ${c.enabled ? 'text-emerald-700' : 'text-gray-700'}`}>{c.enabled ? 'ON' : 'OFF'}</p></div>
            <div><p className="text-xs text-gray-500">Hold before payout</p><p className="font-semibold text-gray-800">{c.holdHours ? `${c.holdHours} h` : 'None (next run, ≤5 min)'}</p></div>
            <div><p className="text-xs text-gray-500">Admin review above</p><p className="font-semibold text-gray-800">{fmtKes(c.reviewAboveKes)}</p></div>
            <div><p className="text-xs text-gray-500">Max per M-Pesa payment</p><p className="font-semibold text-gray-800">{fmtKes(c.maxPerTransactionKes)}</p></div>
            {c.missingPayoutEnv?.length > 0 && (
              <p className="sm:col-span-2 lg:col-span-4 text-xs text-amber-700">B2B/B2C credentials missing: {c.missingPayoutEnv.join(', ')}</p>
            )}
          </div>
        )}
      </Card>

      <Card title="M-Pesa tariff bands" subtitle="Collection: added on top for the customer. Disbursement: deducted from the agency's payout. Enter Safaricom's current published charges.">
        <ErrorNote error={tariffs.error} />
        <form onSubmit={add} className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end mb-4">
          <Field label="Kind">
            <select value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })} className={inputCls}>
              <option value="collection">Collection (customer)</option>
              <option value="disbursement_b2b">Payout B2B</option>
              <option value="disbursement_b2c">Payout B2C</option>
            </select>
          </Field>
          <Field label="From KES"><input required type="number" min={0} value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: e.target.value })} className={inputCls} /></Field>
          <Field label="To KES"><input required type="number" min={0} value={form.maxAmount} onChange={(e) => setForm({ ...form, maxAmount: e.target.value })} className={inputCls} /></Field>
          <Field label="Fee KES"><input required type="number" min={0} step="0.01" value={form.fee} onChange={(e) => setForm({ ...form, fee: e.target.value })} className={inputCls} /></Field>
          <Field label="Version"><input required placeholder="safaricom-2026-12" value={form.version} onChange={(e) => setForm({ ...form, version: e.target.value })} className={inputCls} /></Field>
          <button disabled={saving} className={`${btnCls} bg-blue-600 text-white hover:bg-blue-700 justify-center`}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}Add band
          </button>
        </form>
        {rows.length === 0 ? <Empty>No tariff bands yet. M-Pesa quotes are refused until collection bands exist.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="text-xs text-gray-500 uppercase text-left"><th className="py-2">Kind</th><th>Range (KES)</th><th>Fee</th><th>Version</th><th>Effective from</th></tr></thead>
              <tbody className="divide-y divide-gray-50">
                {rows.map((t) => (
                  <tr key={t.id}><td className="py-2">{t.kind}</td><td>{Number(t.min_amount).toLocaleString()}–{Number(t.max_amount).toLocaleString()}</td><td>{fmtKes(t.fee)}</td><td className="font-mono text-xs">{t.version}</td><td className="text-xs text-gray-500">{fmtDate(t.effective_from)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
};

// ── M-Pesa: agency payout accounts ──────────────────────────────────────────
const PayoutAccountsSection = ({ request, agents }) => {
  const list = useLoad(request, '/superadmin/payments/safaricom/payout-accounts');
  const [form, setForm] = useState({ agentId: '', channel: 'PAYBILL', number: '', accountRef: '' });
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await request('POST', '/superadmin/payments/safaricom/payout-accounts', form);
      toast.success('Payout account saved and verified');
      setForm({ agentId: '', channel: 'PAYBILL', number: '', accountRef: '' });
      list.reload();
    } catch (err) { toast.error(err.message); } finally { setSaving(false); }
  };

  const rows = list.data?.data || [];
  return (
    <Card title="Agency M-Pesa payout accounts" subtitle="Where each agency's automatic payout goes. Saving here marks the account as verified, so check the details with the agency first.">
      <ErrorNote error={list.error} />
      <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end mb-4">
        <Field label="Agency">
          <select required value={form.agentId} onChange={(e) => setForm({ ...form, agentId: e.target.value })} className={inputCls}>
            <option value="">Select…</option>
            {agents.map((a) => <option key={a.id} value={a.id}>{a.name || a.email}</option>)}
          </select>
        </Field>
        <Field label="Type">
          <select value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })} className={inputCls}>
            <option value="PAYBILL">Paybill (B2B)</option>
            <option value="TILL">Till / Buy Goods (B2B)</option>
            <option value="PHONE">Phone (B2C)</option>
          </select>
        </Field>
        <Field label={form.channel === 'PHONE' ? 'Phone (2547…)' : form.channel === 'TILL' ? 'Till number' : 'Paybill number'}>
          <input required value={form.number} onChange={(e) => setForm({ ...form, number: e.target.value.trim() })} className={inputCls} />
        </Field>
        <Field label="Account ref (Paybill)">
          <input disabled={form.channel !== 'PAYBILL'} required={form.channel === 'PAYBILL'} value={form.accountRef} onChange={(e) => setForm({ ...form, accountRef: e.target.value })} className={inputCls} />
        </Field>
        <button disabled={saving} className={`${btnCls} bg-blue-600 text-white hover:bg-blue-700 justify-center`}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}Save & verify
        </button>
      </form>
      {rows.length === 0 ? <Empty>No payout accounts yet. Payouts for agencies without one go to review.</Empty> : (
        <div className="overflow-x-auto"><table className="w-full text-sm min-w-[560px]">
          <thead><tr className="text-xs text-gray-500 uppercase text-left"><th className="py-2">Agency</th><th>Type</th><th>Number</th><th>Account ref</th><th>Verified</th></tr></thead>
          <tbody className="divide-y divide-gray-50">
            {rows.map((r) => (
              <tr key={r.id}><td className="py-2">{r.agentName || agentLabel(agents, r.agent_id)}</td><td>{r.mpesa_channel}</td><td className="font-mono">{r.mpesa_number}</td><td>{r.mpesa_account_ref || '—'}</td><td className="text-xs text-gray-500">{fmtDate(r.verified_at)}</td></tr>
            ))}
          </tbody>
        </table></div>
      )}
    </Card>
  );
};

// ── M-Pesa: payout queue / review ───────────────────────────────────────────
const PAYOUT_STATUS = {
  QUEUED: 'bg-blue-50 text-blue-700', SENT: 'bg-blue-50 text-blue-700', SETTLED: 'bg-emerald-50 text-emerald-700',
  ADMIN_REVIEW: 'bg-orange-50 text-orange-700', FAILED: 'bg-red-50 text-red-700', CANCELLED: 'bg-gray-100 text-gray-500', HELD: 'bg-gray-100 text-gray-600',
};

const PayoutsSection = ({ request }) => {
  const [status, setStatus] = useState('ADMIN_REVIEW');
  const list = useLoad(request, `/superadmin/payments/safaricom/payouts${status ? `?status=${status}` : ''}`);
  const [busy, setBusy] = useState(null);

  const approve = async (p) => {
    if (!window.confirm(`Approve re-sending ${fmtKes(p.amount)} to ${p.agentName || 'the agency'}?`)) return;
    setBusy(p.id);
    try {
      try {
        await request('POST', `/superadmin/payments/safaricom/payouts/${p.id}/approve`, {});
      } catch (err) {
        if (err.body?.code !== 'CONFIRM_NOT_PAID_REQUIRED') throw err;
        const ok = window.confirm(
          'This payout may already have been paid (the earlier attempt timed out or its result is unknown).\n\n'
          + 'Check the M-Pesa org portal first. Click OK ONLY if you have confirmed the agency was NOT paid.',
        );
        if (!ok) return;
        await request('POST', `/superadmin/payments/safaricom/payouts/${p.id}/approve`, { confirmedNotPaid: true });
      }
      toast.success('Approved: it will be sent on the next run');
      list.reload();
    } catch (err) { toast.error(err.message); } finally { setBusy(null); }
  };

  const cancel = async (p) => {
    const reason = window.prompt('Reason for cancelling this automatic payout (e.g. "paid manually", "refund"):');
    if (!reason) return;
    setBusy(p.id);
    try {
      await request('POST', `/superadmin/payments/safaricom/payouts/${p.id}/cancel`, { reason });
      toast.success('Payout cancelled');
      list.reload();
    } catch (err) { toast.error(err.message); } finally { setBusy(null); }
  };

  const rows = list.data?.data || [];
  return (
    <Card
      title="M-Pesa payouts"
      subtitle="Anything uncertain lands in review and is never re-sent automatically."
      actions={(
        <div className="flex flex-wrap gap-2">
          <select value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputCls} w-auto`}>
            <option value="ADMIN_REVIEW">Needs review</option>
            <option value="QUEUED">Queued</option>
            <option value="SENT">Sent</option>
            <option value="SETTLED">Settled</option>
            <option value="CANCELLED">Cancelled</option>
            <option value="">All</option>
          </select>
          <button onClick={list.reload} className={`${btnCls} border border-gray-200 text-gray-700 hover:bg-gray-50`}><RefreshCw className={`w-4 h-4 ${list.loading ? 'animate-spin' : ''}`} /></button>
        </div>
      )}
    >
      <ErrorNote error={list.error} />
      {list.loading && !list.data ? <Loader2 className="w-5 h-5 animate-spin text-blue-600 mx-auto" /> : rows.length === 0 ? <Empty>Nothing here.</Empty> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[860px]">
            <thead><tr className="text-xs text-gray-500 uppercase text-left"><th className="py-2">Payout</th><th>Agency</th><th>Package</th><th>Amount</th><th>Channel</th><th>Status</th><th>Reason / result</th><th /></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((p) => (
                <tr key={p.id} className="align-top">
                  <td className="py-2.5"><span className="font-mono text-xs">{shortId(p.id)}</span><p className="text-[11px] text-gray-400">{fmtDate(p.created_at)}</p></td>
                  <td>{p.agentName || '—'}{p.agentNumber && <p className="text-[11px] text-gray-400">{p.agentNumber}</p>}</td>
                  <td className="max-w-[160px] truncate">{p.packageName || '—'}</td>
                  <td className="font-semibold whitespace-nowrap">{fmtKes(p.amount)}{Number(p.fee) > 0 && <p className="text-[11px] text-gray-400 font-normal">fee {fmtKes(p.fee)}</p>}</td>
                  <td className="text-xs">{p.channel}</td>
                  <td><span className={`px-2 py-0.5 rounded-full text-xs font-semibold ${PAYOUT_STATUS[p.status] || ''}`}>{p.status}</span></td>
                  <td className="text-xs text-gray-600 max-w-[220px]">{p.review_reason || p.result_desc || '—'}{p.transaction_receipt && <p className="font-mono text-gray-400">{p.transaction_receipt}</p>}</td>
                  <td className="whitespace-nowrap text-right">
                    {p.status === 'ADMIN_REVIEW' && (
                      <div className="flex gap-1.5 justify-end">
                        <button disabled={busy === p.id} onClick={() => approve(p)} className={`${btnCls} py-1.5 bg-blue-600 text-white hover:bg-blue-700 text-xs`}>Approve</button>
                        <button disabled={busy === p.id} onClick={() => cancel(p)} className={`${btnCls} py-1.5 bg-gray-100 text-gray-700 hover:bg-gray-200 text-xs`}>Cancel</button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};

// ── Paystack subaccounts ────────────────────────────────────────────────────
// Agencies' bank details become a Paystack subaccount only when you approve
// them under "Agency payout details". This lists the ones still waiting
// (and any Paystack refused) so they aren't mistaken for missing.
const PendingBankApprovals = ({ request, onOpenReview }) => {
  const pending = useLoad(request, '/superadmin/payout-details?status=pending');
  const rows = (pending.data?.data || []).filter((r) => r.method === 'bank');
  if (pending.loading || rows.length === 0) return null;
  return (
    <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-amber-900">{rows.length} agenc{rows.length === 1 ? 'y has' : 'ies have'} sent bank details waiting for your approval</p>
          <p className="text-xs text-amber-800">Their Paystack subaccount is created automatically when you approve the bank details.</p>
        </div>
        {onOpenReview && (
          <button type="button" onClick={onOpenReview} className={`${btnCls} bg-amber-600 text-white hover:bg-amber-700`}>Review and approve</button>
        )}
      </div>
      <ul className="mt-2 space-y-1 text-xs text-amber-900">
        {rows.map((r) => (
          <li key={r.id}>
            <span className="font-medium">{r.agentName || r.agentEmail || shortId(r.agentId)}</span>
            {' · '}{r.bankName} {r.accountNumber} ({r.currency})
            {r.providerError && <span className="block text-red-700">Last approval failed, Paystack said: {r.providerError}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
};

const PS_STATUS = {
  found:    { label: 'In Paystack', cls: 'text-emerald-700' },
  inactive: { label: 'Inactive in Paystack', cls: 'text-amber-700' },
  missing:  { label: 'Not in Paystack (this mode)', cls: 'text-red-700' },
  error:    { label: 'Could not check', cls: 'text-red-700' },
};

const SubaccountsSection = ({ request, agents, onOpenReview }) => {
  const [check, setCheck] = useState(false);
  const list = useLoad(request, `/superadmin/payments/paystack/subaccounts${check ? '?check=1' : ''}`);
  const [syncing, setSyncing] = useState('');
  const [syncError, setSyncError] = useState('');
  const resync = async (agentId, currency) => {
    setSyncing(`${agentId}|${currency}`); setSyncError('');
    try {
      const res = await request('POST', '/superadmin/payments/paystack/subaccounts/resync', { agentId, currency });
      toast.success(res.message || 'Paystack subaccount created');
      list.reload();
    } catch (err) {
      setSyncError(err.message || 'Paystack refused the request');
      toast.error(err.message || 'Paystack refused the request');
    } finally { setSyncing(''); }
  };
  const [form, setForm] = useState({ agentId: '', currency: 'KES', businessName: '', settlementBank: '', accountNumber: '', contactEmail: '', subaccountCode: '' });
  // 'link': attach a subaccount already created in the Paystack dashboard (works in Test mode).
  const [mode, setMode] = useState('link');
  const banks = useLoad(request, `/superadmin/payments/paystack/banks?currency=${form.currency}`);
  const [saving, setSaving] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { subaccountCode, ...createFields } = form;
      const body = mode === 'link'
        ? { agentId: form.agentId, currency: form.currency, subaccountCode: subaccountCode.trim() }
        : createFields;
      await request('POST', '/superadmin/payments/paystack/subaccounts', body);
      toast.success(mode === 'link' ? 'Paystack subaccount linked' : 'Paystack subaccount saved');
      setForm((f) => ({ ...f, businessName: '', settlementBank: '', accountNumber: '', contactEmail: '', subaccountCode: '' }));
      list.reload();
    } catch (err) { toast.error(err.message); } finally { setSaving(false); }
  };

  const rows = list.data?.data || [];
  const keyMode = list.data?.mode;
  const missingSubs = list.data?.approvedWithoutSubaccount || [];
  const syncBtn = (agentId, currency, label) => (
    <button type="button" disabled={!!syncing} onClick={() => resync(agentId, currency)}
      className={`${btnCls} bg-blue-600 text-white hover:bg-blue-700 !py-1 !text-xs`}>
      {syncing === `${agentId}|${currency}` ? <Loader2 className="w-3 h-3 animate-spin" /> : null}{label}
    </button>
  );
  return (
    <Card title="Paystack agency subaccounts" subtitle="Paystack sends each agency's share (package price minus the standard 6%; Paystack's fee comes out of the 6%) straight to this bank account. One per agency per currency.">
      <ErrorNote error={list.error} />
      <ErrorNote error={syncError} />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-gray-600">
          Server key: {keyMode === 'live'
            ? <span className="font-semibold text-emerald-700">LIVE</span>
            : keyMode === 'test'
              ? <span className="font-semibold text-amber-700">TEST (subaccounts are made in Paystack's Test mode)</span>
              : keyMode === 'not-configured' ? <span className="font-semibold text-red-700">not set (PAYSTACK_SECRET_KEY missing)</span> : '…'}
        </p>
        <button type="button" onClick={() => (check ? list.reload() : setCheck(true))} disabled={list.loading}
          className={`${btnCls} bg-gray-100 text-gray-700 hover:bg-gray-200 !py-1 !text-xs`}>
          {list.loading && check ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}Check with Paystack
        </button>
      </div>
      {missingSubs.length > 0 && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 p-3">
          <p className="text-sm font-semibold text-red-800">Approved bank details with no Paystack subaccount ({missingSubs.length})</p>
          <p className="text-xs text-red-700">These agencies can't be paid by card yet. Create the subaccount from their approved details:</p>
          <ul className="mt-2 space-y-2">
            {missingSubs.map((b) => (
              <li key={b.id} className="flex flex-wrap items-center justify-between gap-2 text-xs text-red-900">
                <span>
                  <span className="font-medium">{b.agentName || b.agentEmail || shortId(b.agentId)}</span> · {b.bankName} {b.accountNumber} ({b.currency})
                  {b.providerError && <span className="block text-red-700">Last error from Paystack: {b.providerError}</span>}
                </span>
                {syncBtn(b.agentId, b.currency, 'Create in Paystack')}
              </li>
            ))}
          </ul>
        </div>
      )}
      <PendingBankApprovals request={request} onOpenReview={onOpenReview} />
      <div className="flex flex-wrap gap-2 mb-3">
        {[['link', 'Link existing code'], ['create', 'Create new']].map(([id, label]) => (
          <button key={id} type="button" onClick={() => setMode(id)}
            className={`${btnCls} ${mode === id ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>{label}</button>
        ))}
      </div>
      {mode === 'link' && (
        <p className="text-xs text-gray-500 mb-3">
          Create the subaccount in the Paystack dashboard (Settings → Subaccounts; switch to Test mode for sandbox), then paste its <span className="font-mono">ACCT_…</span> code here. The currency must match the subaccount's.
        </p>
      )}
      <form onSubmit={save} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7 gap-3 items-end mb-4">
        <Field label="Agency">
          <select required value={form.agentId} onChange={(e) => setForm({ ...form, agentId: e.target.value })} className={inputCls}>
            <option value="">Select…</option>
            {agents.map((a) => <option key={a.id} value={a.id}>{a.name || a.email}</option>)}
          </select>
        </Field>
        <Field label="Currency">
          <select value={form.currency} onChange={(e) => setForm({ ...form, currency: e.target.value, settlementBank: '' })} className={inputCls}>
            <option value="KES">KES</option><option value="USD">USD</option>
          </select>
        </Field>
        {mode === 'link' ? (
          <Field label="Subaccount code"><input required pattern="ACCT_[A-Za-z0-9]+" placeholder="ACCT_xxxxxxxx" value={form.subaccountCode} onChange={(e) => setForm({ ...form, subaccountCode: e.target.value.trim() })} className={`${inputCls} font-mono`} /></Field>
        ) : (<>
        <Field label="Business name"><input required value={form.businessName} onChange={(e) => setForm({ ...form, businessName: e.target.value })} className={inputCls} /></Field>
        <Field label="Bank">
          <select required value={form.settlementBank} onChange={(e) => setForm({ ...form, settlementBank: e.target.value })} className={inputCls}>
            <option value="">{banks.loading ? 'Loading…' : banks.error ? 'Unavailable' : 'Select…'}</option>
            {(banks.data?.data || []).map((b) => <option key={`${b.code}-${b.name}`} value={b.code}>{b.name}</option>)}
          </select>
        </Field>
        <Field label="Account number"><input required value={form.accountNumber} onChange={(e) => setForm({ ...form, accountNumber: e.target.value.trim() })} className={inputCls} /></Field>
        <Field label="Contact email"><input type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} className={inputCls} /></Field>
        </>)}
        <button disabled={saving} className={`${btnCls} bg-blue-600 text-white hover:bg-blue-700 justify-center`}>
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Landmark className="w-4 h-4" />}Save
        </button>
      </form>
      {rows.length === 0 ? <Empty>No subaccounts yet. Paystack checkout is refused for agencies without one.</Empty> : (
        <div className="overflow-x-auto"><table className="w-full text-sm min-w-[600px]">
          <thead><tr className="text-xs text-gray-500 uppercase text-left"><th className="py-2">Agency</th><th>Currency</th><th>Subaccount</th><th>Verified</th>{list.data?.checked && <th>Paystack</th>}</tr></thead>
          <tbody className="divide-y divide-gray-50">
            {rows.map((r) => (
              <tr key={r.id}><td className="py-2">{r.agentName || agentLabel(agents, r.agent_id)}</td><td>{r.settlement_currency}</td><td className="font-mono text-xs">{r.paystack_subaccount_code}</td><td className="text-xs text-gray-500">{r.verified_at ? fmtDate(r.verified_at) : <span className="inline-flex items-center gap-1 text-amber-700"><Clock className="w-3 h-3" />Not verified</span>}</td>
                {list.data?.checked && (
                  <td className="text-xs">
                    <span className={`font-medium ${(PS_STATUS[r.paystackStatus] || PS_STATUS.error).cls}`}>{(PS_STATUS[r.paystackStatus] || PS_STATUS.error).label}</span>
                    {r.paystackStatus === 'found' && r.paystackAccount && <span className="block text-gray-500">{r.paystackBusinessName} · {r.paystackAccount}</span>}
                    {r.paystackError && <span className="block text-red-600">{r.paystackError}</span>}
                    {(r.paystackStatus === 'missing' || r.paystackStatus === 'error') && <span className="mt-1 block">{syncBtn(r.agent_id, r.settlement_currency, 'Re-create in Paystack')}</span>}
                  </td>
                )}</tr>
            ))}
          </tbody>
        </table></div>
      )}
    </Card>
  );
};

// ── Tab ─────────────────────────────────────────────────────────────────────
const SECTIONS = [
  { id: 'providers', label: 'Payment methods' },
  { id: 'agency-details', label: 'Agency payout details' },
  { id: 'plans', label: 'Payment plans (pay in bits)' },
  { id: 'payouts', label: 'M-Pesa payout review' },
  { id: 'accounts', label: 'M-Pesa payout accounts' },
  { id: 'tariffs', label: 'M-Pesa tariffs & settings' },
  { id: 'paystack', label: 'Paystack subaccounts' },
];

export default function PaymentsAdminTab({ request, agents = [] }) {
  const [section, setSection] = useState('providers');
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Payments</h1>
        <p className="text-sm text-gray-500 mt-1">
          PesaPal (unchanged), Paystack (automatic split) and M-Pesa (automatic payouts). Standard 6% on new bookings (all provider and transfer costs come out of it); the agency receives price − 6%.
        </p>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {SECTIONS.map((s) => (
          <button key={s.id} onClick={() => setSection(s.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${section === s.id ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
            {s.label}
          </button>
        ))}
      </div>
      {section === 'providers' && <ProvidersSection request={request} />}
      {section === 'agency-details' && <PayoutSubmissionsSection request={request} />}
      {section === 'plans' && <DepositPlansSection request={request} />}
      {section === 'payouts' && <PayoutsSection request={request} />}
      {section === 'accounts' && <PayoutAccountsSection request={request} agents={agents} />}
      {section === 'tariffs' && <TariffsSection request={request} />}
      {section === 'paystack' && <SubaccountsSection request={request} agents={agents} onOpenReview={() => setSection('agency-details')} />}
    </div>
  );
}

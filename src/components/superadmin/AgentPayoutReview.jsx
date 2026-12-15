/**
 * Superadmin review of agent-submitted payout details (bank / M-Pesa).
 *
 * Agents enter their own details from the agent dashboard; nothing is paid
 * to them until a superadmin approves here. Approving:
 *   • M-Pesa → becomes the agency's verified Daraja payout destination
 *   • Bank   → creates/updates the agency's Paystack subaccount
 *
 * Approval is tied to the exact version shown (expectedUpdatedAt): if the
 * agent edits while you're looking, the server refuses and you reload.
 * Opening an agent's full details is audited server-side.
 *
 * Exports
 *   AgentPayoutModal          full details for one agent + approve/reject
 *   usePayoutStatusByAgent    { [agentId]: { bank, mpesa } } for list badges
 *   PayoutSubmissionsSection  review queue (Payments tab)
 *
 * All take `request(method, url, body)` → parsed JSON, throws on HTTP error.
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  X, Loader2, CheckCircle2, Clock, AlertCircle, Smartphone, Landmark, RefreshCw, ShieldCheck,
} from 'lucide-react';
import toast from 'react-hot-toast';

const fmtDate = (v) => (v ? new Date(v).toLocaleString('en-KE', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

const STATUS = {
  pending:  { label: 'Pending review', cls: 'bg-amber-50 text-amber-700 border-amber-200', Icon: Clock },
  approved: { label: 'Approved',       cls: 'bg-emerald-50 text-emerald-700 border-emerald-200', Icon: CheckCircle2 },
  rejected: { label: 'Rejected',       cls: 'bg-red-50 text-red-700 border-red-200', Icon: AlertCircle },
};

export const PayoutStatusPill = ({ status, label }) => {
  const s = STATUS[status];
  if (!s) return null;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-semibold whitespace-nowrap ${s.cls}`}>
      <s.Icon className="h-3 w-3" />{label ? `${label}: ` : ''}{s.label}
    </span>
  );
};

const channelLabel = (c) => (c === 'PHONE' ? 'Phone (B2C)' : c === 'TILL' ? 'Till / Buy Goods' : 'Paybill');

const Row = ({ label, children, mono }) => (
  <div className="flex justify-between gap-4 py-1.5 text-sm">
    <span className="text-gray-500">{label}</span>
    <span className={`text-gray-900 text-right break-all ${mono ? 'font-mono' : ''}`}>{children ?? '—'}</span>
  </div>
);

// ── One submission with approve / reject ────────────────────────────────────
const SubmissionCard = ({ request, detail, onChanged }) => {
  const [mode, setMode] = useState(null); // null | 'approve' | 'reject' | 'revoke'
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actError, setActError] = useState('');
  const isBank = detail.method === 'bank';

  const act = async (action) => {
    setBusy(true);
    setActError('');
    try {
      const res = await request('POST', `/superadmin/payout-details/${detail.id}/${action}`, {
        expectedUpdatedAt: detail.updatedAt,
        ...(action === 'reject' || action === 'revoke' ? { reason } : {}),
      });
      toast.success(res.message || (action === 'approve' ? 'Approved' : action === 'revoke' ? 'Disapproved' : 'Rejected'));
      setMode(null); setReason('');
      onChanged?.();
    } catch (err) {
      toast.error(err.message);
      setActError(err.message || 'Something went wrong');
      if (err.body?.code === 'STALE' || err.body?.code === 'NOT_PENDING') onChanged?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-gray-200 p-4">
      <div className="flex items-center justify-between gap-2 mb-2">
        <p className="font-semibold text-gray-900 text-sm flex items-center gap-2">
          {isBank ? <Landmark className="h-4 w-4 text-gray-500" /> : <Smartphone className="h-4 w-4 text-gray-500" />}
          {isBank ? 'Bank account' : 'M-Pesa'}
        </p>
        <PayoutStatusPill status={detail.status} />
      </div>

      {detail.decryptFailed && (
        <p className="text-xs text-red-700 bg-red-50 rounded-lg px-3 py-2 mb-2">These details could not be decrypted. Ask the agency to re-enter them.</p>
      )}

      <div className="divide-y divide-gray-50">
        {isBank ? (
          <>
            <Row label="Bank">{detail.bankName} <span className="text-gray-400">({detail.bankCode})</span></Row>
            <Row label="Account name">{detail.accountName}</Row>
            <Row label="Account number" mono>{detail.accountNumber}</Row>
            <Row label="Currency">{detail.currency}</Row>
          </>
        ) : (
          <>
            <Row label="Type">{channelLabel(detail.channel)}</Row>
            <Row label={detail.channel === 'PHONE' ? 'Phone' : detail.channel === 'TILL' ? 'Till number' : 'Paybill number'} mono>{detail.number}</Row>
            {detail.channel === 'PAYBILL' && <Row label="Account number" mono>{detail.accountRef}</Row>}
          </>
        )}
        <Row label="Submitted">{fmtDate(detail.updatedAt)}</Row>
        {detail.reviewedAt && <Row label="Reviewed">{fmtDate(detail.reviewedAt)}</Row>}
      </div>

      {detail.status === 'rejected' && detail.rejectionReason && (
        <p className="text-xs text-red-700 bg-red-50 rounded-lg px-3 py-2 mt-2">Rejection reason: {detail.rejectionReason}</p>
      )}
      {actError && (
        <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2 mt-2">
          <span className="font-semibold">{mode === 'revoke' ? 'Not disapproved. ' : isBank && mode === 'approve' ? 'Paystack subaccount not created. ' : 'Failed. '}</span>{actError}
        </p>
      )}
      {detail.providerError && detail.status !== 'approved' && !actError && (
        <p className="text-xs text-red-700 bg-red-50 rounded-lg px-3 py-2 mt-2">Last approval attempt failed: {detail.providerError}</p>
      )}

      {detail.status === 'approved' && !detail.decryptFailed && (
        <div className="mt-3">
          {mode === null && (
            <button onClick={() => setMode('revoke')} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-white border border-red-200 text-red-700 hover:bg-red-50">
              <X className="h-4 w-4" />Disapprove
            </button>
          )}
          {mode === 'revoke' && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-2">
              <p className="text-xs text-red-900">
                {isBank
                  ? 'Payments stop going to this bank account: the agency’s Paystack subaccount is unlinked and deactivated, so pilgrims cannot pay this agency by card until you approve again.'
                  : 'Automatic M-Pesa payouts to this destination stop.'}
                {' '}The agent sees your reason and can send new details. You can also approve these again later.
              </p>
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500}
                placeholder="Reason the agency will see, e.g. 'Please confirm the account name matches your company'"
                className="w-full px-3 py-2 border border-red-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-300" />
              <div className="flex gap-2">
                <button disabled={busy || reason.trim().length < 5} onClick={() => act('revoke')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}Disapprove
                </button>
                <button disabled={busy} onClick={() => { setMode(null); setReason(''); setActError(''); }} className="px-3 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}

      {(detail.status === 'pending' || detail.status === 'rejected') && !detail.decryptFailed && (
        <div className="mt-3">
          {mode === null && detail.status === 'rejected' && (
            <button onClick={() => setMode('approve')} className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700">
              <CheckCircle2 className="h-4 w-4" />Approve
            </button>
          )}
          {mode === null && detail.status === 'pending' && (
            <div className="flex gap-2">
              <button onClick={() => setMode('approve')} className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700">
                <CheckCircle2 className="h-4 w-4" />Approve
              </button>
              <button onClick={() => setMode('reject')} className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-white border border-red-200 text-red-700 hover:bg-red-50">
                <X className="h-4 w-4" />Reject
              </button>
            </div>
          )}
          {mode === 'approve' && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 space-y-2">
              <p className="text-xs text-amber-900">
                {isBank
                  ? 'This creates or updates the agency’s Paystack subaccount. Card payouts for this agency will settle to this account.'
                  : 'Automatic M-Pesa payouts for this agency will go to this destination.'}
                {' '}Confirm the details with the agency (e.g. a call to their registered number) before approving.
              </p>
              <div className="flex gap-2">
                <button disabled={busy} onClick={() => act('approve')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50">
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}I've verified them, approve
                </button>
                <button disabled={busy} onClick={() => setMode(null)} className="px-3 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
              </div>
            </div>
          )}
          {mode === 'reject' && (
            <div className="space-y-2">
              <textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} maxLength={500}
                placeholder="Reason the agency will see, e.g. 'Account name doesn't match your registered company'"
                className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-red-300" />
              <div className="flex gap-2">
                <button disabled={busy || reason.trim().length < 5} onClick={() => act('reject')} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-medium bg-red-600 text-white hover:bg-red-700 disabled:opacity-50">
                  {busy && <Loader2 className="h-4 w-4 animate-spin" />}Reject
                </button>
                <button disabled={busy} onClick={() => { setMode(null); setReason(''); }} className="px-3 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// ── Full details for one agent ──────────────────────────────────────────────
export const AgentPayoutModal = ({ request, agentId, agentName, onClose, onChanged }) => {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await request('GET', `/superadmin/payout-details/agent/${encodeURIComponent(agentId)}`);
      setData(res.data);
    } catch (err) {
      setError(err.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [request, agentId]);

  useEffect(() => { load(); }, [load]);

  const changed = () => { load(); onChanged?.(); };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="w-full max-w-xl bg-white rounded-2xl shadow-2xl flex flex-col max-h-[90vh]">
        <div className="px-5 py-4 border-b border-gray-100 flex items-start justify-between gap-3">
          <div>
            <h3 className="font-semibold text-gray-900">Payout details</h3>
            <p className="text-xs text-gray-500 mt-0.5">
              {data?.agentName || agentName || 'Agency'}{data?.agentNumber ? ` · ${data.agentNumber}` : ''}{data?.agentEmail ? ` · ${data.agentEmail}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={load} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100" aria-label="Reload"><RefreshCw className="h-4 w-4" /></button>
            <button onClick={onClose} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100" aria-label="Close"><X className="h-5 w-5" /></button>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          {loading && !data ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-gray-400" /></div>
          ) : error ? (
            <p className="text-sm text-red-600 flex items-start gap-2"><AlertCircle className="h-4 w-4 mt-0.5" />{error}</p>
          ) : (
            <>
              {!data.bank && !data.mpesa && (
                <p className="text-sm text-gray-500 text-center py-6">This agency hasn't added payout details yet.</p>
              )}
              {data.mpesa && <SubmissionCard request={request} detail={data.mpesa} onChanged={changed} />}
              {data.bank && <SubmissionCard request={request} detail={data.bank} onChanged={changed} />}

              <div className="rounded-2xl bg-gray-50 p-4">
                <p className="text-xs font-semibold text-gray-600 uppercase tracking-wide mb-2">Currently used for payouts</p>
                {data.liveAccounts?.length ? data.liveAccounts.map((a, i) => (
                  <p key={i} className="text-sm text-gray-800">
                    {a.provider === 'safaricom'
                      ? <>M-Pesa {channelLabel(a.channel)} <span className="font-mono">{a.number}</span></>
                      : <>Paystack <span className="font-mono">{a.subaccountCode}</span> ({a.currency})</>}
                    <span className="text-xs text-gray-400"> · verified {fmtDate(a.verifiedAt)}</span>
                  </p>
                )) : <p className="text-sm text-gray-500">None. Payouts for this agency go to manual review.</p>}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// ── Status per agent, for badges in lists ───────────────────────────────────
export const usePayoutStatusByAgent = (request) => {
  const [map, setMap] = useState({});
  const load = useCallback(async () => {
    try {
      const res = await request('GET', '/superadmin/payout-details?status=all');
      const next = {};
      for (const r of res.data || []) (next[r.agentId] ??= {})[r.method] = r.status;
      setMap(next);
    } catch { /* badges are a convenience; the modal shows errors */ }
  }, [request]);
  useEffect(() => { load(); }, [load]);
  return { byAgent: map, reload: load };
};

// ── Review queue ────────────────────────────────────────────────────────────
export const PayoutSubmissionsSection = ({ request }) => {
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(null); // { agentId, agentName }

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const res = await request('GET', `/superadmin/payout-details?status=${status}`);
      setRows(res.data || []);
    } catch (err) {
      setError(err.message || 'Failed to load');
    } finally {
      setLoading(false);
    }
  }, [request, status]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm">
      <div className="px-4 sm:px-5 py-4 border-b border-gray-100 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <h3 className="font-semibold text-gray-900 text-sm">Agency payout details</h3>
          <p className="text-xs text-gray-500 mt-0.5">Bank and M-Pesa details entered by agencies. Nothing is paid to them until you approve.</p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {['pending', 'approved', 'rejected', 'all'].map((s) => (
            <button key={s} onClick={() => setStatus(s)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize ${status === s ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
              {s}
            </button>
          ))}
        </div>
      </div>
      <div className="p-4 sm:p-5 min-w-0">
        {error && <p className="text-sm text-red-600 mb-3 flex items-start gap-2"><AlertCircle className="h-4 w-4 mt-0.5" />{error}{/500/.test(error) ? ' (Has the agent_payout_details migration been run?)' : ''}</p>}
        {loading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-gray-400" /></div>
        ) : rows.length === 0 ? (
          <p className="text-sm text-gray-400 text-center py-6">No {status === 'all' ? '' : status} submissions.</p>
        ) : (
          <div className="overflow-x-auto"><table className="w-full text-sm min-w-[640px]">
            <thead><tr className="text-xs text-gray-500 uppercase text-left"><th className="py-2">Agency</th><th>Method</th><th>Details</th><th>Status</th><th>Submitted</th><th /></tr></thead>
            <tbody className="divide-y divide-gray-50">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="py-2">{r.agentName || r.agentEmail || r.agentId?.slice(0, 8)}{r.agentNumber ? <span className="text-xs text-gray-400"> · {r.agentNumber}</span> : null}</td>
                  <td>{r.method === 'bank' ? 'Bank' : 'M-Pesa'}</td>
                  <td className="font-mono text-xs">{r.method === 'bank' ? `${r.bankName} ${r.accountNumber} ${r.currency}` : `${channelLabel(r.channel)} ${r.number}`}</td>
                  <td><PayoutStatusPill status={r.status} /></td>
                  <td className="text-xs text-gray-500">{fmtDate(r.updatedAt)}</td>
                  <td className="text-right">
                    <button onClick={() => setOpen({ agentId: r.agentId, agentName: r.agentName })} className="px-3 py-1.5 rounded-lg text-xs font-medium bg-blue-50 text-blue-700 hover:bg-blue-100">Review</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table></div>
        )}
      </div>
      {open && <AgentPayoutModal request={request} agentId={open.agentId} agentName={open.agentName} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
};

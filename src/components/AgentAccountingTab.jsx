import React, { useState, useEffect, useCallback } from 'react';
import {
  DollarSign, Clock, CheckCircle, RefreshCw, AlertCircle,
  Loader, ChevronDown, ChevronUp, Search, ChevronRight,
} from 'lucide-react';

const API = import.meta.env.VITE_API_URL || '';

// Agents think in USD (what they were "sold" the package for) — that's the
// primary figure here. KES is shown as a small secondary line since that's
// what Safaricom/Pesapal actually settled.
const fmtUsd = (n) =>
  n == null ? '—' : `$${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const fmtKes = (n) =>
  n == null ? '—' : `KES ${Number(n).toLocaleString('en-US')}`;

const SummaryCard = ({ icon: Icon, label, value, sub, loading, accent }) => (
  <div className={`bg-white rounded-2xl p-5 shadow-sm border border-gray-100 flex items-start gap-4`}>
    <div className={`p-3 rounded-xl ${accent}`}>
      <Icon className="h-5 w-5 text-white" />
    </div>
    <div className="flex-1 min-w-0">
      <p className="text-xs text-gray-500 mb-1">{label}</p>
      {loading
        ? <div className="h-6 w-28 bg-gray-200 rounded animate-pulse" />
        : <p className="text-xl font-bold text-gray-900 truncate">{value}</p>
      }
      {sub && !loading && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  </div>
);

const StatusBadge = ({ disbursed }) =>
  disbursed
    ? <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-700"><CheckCircle className="h-3 w-3" />Paid</span>
    : <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-700"><Clock className="h-3 w-3" />Pending</span>;

// Paystack / M-Pesa (new model) rows carry `provider` and a frozen fee breakdown.
// Rows without it use the standard platform-fee model and render as before.
const PROVIDER_LABEL = { paystack: 'Paystack', safaricom: 'M-Pesa' };

const MethodBadge = ({ provider }) => (
  <span className={`inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold ${
    provider === 'paystack' ? 'bg-sky-50 text-sky-700'
      : provider === 'safaricom' ? 'bg-green-50 text-green-700'
      : 'bg-gray-100 text-gray-600'}`}>
    {PROVIDER_LABEL[provider] || 'Standard'}
  </span>
);

const SETTLEMENT_BADGE = {
  SETTLED:      ['bg-emerald-100 text-emerald-700', 'Paid'],
  SENT:         ['bg-blue-100 text-blue-700', 'Payout sent'],
  QUEUED:       ['bg-blue-100 text-blue-700', 'Payout processing'],
  PENDING:      ['bg-amber-100 text-amber-700', 'Pending'],
  ADMIN_REVIEW: ['bg-orange-100 text-orange-700', 'Under review'],
  FAILED:       ['bg-red-100 text-red-700', 'Payout issue'],
};

const RowStatus = ({ t }) => {
  if (!t.provider) return <StatusBadge disbursed={t.disbursed} />;
  const [cls, label] = SETTLEMENT_BADGE[t.settlementStatus] || SETTLEMENT_BADGE.PENDING;
  const text = t.provider === 'paystack' && t.settlementStatus === 'SETTLED' ? 'Paid by Paystack' : label;
  return <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${cls}`}>{t.settlementStatus === 'SETTLED' ? <CheckCircle className="h-3 w-3" /> : <Clock className="h-3 w-3" />}{text}</span>;
};

const fmtIn = (currency, n) =>
  n == null ? '—' : currency === 'USD' ? fmtUsd(n) : `KES ${Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// Full deduction breakdown for one Paystack / M-Pesa booking, in the currency the client paid.
const Breakdown = ({ t }) => {
  const b = t.breakdown || {};
  const c = b.currency || 'KES';
  // Under the standard 6% every provider fee is Umrah Market's (inside the 6%);
  // only older 3.5% bookings had fees deducted from the agency.
  const agencyPaidFees = t.feesBorneBy !== 'umrahmarket';
  const line = (label, value, strong) => (
    <div className={`flex justify-between gap-6 ${strong ? 'font-semibold text-gray-900' : 'text-gray-600'}`}>
      <span>{label}</span><span className="tabular-nums">{value}</span>
    </div>
  );
  return (
    <div className="grid gap-6 md:grid-cols-2 text-xs">
      <div className="space-y-1.5">
        {line('Package price (gross)', fmtIn(c, b.gross))}
        {line(agencyPaidFees
          ? `UmrahMarket commission (${b.commissionRatePct}%)`
          : `Standard deduction (${b.commissionRatePct}%, includes all transaction costs)`, `− ${fmtIn(c, b.commission)}`)}
        {agencyPaidFees && b.processingFee ? line('Payment processing fee (Paystack)', `− ${fmtIn(c, b.processingFee)}`) : null}
        {agencyPaidFees && b.disbursementFee ? line('M-Pesa payout fee', `− ${fmtIn(c, b.disbursementFee)}`) : null}
        {line('Total deductions', `− ${fmtIn(c, b.totalDeductions)}`)}
        <div className="border-t border-gray-200 pt-1.5">{line('Expected settlement', fmtIn(c, b.expectedSettlement), true)}</div>
        {b.actualSettlement != null && line('Actual settlement', fmtIn(c, b.actualSettlement), true)}
      </div>
      <div className="space-y-1.5 text-gray-600">
        {line('Payment method', PROVIDER_LABEL[t.provider])}
        {line('Settlement', t.provider === 'paystack' ? 'Split by Paystack to your bank' : 'Automatic M-Pesa payout')}
        {line('Status', <RowStatus t={t} />)}
        {line('Reference', <span className="font-mono">{t.settlementReference || t.mpesaRef || '—'}</span>)}
        {b.collectionFee ? (
          <p className="text-[11px] text-gray-400 pt-1">
            {t.provider === 'paystack'
              ? `The client paid an international card charge (${fmtIn(c, b.collectionFee)}) on top; it is not deducted from you.`
              : `The client paid the M-Pesa collection fee (${fmtIn(c, b.collectionFee)}) on top; it is not deducted from you.`}
          </p>
        ) : null}
      </div>
    </div>
  );
};

export default function AgentAccountingTab() {
  const [summary, setSummary] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');      // 'all' | 'pending' | 'disbursed'
  const [search, setSearch] = useState('');
  const [sortDesc, setSortDesc] = useState(true);
  const [expanded, setExpanded] = useState(() => new Set());
  const toggle = (id) => setExpanded(prev => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [sumRes, txRes] = await Promise.all([
        fetch(`${API}/api/agent_accounting/summary`, { credentials: 'include' }),
        fetch(`${API}/api/agent_accounting/transactions?limit=200`, { credentials: 'include' }),
      ]);

      if (!sumRes.ok || !txRes.ok) throw new Error('Failed to fetch accounting data');

      const sumJson = await sumRes.json();
      const txJson  = await txRes.json();

      if (!sumJson.success) throw new Error(sumJson.message);
      if (!txJson.success)  throw new Error(txJson.message);

      setSummary(sumJson.data);
      setTransactions(txJson.data ?? []);
    } catch (err) {
      setError(err.message || 'Failed to load accounting data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Client-side filter + search
  const visible = transactions
    .filter(t => {
      if (filter === 'pending')   return !t.disbursed;
      if (filter === 'disbursed') return  t.disbursed;
      return true;
    })
    .filter(t => {
      if (!search) return true;
      const q = search.toLowerCase();
      return (
        t.packageName.toLowerCase().includes(q) ||
        t.clientName.toLowerCase().includes(q) ||
        (t.mpesaRef ?? '').toLowerCase().includes(q)
      );
    })
    .sort((a, b) => {
      const da = new Date(a.paidAt).getTime();
      const db = new Date(b.paidAt).getTime();
      return sortDesc ? db - da : da - db;
    });

  const totalEarnedUsd = (summary?.pendingAmountUsd ?? 0) + (summary?.disbursedAmountUsd ?? 0);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl md:text-2xl font-bold text-gray-900">Accounting</h2>
        <button
          onClick={fetchData}
          disabled={loading}
          className="flex items-center gap-2 px-3 py-2 border border-gray-200 rounded-lg hover:bg-gray-50 transition-colors text-sm text-gray-600 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Summary Cards — USD primary, KES sub-line */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <SummaryCard
          icon={DollarSign}
          label="Total Earned (All Time)"
          value={fmtUsd(totalEarnedUsd)}
          sub={`${fmtKes((summary?.pendingAmount ?? 0) + (summary?.disbursedAmount ?? 0))} · ${(summary?.pendingCount ?? 0) + (summary?.disbursedCount ?? 0)} bookings`}
          loading={loading}
          accent="bg-gradient-to-br from-blue-500 to-indigo-600"
        />
        <SummaryCard
          icon={Clock}
          label="Pending Disbursement"
          value={fmtUsd(summary?.pendingAmountUsd)}
          sub={`${fmtKes(summary?.pendingAmount)} · ${summary?.pendingCount ?? 0} booking${summary?.pendingCount !== 1 ? 's' : ''}`}
          loading={loading}
          accent="bg-gradient-to-br from-amber-400 to-orange-500"
        />
        <SummaryCard
          icon={CheckCircle}
          label="Total Disbursed"
          value={fmtUsd(summary?.disbursedAmountUsd)}
          sub={`${fmtKes(summary?.disbursedAmount)} · ${summary?.disbursedCount ?? 0} booking${summary?.disbursedCount !== 1 ? 's' : ''}`}
          loading={loading}
          accent="bg-gradient-to-br from-emerald-500 to-teal-600"
        />
        <SummaryCard
          icon={DollarSign}
          label="Pending Transactions"
          value={String(summary?.pendingCount ?? 0)}
          sub="awaiting disbursement"
          loading={loading}
          accent="bg-gradient-to-br from-purple-500 to-pink-500"
        />
      </div>

      {/* Transactions Table */}
      <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
        {/* Table Controls */}
        <div className="p-4 border-b border-gray-100 flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <input
              type="text"
              placeholder="Search package, client, ref…"
              value={search}
              onChange={e => setSearch(e.target.value)}
              className="w-full pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>
          <div className="flex gap-1.5">
            {['all', 'pending', 'disbursed'].map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium capitalize transition-colors ${
                  filter === f
                    ? 'bg-blue-600 text-white'
                    : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <span className="text-xs text-gray-400 ml-auto">{visible.length} record{visible.length !== 1 ? 's' : ''}</span>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 p-6 text-red-600">
            <AlertCircle className="h-5 w-5 flex-shrink-0" />
            <div>
              <p className="text-sm font-medium">Failed to load accounting data</p>
              <p className="text-xs text-red-400 mt-0.5">{error}</p>
            </div>
            <button onClick={fetchData} className="ml-auto text-xs underline">Retry</button>
          </div>
        )}

        {/* Loading skeleton */}
        {loading && !error && (
          <div className="divide-y divide-gray-50">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 px-5 py-4 animate-pulse">
                <div className="h-4 bg-gray-200 rounded w-1/4" />
                <div className="h-4 bg-gray-200 rounded w-1/5" />
                <div className="h-4 bg-gray-200 rounded w-1/6 ml-auto" />
                <div className="h-6 bg-gray-100 rounded-full w-16" />
              </div>
            ))}
          </div>
        )}

        {/* Empty */}
        {!loading && !error && visible.length === 0 && (
          <div className="flex flex-col items-center justify-center py-16 text-center">
            <DollarSign className="h-10 w-10 text-gray-200 mb-3" />
            <p className="text-sm font-medium text-gray-500">No transactions found</p>
            <p className="text-xs text-gray-400 mt-1">
              {transactions.length > 0 ? 'Try changing filters' : 'Earnings will appear once clients book your packages'}
            </p>
          </div>
        )}

        {/* Table */}
        {!loading && !error && visible.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 text-xs text-gray-500 uppercase tracking-wide">
                  <th className="px-5 py-3 text-left font-semibold">Package</th>
                  <th className="px-4 py-3 text-left font-semibold">Client</th>
                  <th className="px-4 py-3 text-left font-semibold">Method</th>
                  <th className="px-4 py-3 text-right font-semibold">Booking Amount</th>
                  <th className="px-4 py-3 text-right font-semibold">Your Share</th>
                  <th
                    className="px-4 py-3 text-left font-semibold cursor-pointer select-none"
                    onClick={() => setSortDesc(v => !v)}
                  >
                    <span className="inline-flex items-center gap-1">
                      Date {sortDesc ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronUp className="h-3.5 w-3.5" />}
                    </span>
                  </th>
                  <th className="px-4 py-3 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {visible.map(t => (
                  <React.Fragment key={t.id}>
                  <tr
                    className={`hover:bg-gray-50 transition-colors ${t.provider ? 'cursor-pointer' : ''}`}
                    onClick={t.provider ? () => toggle(t.id) : undefined}
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-gray-900 truncate max-w-[180px] flex items-center gap-1">
                        {t.provider && (expanded.has(t.id)
                          ? <ChevronDown className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />
                          : <ChevronRight className="h-3.5 w-3.5 text-gray-400 flex-shrink-0" />)}
                        {t.packageName}
                      </p>
                      {t.mpesaRef && (
                        <p className="text-[11px] text-gray-400 font-mono mt-0.5">{t.mpesaRef}</p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-gray-600">{t.clientName}</td>
                    <td className="px-4 py-3.5"><MethodBadge provider={t.provider} /></td>
                    <td className="px-4 py-3.5 text-right text-gray-700 font-medium">
                      {fmtUsd(t.amountUsd)}
                      <p className="text-[11px] text-gray-400 font-normal">{fmtKes(t.amount)}</p>
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <span className={`font-bold ${t.disbursed ? 'text-emerald-600' : 'text-blue-600'}`}>
                        {fmtUsd(t.agentShareUsd)}
                      </span>
                      <p className="text-[11px] text-gray-400 font-normal">{fmtKes(t.agentShare)}</p>
                      {t.heldByUmrahMarket && (
                        <p className="text-[10px] text-gray-400 font-normal">
                          after {t.agentCutPct}% ({fmtKes(t.platformFee)}), which includes all transaction and transfer costs
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-gray-400 whitespace-nowrap">
                      {t.paidAt
                        ? new Date(t.paidAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' })
                        : '—'}
                      {t.disbursed && t.disbursedAt && (
                        <p className="text-[11px] text-emerald-500 mt-0.5">
                          Paid {new Date(t.disbursedAt).toLocaleDateString('en-KE', { day: 'numeric', month: 'short' })}
                        </p>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <RowStatus t={t} />
                    </td>
                  </tr>
                  {t.provider && expanded.has(t.id) && (
                    <tr className="bg-gray-50/60">
                      <td colSpan={7} className="px-5 py-4"><Breakdown t={t} /></td>
                    </tr>
                  )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
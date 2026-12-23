// Agent dashboard → Clients → "Paying in bits": pilgrims paying for this
// agency's packages through a payment plan. They become normal booked clients
// (in the list below) once fully paid.
import React, { useCallback, useEffect, useState } from 'react';
import { Wallet, Loader2, Phone, Mail, CalendarClock, Sparkles, CheckCircle2, AlertTriangle } from 'lucide-react';
import { request } from '../../../api';
import { AGENT_CUT_PCT, AGENT_CUT_BREAKDOWN } from '../../../paymentPlans/agentCut';

const fmtKes = (n) => `KES ${Math.round(Number(n) || 0).toLocaleString('en-KE')}`;
const fmtDate = (d) => (d ? new Date(String(d).length <= 10 ? `${d}T00:00:00Z` : d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** Shared loader so the menu badge and the section use one request. */
export function useInstalmentClients() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try {
      const res = await request({ method: 'get', url: '/deposit-plans/agent/clients' });
      setRows(res.data?.data || []);
      setError('');
    } catch (err) {
      setRows((r) => r || []);
      setError(err?.response?.data?.message || err?.data?.message || '');
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 5 * 60_000);
    return () => clearInterval(t);
  }, [load]);
  const open = (rows || []).filter((r) => r.status !== 'COMPLETED');
  return { rows, open, newCount: open.filter((r) => r.isNew).length, error, reload: load };
}

const STATUS = {
  ACTIVE:    { label: 'Paying',          cls: 'bg-emerald-100 text-emerald-700', Icon: Wallet },
  OVERDUE:   { label: 'Deadline passed', cls: 'bg-amber-100 text-amber-800',     Icon: AlertTriangle },
  COMPLETED: { label: 'Fully paid',      cls: 'bg-blue-100 text-blue-700',       Icon: CheckCircle2 },
};

export default function InstalmentClients({ rows, error, search = '' }) {
  if (rows === null) {
    return <div className="flex justify-center py-6"><Loader2 className="h-5 w-5 animate-spin text-emerald-500" /></div>;
  }
  const q = search.trim().toLowerCase();
  const list = rows.filter((r) => !q
    || r.name.toLowerCase().includes(q)
    || (r.email || '').toLowerCase().includes(q)
    || (r.packageName || '').toLowerCase().includes(q));
  if (rows.length === 0 && !error) return null;

  return (
    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-semibold text-gray-900">
            <Wallet className="h-4 w-4 text-emerald-600" /> Paying by deposit
            <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">{rows.filter((r) => r.status !== 'COMPLETED').length} active</span>
          </h3>
          <p className="mt-0.5 text-xs text-gray-500 max-w-2xl">
            These pilgrims are paying for your packages in deposits. Umrah Market holds the money; the booking is confirmed and appears in your client list once they have paid in full.
          </p>
          <p className="mt-1 text-xs text-gray-500 max-w-2xl">
            <strong className="text-gray-700">Your final amount</strong> = package price minus {AGENT_CUT_PCT}% ({AGENT_CUT_BREAKDOWN.map((l) => `${l.pct}% ${l.label.toLowerCase()}`).join(', ')}). M-Pesa, card and transfer costs all come out of the {AGENT_CUT_PCT}%, so nothing else is deducted.
          </p>
        </div>
      </div>
      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}
      {list.length === 0 && rows.length > 0 && <p className="mt-3 text-sm text-gray-500">No matches for your search.</p>}

      <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-3">
        {list.map((r) => {
          const s = STATUS[r.status] || STATUS.ACTIVE;
          return (
            <div key={r.planId} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold text-gray-900">
                    <span className="break-words">{r.name}</span>
                    {r.isNew && r.status === 'ACTIVE' && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-700"><Sparkles className="h-3 w-3" /> New client</span>
                    )}
                  </p>
                  <p className="mt-0.5 text-xs text-gray-500 line-clamp-2">{r.packageName}</p>
                </div>
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${s.cls}`}><s.Icon className="h-3 w-3" /> {s.label}</span>
              </div>

              <div className="mt-3">
                <div className="flex justify-between text-xs">
                  <span className="text-gray-500">Paid <strong className="text-gray-900">{fmtKes(r.paidKes)}</strong> of {fmtKes(r.totalKes)}</span>
                  <span className="font-semibold text-emerald-600">{r.percent}%</span>
                </div>
                <div className="mt-1.5 h-2.5 rounded-full bg-gray-100 overflow-hidden">
                  <div className="h-full rounded-full bg-gradient-to-r from-emerald-600 to-amber-400" style={{ width: `${Math.max(2, r.percent)}%` }} />
                </div>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-lg bg-gray-50 px-2.5 py-2">
                  <p className="text-gray-500">You will receive</p>
                  <p className="font-semibold text-gray-900">{fmtKes(r.agentShareKes)}</p>
                  <p className="text-[10px] text-gray-400">price − {r.commissionPct}% ({fmtKes(r.commissionKes)}), nothing else deducted</p>
                </div>
                <div className="rounded-lg bg-gray-50 px-2.5 py-2">
                  <p className="flex items-center gap-1 text-gray-500"><CalendarClock className="h-3 w-3" /> Pay in full by</p>
                  <p className="font-semibold text-gray-900">{fmtDate(r.deadline)}</p>
                  <p className="text-[10px] text-gray-400">{r.lastPaymentAt ? `Last payment ${fmtDate(r.lastPaymentAt)}` : `Started ${fmtDate(r.startedAt)}`}</p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
                {r.phone && <a href={`tel:${r.phone}`} className="inline-flex items-center gap-1 hover:text-emerald-700"><Phone className="h-3 w-3" /> {r.phone}</a>}
                {r.email && <a href={`mailto:${r.email}`} className="inline-flex items-center gap-1 hover:text-emerald-700 break-all"><Mail className="h-3 w-3" /> {r.email}</a>}
                <span>{r.travelerCount || 1} traveller{(r.travelerCount || 1) > 1 ? 's' : ''}</span>
                {r.departureDate && <span>Departs {fmtDate(r.departureDate)}</span>}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// Superadmin → Packages → Suspend (mode 'suspend') or, for a suspended package
// the agent has updated, Request more changes (mode 'changes'). Asks for the
// reason (emailed to the agent and shown when they next log in), then calls
// onConfirm(reason).
import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Loader2, PauseCircle, X } from 'lucide-react';

const REASON_MIN = 10;
const REASON_MAX = 1000;

const TEMPLATES = [
  'Photos show phone numbers, emails or a website. Please remove all contact details from the photos and re-upload them.',
  'The price or what is included does not match the hotel and dates shown. Please correct the package details.',
  'Hotel details are incomplete or incorrect (name, rating or distance). Please update them.',
];

export default function PackageSuspendModal({ pkg, onConfirm, onClose, loading, mode = 'suspend' }) {
  const changes = mode === 'changes';
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const ref = useRef(null);
  useEffect(() => { ref.current?.focus(); }, []);
  if (!pkg) return null;

  const len = reason.trim().length;
  const valid = len >= REASON_MIN && len <= REASON_MAX;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4"
      onClick={(e) => e.target === e.currentTarget && !loading && onClose()}>
      <div role="dialog" aria-modal="true" aria-labelledby="suspend-title"
        className="w-full sm:max-w-lg max-h-[92dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-5 shadow-2xl space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500">
              <PauseCircle className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 id="suspend-title" className="font-bold text-gray-900">{changes ? 'Request more changes' : 'Suspend package'}</h3>
              <p className="text-xs text-gray-500 line-clamp-1">{pkg.name}{pkg.agentName ? ` · ${pkg.agentName}` : ''}</p>
            </div>
          </div>
          <button onClick={onClose} disabled={loading} className="rounded-lg p-1.5 hover:bg-gray-100" aria-label="Close"><X className="h-4 w-4 text-gray-500" /></button>
        </div>

        <div className="flex gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <p>
            {changes
              ? 'The package stays suspended. The agent gets this by email and sees it when they next log in, then edits the package again.'
              : 'The package is hidden from pilgrims and cannot be booked until you accept the agent\'s changes. Bookings already made are not affected. The agent gets this reason by email and sees it when they next log in.'}
          </p>
        </div>

        <div>
          <label htmlFor="suspend-reason" className="mb-1 block text-sm font-medium text-gray-700">
            {changes ? 'What still needs to change' : 'Reason for suspending'} <span className="text-red-500">*</span>
          </label>
          <textarea id="suspend-reason" ref={ref} rows={5} maxLength={REASON_MAX} value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Tell the agent exactly what to change so the package can go live again…"
            className="w-full resize-none rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-500" />
          <div className="mt-1 flex justify-between text-[11px]">
            <span className={len > 0 && len < REASON_MIN ? 'text-red-600' : 'text-gray-400'}>
              {len > 0 && len < REASON_MIN ? `At least ${REASON_MIN} characters` : 'Be specific: the agent fixes what you write here.'}
            </span>
            <span className="text-gray-400">{len}/{REASON_MAX}</span>
          </div>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-medium text-gray-500">Quick reasons</p>
          <div className="flex flex-col gap-1.5">
            {TEMPLATES.map((t) => (
              <button key={t} type="button" onClick={() => setReason(t)}
                className="rounded-lg border border-gray-200 px-3 py-2 text-left text-xs text-gray-700 hover:border-amber-300 hover:bg-amber-50">
                {t}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
            {error === 'Endpoint not found'
              ? 'The server does not have this feature yet. Deploy the latest backend, then try again.'
              : error}
          </p>
        )}

        <div className="flex gap-3">
          <button onClick={onClose} disabled={loading} className="flex-1 rounded-lg border border-gray-300 py-2 text-sm hover:bg-gray-50 disabled:opacity-50">Cancel</button>
          <button onClick={async () => {
            setError('');
            try { await onConfirm(reason.trim()); } catch (e) { setError(e?.message || 'Something went wrong. Please try again.'); }
          }} disabled={loading || !valid}
            className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-amber-600 py-2 text-sm font-semibold text-white hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50">
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <PauseCircle className="h-4 w-4" />} {changes ? 'Send to agent' : 'Suspend and notify agent'}
          </button>
        </div>
      </div>
    </div>
  );
}

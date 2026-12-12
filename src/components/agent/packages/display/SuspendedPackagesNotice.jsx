// Suspended packages, agent side.
//   • Pop-up on login for any suspension the agent has not seen yet (reason
//     from Umrah Market). "I understand" records that it was seen.
//   • A banner on every tab while any package is suspended.
//   • "I've made the changes" tells Umrah Market to review (editing the
//     package does this automatically too).
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Loader2, PauseCircle } from 'lucide-react';
import { request } from '../../../../api';

export function useSuspendedPackages() {
  const [rows, setRows] = useState([]);
  const load = useCallback(async () => {
    try {
      const res = await request({ method: 'get', url: '/packages/suspensions' });
      setRows(res.data?.data || []);
    } catch {
      /* not migrated yet / offline: show nothing */
    }
  }, []);
  useEffect(() => {
    load();
    const t = setInterval(load, 5 * 60_000);
    return () => clearInterval(t);
  }, [load]);

  const acknowledge = useCallback(async (ids) => {
    setRows((r) => r.map((p) => (ids.includes(p.id) ? { ...p, seen: true } : p)));
    try { await request({ method: 'post', url: '/packages/suspensions/seen', data: { packageIds: ids } }); } catch { /* shown again next login */ }
  }, []);

  const reportChanges = useCallback(async (id) => {
    const res = await request({ method: 'post', url: `/packages/${id}/suspension/changes-made` });
    await load();
    return res.data?.message;
  }, [load]);

  return { rows, reload: load, acknowledge, reportChanges };
}

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export function SuspendedPopup({ rows, onAcknowledge, onOpenPackages }) {
  const unseen = rows.filter((p) => !p.seen);
  if (!unseen.length) return null;
  const ids = unseen.map((p) => p.id);
  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4">
      <div role="alertdialog" aria-modal="true" aria-labelledby="susp-title"
        className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-white p-5 shadow-2xl space-y-4">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-600">
            <PauseCircle className="h-6 w-6 text-white" />
          </div>
          <div>
            <h2 id="susp-title" className="text-lg font-bold text-gray-900">
              {unseen.length === 1 ? 'A package has been suspended' : `${unseen.length} packages have been suspended`}
            </h2>
            <p className="text-xs text-gray-500">Hidden from pilgrims until the changes below are made.</p>
          </div>
        </div>

        <div className="space-y-3">
          {unseen.map((p) => (
            <div key={p.id} className="rounded-xl border border-red-200 bg-red-50 p-3">
              <p className="text-sm font-semibold text-gray-900">{p.name}</p>
              <p className="text-[11px] text-gray-500">Suspended {fmtDate(p.suspendedAt)}</p>
              <p className="mt-2 text-xs font-semibold text-red-800">Reason from Umrah Market</p>
              <p className="mt-0.5 whitespace-pre-line text-sm text-red-900">{p.reason}</p>
            </div>
          ))}
        </div>

        <p className="text-xs text-gray-600">
          Edit the package to fix this. When you save, it goes to Umrah Market to review. Once they accept your changes the package is live again. Bookings you already have are not affected.
          We have also sent this to your email.
        </p>

        <div className="flex flex-col-reverse sm:flex-row gap-2">
          <button onClick={() => onAcknowledge(ids)} className="flex-1 rounded-xl border border-gray-300 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50">
            I understand
          </button>
          <button onClick={() => { onAcknowledge(ids); onOpenPackages(); }}
            className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700">
            Go to my packages
          </button>
        </div>
      </div>
    </div>
  );
}

export function SuspendedBanner({ rows, onOpenPackages, onPackagesTab }) {
  if (!rows.length) return null;
  const waiting = rows.filter((p) => p.changesMadeAt).length;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
      <AlertTriangle className="h-5 w-5 flex-shrink-0 text-red-600" />
      <p className="flex-1 min-w-[200px] text-sm text-red-900">
        <strong>{rows.length === 1 ? `"${rows[0].name}" is suspended` : `${rows.length} packages are suspended`}</strong>
        {' '}and hidden from pilgrims until the changes Umrah Market asked for are made.
        {waiting ? ` ${waiting === rows.length ? 'Your changes are' : `${waiting} are`} waiting for review.` : ''}
      </p>
      {!onPackagesTab && (
        <button onClick={onOpenPackages} className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700">
          See why
        </button>
      )}
    </div>
  );
}

/** Reason box + "I've made the changes" for one suspended package card. */
export function SuspendedReason({ pkg, onReportChanges }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  if (pkg.status !== 'Suspended') return null;
  const done = !!pkg.suspension_changes_at || !!msg;
  return (
    <div className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-xs">
      <p className="font-semibold text-red-800">Suspended by Umrah Market</p>
      {pkg.suspension_reason && <p className="mt-1 whitespace-pre-line text-red-900">{pkg.suspension_reason}</p>}
      {done ? (
        <p className="mt-2 text-blue-700">{msg || 'Your changes are waiting for Umrah Market to review and accept.'}</p>
      ) : onReportChanges ? (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setErr('');
            try { setMsg(await onReportChanges(pkg.id) || 'Thank you. Umrah Market will review your package.'); }
            catch (e) { setErr(e.message || 'Could not send. Try again.'); }
            finally { setBusy(false); }
          }}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-2.5 py-1 font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50">
          {busy && <Loader2 className="h-3 w-3 animate-spin" />} I've made the changes
        </button>
      ) : null}
      {err && <p className="mt-1 text-red-700">{err}</p>}
      <p className="mt-1 text-[11px] text-red-700/80">Edit the package to fix it; saving sends it to Umrah Market to review; it goes live once they accept.</p>
    </div>
  );
}

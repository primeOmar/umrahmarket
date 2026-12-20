// Superadmin → Passports
// The second check: every passport that passed (or failed) the automatic check
// lands here. Approving releases it to the agent (details + scan) and notifies
// the pilgrim and agent; rejecting asks the pilgrim to upload again.
// API: /api/superadmin/passports (routes/passportReview.routes.js)
import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle, CheckCircle, Clock, Eye, FileX, Loader, RefreshCw, ShieldCheck, Upload, UserSearch, X, XCircle,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { formatDistanceToNow } from 'date-fns';

const _base = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE || 'http://localhost:5000';
const BASE_API = _base.endsWith('/api') ? _base : `${_base}/api`;

async function refreshSuperadminToken() {
  const refreshToken = localStorage.getItem('superadmin_refresh_token');
  if (!refreshToken) return null;
  try {
    const r = await fetch(`${BASE_API}/superadmin/refresh`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }),
    });
    if (!r.ok) return null;
    const d = await r.json();
    const token = d?.data?.accessToken || d?.accessToken;
    if (token) localStorage.setItem('superadmin_token', token);
    return token || null;
  } catch { return null; }
}

async function api(path, options = {}) {
  const send = (token) => fetch(`${BASE_API}/superadmin/passports${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  let res = await send(localStorage.getItem('superadmin_token'));
  if (res.status === 401) {
    const fresh = await refreshSuperadminToken();
    if (fresh) res = await send(fresh);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.message || data.error || `HTTP ${res.status}`);
    e.code = data.code;
    throw e;
  }
  return data;
}

/** Passports waiting for a superadmin (badge on the nav item). */
export function usePassportReviewCount(enabled = true) {
  const [count, setCount] = useState(0);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    const load = () => api('?status=awaiting')
      .then((d) => { if (alive) setCount((d.counts?.awaiting || 0) + (d.counts?.manual || 0) + (d.counts?.failed || 0)); })
      .catch(() => {});
    load();
    const id = setInterval(load, 120_000);
    return () => { alive = false; clearInterval(id); };
  }, [enabled]);
  return count;
}

const FILTERS = [
  ['awaiting', 'Awaiting approval'],
  ['manual', 'Needs manual review'],
  ['failed', 'Failed check'],
  ['not_uploaded', 'Not uploaded yet'],
  ['approved', 'Approved'],
  ['rejected', 'Rejected'],
  ['all', 'All'],
];

// Badge colour per filter when not selected.
const COUNT_TONE = {
  manual: 'bg-orange-500 text-white',
  failed: 'bg-red-100 text-red-700',
  not_uploaded: 'bg-gray-200 text-gray-700',
};

const EMPTY_TEXT = {
  awaiting: 'No passports are waiting for approval.',
  manual: 'No passports need a manual review.',
  not_uploaded: 'Every active booking has a passport uploaded.',
};

function UploadBadge({ uploaded }) {
  return uploaded ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
      <Upload className="h-3 w-3" /> Passport uploaded
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-600 ring-1 ring-gray-200">
      <FileX className="h-3 w-3" /> No passport uploaded
    </span>
  );
}

function ManualReviewBanner() {
  return (
    <div className="mt-3 flex gap-2 rounded-lg border border-orange-300 bg-orange-50 p-2.5 text-xs text-orange-800">
      <UserSearch className="mt-0.5 h-4 w-4 flex-shrink-0" />
      <div>
        <p className="font-semibold">Needs manual review</p>
        <p>The automatic check could not read or match this passport after 3 tries. Open the photo, compare it with the details below, then approve or reject.</p>
      </div>
    </div>
  );
}

function NotUploadedCard({ row }) {
  return (
    <li className="rounded-2xl border border-dashed border-gray-300 bg-gray-50/60 p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">{row.pilgrim?.name || 'Pilgrim'}</p>
          <p className="text-xs text-gray-500">
            {row.pilgrim?.email || '—'}{row.pilgrim?.phone ? ` · ${row.pilgrim.phone}` : ''}
          </p>
          <p className="text-xs text-gray-500">{row.packageName}{row.agentName ? ` · ${row.agentName}` : ''}</p>
        </div>
        <UploadBadge uploaded={false} />
      </div>
      <p className="mt-3 text-xs text-gray-500">
        Booked {ago(row.bookedAt)}{row.bookingStatus ? ` · booking ${row.bookingStatus}` : ''}. Nothing to view or approve until the pilgrim uploads a passport photo.
      </p>
    </li>
  );
}

const TONE = {
  green: 'bg-emerald-100 text-emerald-700',
  blue: 'bg-blue-100 text-blue-700',
  amber: 'bg-amber-100 text-amber-800',
  red: 'bg-red-100 text-red-700',
  gray: 'bg-gray-100 text-gray-600',
};

const REJECT_PRESETS = [
  'The photo is blurry or cut off. Please upload a clear photo showing the whole photo page.',
  'The details typed do not match the passport. Please check the name, number and dates.',
  'This is not the passport photo page. Please upload the page with your photo and details.',
];

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const ago = (d) => { try { return d ? formatDistanceToNow(new Date(d), { addSuffix: true }) : ''; } catch { return ''; } };

function Field({ label, value }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] text-gray-400">{label}</dt>
      <dd className="truncate text-sm font-medium text-gray-800">{value || '—'}</dd>
    </div>
  );
}

function RejectDialog({ row, onCancel, onDone }) {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const ok = reason.trim().length >= 5;
  const submit = async () => {
    setBusy(true);
    try {
      const r = await api(`/${encodeURIComponent(row.id)}/reject`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) });
      toast.success(r.message || 'Rejected. The pilgrim was asked to upload again.');
      onDone();
    } catch (e) { toast.error(e.message); } finally { setBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onCancel}>
      <div className="w-full max-w-lg rounded-t-2xl bg-white p-5 sm:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-semibold text-gray-900">Reject {row.travelerName}&apos;s passport</h3>
        <p className="mt-1 text-sm text-gray-500">The pilgrim sees this reason in their dashboard, by email and on WhatsApp, and can upload again (3 new attempts). The agent receives nothing.</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {REJECT_PRESETS.map((p) => (
            <button key={p} type="button" onClick={() => setReason(p)} className="rounded-lg border border-gray-200 px-2 py-1 text-left text-xs text-gray-600 hover:bg-gray-50">{p.split('.')[0]}</button>
          ))}
        </div>
        <textarea value={reason} onChange={(e) => setReason(e.target.value.slice(0, 500))} rows={4}
          className="mt-3 w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400"
          placeholder="What should the pilgrim fix? (at least 5 characters)" />
        <div className="mt-3 flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded-lg px-4 py-2 text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
          <button type="button" onClick={submit} disabled={!ok || busy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50">
            {busy ? <Loader className="h-4 w-4 animate-spin" /> : <XCircle className="h-4 w-4" />} Reject
          </button>
        </div>
      </div>
    </div>
  );
}

function PassportCard({ row, onChanged }) {
  const [image, setImage] = useState(null);
  const [loadingImg, setLoadingImg] = useState(false);
  const [approving, setApproving] = useState(false);
  const [rejecting, setRejecting] = useState(false);

  const canApprove = row.adminReviewStatus !== 'approved'
    && ['verified', 'manual_review'].includes(row.verificationStatus)
    && row.hasImage;
  const canReject = row.adminReviewStatus !== 'rejected';

  const openImage = async () => {
    setLoadingImg(true);
    try { const r = await api(`/${encodeURIComponent(row.id)}/image`); setImage(r.url); }
    catch (e) { toast.error(e.message); } finally { setLoadingImg(false); }
  };

  const approve = async () => {
    if (!window.confirm(`Approve ${row.travelerName}'s passport and share it with ${row.agentName || 'the agent'}?`)) return;
    setApproving(true);
    try {
      const r = await api(`/${encodeURIComponent(row.id)}/approve`, { method: 'POST', body: JSON.stringify({}) });
      toast.success(r.message || 'Approved');
      onChanged();
    } catch (e) { toast.error(e.message); } finally { setApproving(false); }
  };

  const tone = TONE[row.stage?.tone] || TONE.gray;
  const md = row.matchDetails && typeof row.matchDetails === 'object' ? row.matchDetails : null;
  const uploaded = row.uploaded ?? row.hasImage;
  const manual = row.needsManualReview;

  return (
    <li className={`rounded-2xl border bg-white p-4 ${manual ? 'border-orange-300 ring-2 ring-orange-200' : 'border-gray-200'}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">
            {row.travelerName}
            {row.travelerIndex > 0 && <span className="ml-1.5 text-xs font-normal text-gray-400">traveler {row.travelerIndex + 1}</span>}
          </p>
          <p className="text-xs text-gray-500">
            Booked by {row.pilgrim?.name || '—'}{row.pilgrim?.email ? ` · ${row.pilgrim.email}` : ''}
          </p>
          <p className="text-xs text-gray-500">{row.packageName}{row.agentName ? ` · ${row.agentName}` : ''}</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${tone}`}>{row.stage?.label}</span>
          <UploadBadge uploaded={uploaded} />
        </div>
      </div>

      {manual && <ManualReviewBanner />}

      {(row.failureText || row.adminReviewNote) && (
        <p className={`mt-3 flex gap-2 rounded-lg p-2.5 text-xs ${row.adminReviewStatus === 'rejected' || row.stage?.tone === 'red' ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-800'}`}>
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
          <span>{row.adminReviewNote || row.failureText}</span>
        </p>
      )}

      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 sm:grid-cols-4">
        <Field label="Passport no." value={row.passportNumber} />
        <Field label="Nationality" value={row.nationality || row.passportCountry} />
        <Field label="Date of birth" value={fmtDate(row.dateOfBirth)} />
        <Field label="Expiry" value={fmtDate(row.passportExpiry)} />
        <Field label="Travel date" value={fmtDate(row.travelDate)} />
        <Field label="Attempts" value={String(row.attempts)} />
        <Field label="OCR confidence" value={row.ocrConfidence != null ? `${Math.round(Number(row.ocrConfidence))}%` : null} />
        <Field label="Match score" value={row.matchScore != null ? `${Math.round(Number(row.matchScore) * (Number(row.matchScore) <= 1 ? 100 : 1))}%` : null} />
      </dl>
      {md && Object.keys(md).length > 0 && (
        <details className="mt-2 text-xs text-gray-500">
          <summary className="cursor-pointer select-none">What the automatic check compared</summary>
          <pre className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-gray-50 p-2 text-[11px]">{JSON.stringify(md, null, 2)}</pre>
        </details>
      )}

      <p className="mt-2 text-[11px] text-gray-400">
        Last upload {ago(row.lastAttemptAt)}
        {row.adminReviewedAt && <> · {row.adminReviewStatus} {ago(row.adminReviewedAt)}{row.adminReviewedBy ? ` by ${row.adminReviewedBy}` : ''}</>}
        {row.releasedToAgentAt && <> · shared with agent {ago(row.releasedToAgentAt)}</>}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        {uploaded && (
          <button type="button" onClick={openImage} disabled={loadingImg}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium ${manual ? 'bg-orange-500 text-white hover:bg-orange-600' : 'border border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
            {loadingImg ? <Loader className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />} {manual ? 'Review passport photo' : 'View passport'}
          </button>
        )}
        {canApprove && (
          <button type="button" onClick={approve} disabled={approving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
            {approving ? <Loader className="h-4 w-4 animate-spin" /> : <CheckCircle className="h-4 w-4" />} Approve &amp; share with agent
          </button>
        )}
        {canReject && (
          <button type="button" onClick={() => setRejecting(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">
            <XCircle className="h-4 w-4" /> Reject
          </button>
        )}
      </div>

      {image && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3" onClick={() => setImage(null)}>
          <div className="relative w-full max-w-3xl rounded-2xl bg-white p-3" onClick={(e) => e.stopPropagation()}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="truncate text-sm font-semibold text-gray-900">{row.travelerName} · {row.passportNumber}</p>
              <button type="button" onClick={() => setImage(null)} className="rounded-lg p-1.5 hover:bg-gray-100" aria-label="Close"><X className="h-4 w-4" /></button>
            </div>
            <img src={image} alt={`Passport of ${row.travelerName}`} className="max-h-[75vh] w-full rounded-lg bg-gray-50 object-contain" referrerPolicy="no-referrer" />
            <p className="mt-2 text-[11px] text-gray-400">This view is logged in the audit log. The link expires in 5 minutes.</p>
          </div>
        </div>
      )}
      {rejecting && <RejectDialog row={row} onCancel={() => setRejecting(false)} onDone={() => { setRejecting(false); onChanged(); }} />}
    </li>
  );
}

export default function PassportsReviewTab() {
  const [filter, setFilter] = useState('awaiting');
  const [data, setData] = useState({ counts: {}, data: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const d = await api(`?status=${filter}`);
      setData({ counts: d.counts || {}, data: d.data || [] });
    } catch (e) { setError(e); } finally { setLoading(false); }
  }, [filter]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-xl font-bold text-gray-900"><ShieldCheck className="h-5 w-5 text-emerald-600" />Passports</h2>
          <p className="text-sm text-gray-500">Final check before a passport is shared with the agent. Agents see nothing until you approve.</p>
        </div>
        <button type="button" onClick={load} className="rounded-lg p-2 hover:bg-gray-100" title="Refresh"><RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
      </div>

      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {FILTERS.map(([id, label]) => {
          const n = data.counts?.[id];
          return (
            <button key={id} type="button" onClick={() => setFilter(id)}
              className={`flex-shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium ${filter === id ? 'bg-emerald-600 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50'}`}>
              {label}
              {n > 0 && <span className={`ml-1.5 rounded-full px-1.5 text-xs ${filter === id ? 'bg-white/25' : COUNT_TONE[id] || 'bg-amber-100 text-amber-800'}`}>{n}</span>}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <div>
            <p className="font-semibold">{error.message}</p>
            {error.code === 'MIGRATION_REQUIRED' && <p className="mt-1 text-xs">Run <code>sql/2026-12-19_passport_review.sql</code> in the Supabase SQL editor, then refresh.</p>}
          </div>
        </div>
      )}

      {loading && !data.data.length ? (
        <div className="flex justify-center py-16"><Loader className="h-7 w-7 animate-spin text-emerald-600" /></div>
      ) : !error && data.data.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white p-10 text-center">
          <Clock className="mx-auto mb-2 h-9 w-9 text-gray-300" />
          <p className="font-medium text-gray-700">Nothing here</p>
          <p className="text-sm text-gray-400">{EMPTY_TEXT[filter] || 'No passports in this list.'}</p>
        </div>
      ) : (
        <ul className="grid gap-3 xl:grid-cols-2">
          {data.data.map((row) => (row.kind === 'not_uploaded'
            ? <NotUploadedCard key={row.id} row={row} />
            : <PassportCard key={row.id} row={row} onChanged={load} />))}
        </ul>
      )}
    </div>
  );
}

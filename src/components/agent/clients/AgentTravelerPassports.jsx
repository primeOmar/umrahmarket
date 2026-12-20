// Agent → My Clients → client drawer: one line per traveler on the booking.
// Passport details and the scan appear only after the passport passed BOTH
// the automatic check and UmrahMarket's review (the API sends nothing else
// before that). The scan opens through a 5-minute private link.
import React, { useState } from 'react';
import { CheckCircle, Clock, Eye, Loader, Shield, X } from 'lucide-react';
import { getAgentPassportImage } from '../../../api';

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export function PassportImageViewer({ url, title, onClose }) {
  if (!url) return null;
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-3" onClick={onClose} role="dialog" aria-modal="true" aria-label={title}>
      <div className="relative w-full max-w-3xl rounded-2xl bg-white p-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center justify-between gap-2">
          <p className="truncate text-sm font-semibold text-gray-900">{title}</p>
          <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-gray-100" aria-label="Close"><X className="h-4 w-4" /></button>
        </div>
        <img src={url} alt={title} className="max-h-[75vh] w-full rounded-lg bg-gray-50 object-contain" referrerPolicy="no-referrer" />
        <p className="mt-2 text-[11px] text-gray-400">Private copy: this link expires in 5 minutes. Don&apos;t share passport images outside the booking.</p>
      </div>
    </div>
  );
}

export default function AgentTravelerPassports({ client }) {
  const [viewer, setViewer] = useState(null); // { url, title }
  const [opening, setOpening] = useState(null);
  const [error, setError] = useState('');

  const passports = Array.isArray(client.passports) ? client.passports : [];

  const open = async (p, label) => {
    setOpening(p.id);
    setError('');
    try {
      const r = await getAgentPassportImage(p.id);
      setViewer({ url: r.url, title: `Passport: ${label}` });
    } catch (e) {
      setError(e?.response?.data?.message || 'Could not open the passport.');
    } finally { setOpening(null); }
  };

  return (
    <div className="rounded-xl border border-blue-100 bg-white p-3">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-blue-700">
        <Shield className="h-3.5 w-3.5" /> Passports
      </p>

      {passports.length === 0 && (
        <p className="flex items-center gap-2 text-xs text-amber-600"><Clock className="h-4 w-4 flex-shrink-0" />No passport submitted yet</p>
      )}

      <ul className="space-y-2">
        {passports.map((p) => {
          const label = p.name || (p.travelerIndex === 0 ? client.name : `Traveler ${p.travelerIndex + 1}`);
          return (
            <li key={p.id} className="rounded-lg border border-gray-100 p-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-gray-800">{label}</p>
                  {p.released ? (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-emerald-600"><CheckCircle className="h-3.5 w-3.5" />Verified by UmrahMarket</p>
                  ) : (
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-amber-600"><Clock className="h-3.5 w-3.5" />Being verified by UmrahMarket</p>
                  )}
                </div>
                {p.released && p.facePhotoUrl && (
                  <img src={p.facePhotoUrl} alt="" className="h-10 w-8 flex-shrink-0 rounded object-cover" />
                )}
              </div>

              {p.released ? (
                <>
                  <dl className="mt-2 grid grid-cols-2 gap-x-2 gap-y-1 text-[11px]">
                    <dt className="text-gray-400">Passport no.</dt><dd className="truncate text-right font-medium text-gray-800">{p.passportNumber || '—'}</dd>
                    <dt className="text-gray-400">Nationality</dt><dd className="truncate text-right font-medium text-gray-800">{p.nationality || '—'}</dd>
                    <dt className="text-gray-400">Date of birth</dt><dd className="text-right font-medium text-gray-800">{fmtDate(p.dateOfBirth)}</dd>
                    <dt className="text-gray-400">Expiry</dt><dd className="text-right font-medium text-gray-800">{fmtDate(p.passportExpiry)}</dd>
                  </dl>
                  {p.hasImage && (
                    <button type="button" onClick={() => open(p, label)} disabled={opening === p.id}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-50 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 disabled:opacity-60">
                      {opening === p.id ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />} View passport
                    </button>
                  )}
                </>
              ) : (
                <p className="mt-1.5 text-[11px] text-gray-400">You&apos;ll get the passport here, and a notification, once it is approved.</p>
              )}
            </li>
          );
        })}
      </ul>
      {error && <p className="mt-2 text-[11px] text-red-600">{error}</p>}
      <PassportImageViewer url={viewer?.url} title={viewer?.title} onClose={() => setViewer(null)} />
    </div>
  );
}

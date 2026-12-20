// Pilgrim dashboard → My Passports.
// Every passport the pilgrim uploaded, per package and traveler, with where it
// is in the two checks (automatic, then UmrahMarket's team), why it failed,
// a private 5-minute view of the uploaded scan, and "Upload again" when allowed.
import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle, Clock, Eye, Loader, RefreshCw, ShieldCheck, Upload } from 'lucide-react';
import { getMyPassports, getMyPassportImage } from '../api';
import PassportVerificationModal from '../components/PassportVerificationModal';
import { PassportImageViewer } from '../components/agent/clients/AgentTravelerPassports';

const TONES = {
  green: ['border-emerald-200 bg-emerald-50 text-emerald-700', CheckCircle],
  blue: ['border-blue-200 bg-blue-50 text-blue-700', Clock],
  amber: ['border-amber-200 bg-amber-50 text-amber-800', Clock],
  red: ['border-red-200 bg-red-50 text-red-700', AlertTriangle],
  gray: ['border-gray-200 bg-gray-50 text-gray-600', Clock],
};

// Step dots: uploaded → automatic check → team approval → shared with agent.
function Steps({ stage, darkMode }) {
  const done = {
    not_submitted: 0, retry: 1, expired: 1, manual_review: 1, rejected: 2, awaiting_approval: 2, approved: 4,
  }[stage] ?? 0;
  const failedAt = { retry: 1, expired: 1, manual_review: 1, rejected: 2 }[stage];
  const labels = ['Uploaded', 'Automatic check', 'Team approval', 'Shared with agent'];
  return (
    <ol className="mt-3 grid grid-cols-4 gap-1">
      {labels.map((l, i) => {
        const failed = failedAt === i;
        const ok = !failed && i < done;
        return (
          <li key={l} className="min-w-0">
            <span className={`block h-1.5 rounded-full ${failed ? 'bg-red-400' : ok ? 'bg-emerald-500' : darkMode ? 'bg-gray-700' : 'bg-gray-200'}`} />
            <span className={`mt-1 block truncate text-[10px] ${failed ? 'text-red-600' : ok ? 'text-emerald-700' : 'text-gray-400'}`}>{l}</span>
          </li>
        );
      })}
    </ol>
  );
}

export default function MyPassportsPanel({ user, darkMode = false }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [viewer, setViewer] = useState(null);
  const [opening, setOpening] = useState(null);
  const [reupload, setReupload] = useState(null); // row

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await getMyPassports();
      setRows(Array.isArray(r?.data) ? r.data : []);
    } catch (e) {
      setError(e?.response?.data?.error || 'Could not load your passports.');
      setRows((prev) => prev || []);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  const view = async (row) => {
    setOpening(row.id);
    try {
      const r = await getMyPassportImage(row.id);
      setViewer({ url: r.url, title: `Passport: ${row.travelerName}` });
    } catch (e) {
      setError(e?.response?.data?.error || 'Could not open the passport image.');
    } finally { setOpening(null); }
  };

  const card = darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200';
  const text = darkMode ? 'text-white' : 'text-gray-900';
  const muted = darkMode ? 'text-gray-400' : 'text-gray-500';

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className={`text-xl font-bold ${text}`}>My Passports</h2>
          <p className={`text-sm ${muted}`}>Each passport gets an automatic check, then a final check by our team. Your agent receives it only after both.</p>
        </div>
        <button type="button" onClick={load} disabled={loading} className={`rounded-lg p-2 ${darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-100'}`} title="Refresh">
          <RefreshCw className={`h-4 w-4 ${muted} ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {rows === null ? (
        <div className="flex justify-center py-12"><Loader className="h-6 w-6 animate-spin text-emerald-600" /></div>
      ) : rows.length === 0 ? (
        <div className={`rounded-2xl border p-8 text-center ${card}`}>
          <ShieldCheck className="mx-auto mb-2 h-10 w-10 text-gray-300" />
          <p className={`font-medium ${text}`}>No passports uploaded yet</p>
          <p className={`mt-1 text-sm ${muted}`}>You upload passports while booking a package.</p>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {rows.map((row) => {
            const [toneCls, Icon] = TONES[row.stage?.tone] || TONES.gray;
            return (
              <div key={row.id} className={`rounded-2xl border p-4 ${card}`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className={`truncate font-semibold ${text}`}>{row.travelerName}</p>
                    <p className={`truncate text-xs ${muted}`}>{row.package?.name}{row.passportNumberMasked ? ` · ${row.passportNumberMasked}` : ''}</p>
                  </div>
                  {row.hasImage && (
                    <button type="button" onClick={() => view(row)} disabled={opening === row.id}
                      className={`inline-flex flex-shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${darkMode ? 'border-gray-600 text-gray-200 hover:bg-gray-700' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
                      {opening === row.id ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />} View
                    </button>
                  )}
                </div>

                <div className={`mt-3 flex items-start gap-2 rounded-xl border p-2.5 text-xs ${toneCls}`}>
                  <Icon className="mt-0.5 h-4 w-4 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="font-semibold">{row.stage?.label}</p>
                    <p className="mt-0.5 leading-relaxed opacity-90">{row.stage?.message}</p>
                  </div>
                </div>

                <Steps stage={row.stage?.stage} darkMode={darkMode} />

                {row.stage?.canReupload && (
                  <button type="button" onClick={() => setReupload(row)}
                    className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 py-2 text-sm font-semibold text-white hover:bg-emerald-700">
                    <Upload className="h-4 w-4" /> Upload again
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <PassportImageViewer url={viewer?.url} title={viewer?.title} onClose={() => setViewer(null)} />

      {reupload && (
        <PassportVerificationModal
          key={reupload.id}
          pkg={{ id: reupload.packageId, name: reupload.package?.name, available_from: reupload.package?.available_from }}
          user={user}
          travelerIndex={reupload.travelerIndex}
          travelerLabel={reupload.travelerName}
          mode="reupload"
          onClose={() => { setReupload(null); load(); }}
          onVerified={() => { setReupload(null); load(); }}
        />
      )}
    </div>
  );
}

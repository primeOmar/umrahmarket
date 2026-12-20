// Superadmin → WhatsApp → Templates
// Every WhatsApp template UmrahMarket sends (clients, agents, admins): what it
// says, when it is sent, whether its Content SID is set on the server and
// (on "Check approval") whether WhatsApp has approved it.
// Data: GET /api/superadmin/whatsapp/catalog[?check=1]
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ChevronDown, Image as ImageIcon, Loader, MessageSquareText, RefreshCw, ShieldCheck } from 'lucide-react';

const AUDIENCE_TABS = [
  ['all', 'All'],
  ['client', 'Clients'],
  ['agent', 'Agents'],
  ['admin', 'Admins'],
];

const approvalTone = (a, sidSet) => {
  if (!sidSet) return ['bg-gray-100 text-gray-600', 'Not set up'];
  if (!a) return ['bg-blue-50 text-blue-700', 'SID set'];
  const s = String(a.status || '').toLowerCase();
  if (s === 'approved') return ['bg-emerald-100 text-emerald-700', 'Approved'];
  if (s === 'rejected') return ['bg-red-100 text-red-700', 'Rejected'];
  if (s === 'pending' || s === 'received') return ['bg-amber-100 text-amber-800', 'In review'];
  return ['bg-gray-100 text-gray-600', a.status || 'Unknown'];
};

function Row({ t }) {
  const [open, setOpen] = useState(false);
  const [cls, label] = approvalTone(t.approval, t.sidSet);
  return (
    <li className="border-b border-gray-100 last:border-0">
      <button type="button" onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-gray-50 sm:px-4">
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-1.5">
            <code className="break-all text-xs font-semibold text-gray-900 sm:text-sm">{t.key}</code>
            {t.hasImage && <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700"><ImageIcon className="h-3 w-3" />image</span>}
            <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${t.category === 'MARKETING' ? 'bg-pink-50 text-pink-700' : 'bg-slate-100 text-slate-600'}`}>{t.category.toLowerCase()}</span>
          </span>
          <span className="mt-0.5 block text-xs text-gray-500">{t.description}</span>
        </span>
        <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${cls}`}>{label}</span>
        <ChevronDown className={`h-4 w-4 flex-shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="space-y-2 bg-gray-50/70 px-3 pb-3 pt-1 text-xs sm:px-4">
          <div className="rounded-xl border border-emerald-100 bg-[#e7fbe9] p-3 text-[13px] leading-relaxed text-gray-800">
            {t.hasImage && <div className="mb-2 flex h-20 items-center justify-center rounded-lg bg-emerald-100/70 text-emerald-700"><ImageIcon className="h-6 w-6" /></div>}
            <p className="whitespace-pre-wrap break-words">{t.preview.body}</p>
            {t.preview.footer && <p className="mt-1 text-[11px] text-gray-500">{t.preview.footer}</p>}
            {t.preview.buttons.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {t.preview.buttons.map((b) => <span key={b} className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1 font-semibold text-emerald-700">{b}</span>)}
              </div>
            )}
          </div>
          <p><span className="text-gray-500">Variables:</span> {t.vars.map((v, i) => <code key={v} className="mr-1.5">{`{{${i + 1}}}`}={v}</code>)}</p>
          <p className="break-words"><span className="text-gray-500">Server setting:</span> <code>{t.envVar}</code>{t.sid ? <> = <code>{t.sid}</code></> : ' (not set)'}</p>
          <p className="break-words"><span className="text-gray-500">Sent by:</span> {t.usedBy}</p>
          {t.approval?.reason && <p className="text-red-600">WhatsApp: {t.approval.reason}</p>}
        </div>
      )}
    </li>
  );
}

export default function WhatsAppTemplatesPanel({ waFetch }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [aud, setAud] = useState('all');
  const [open, setOpen] = useState(false);

  const load = useCallback(async (check = false) => {
    check ? setChecking(true) : setLoading(true);
    setError('');
    try { setData(await waFetch(`/catalog${check ? '?check=1' : ''}`)); }
    catch (e) { setError(e.message || 'Could not load templates'); }
    finally { setLoading(false); setChecking(false); }
  }, [waFetch]);

  useEffect(() => { load(false); }, [load]);

  const rows = useMemo(() => (data?.templates || []).filter((t) => aud === 'all' || t.audience === aud), [data, aud]);
  const configured = data?.counts?.configured ?? 0;
  const total = data?.counts?.total ?? 0;

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-3 p-4 text-left sm:p-5">
        <MessageSquareText className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-600" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-gray-900">Message templates</span>
          <span className="block text-sm text-gray-500">
            {data ? `${configured} of ${total} set up on the server.` : 'Loading…'} Automatic messages for clients, agents and admins, and image cards for promotions.
          </span>
        </span>
        <ChevronDown className={`mt-1 h-4 w-4 flex-shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="border-t border-gray-100">
          <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-5">
            <div className="flex flex-wrap gap-1.5">
              {AUDIENCE_TABS.map(([id, label]) => (
                <button key={id} type="button" onClick={() => setAud(id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium ${aud === id ? 'bg-emerald-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                  {label}
                </button>
              ))}
            </div>
            <div className="ml-auto flex flex-wrap gap-2">
              <button type="button" onClick={() => load(false)} disabled={loading}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
              <button type="button" onClick={() => load(true)} disabled={checking}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                {checking ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />} Check approval
              </button>
            </div>
          </div>
          {error && <p className="mx-4 mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:mx-5">{error}{/404/.test(error) ? ' (deploy the latest backend)' : ''}</p>}
          <p className="px-4 pb-2 text-xs text-gray-500 sm:px-5">
            To set up: run <code>npm run whatsapp:templates -- --create --submit</code> in the backend, wait for WhatsApp approval, then add each printed <code>WHATSAPP_TEMPLATE_…</code> line to Render. A template that is not set up is simply skipped.
          </p>
          <ul>{rows.map((t) => <Row key={t.key} t={t} />)}</ul>
        </div>
      )}
    </section>
  );
}

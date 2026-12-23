// Superadmin → WhatsApp → Templates
// Every WhatsApp template UmrahMarket sends (clients, agents, admins): what it
// says, when it is sent, and whether it is ready. Templates are created in
// Twilio and submitted to WhatsApp from here; the backend saves each SID and
// starts using it as soon as WhatsApp approves it (no Render change needed).
// Data: GET  /api/superadmin/whatsapp/catalog[?check=1]
//       POST /api/superadmin/whatsapp/catalog/setup-missing { audience? }
//       POST /api/superadmin/whatsapp/catalog/:key/(create|submit|check|recreate)
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import {
  AlertTriangle, ChevronDown, Image as ImageIcon, Loader, MessageSquareText, Plus, RefreshCw, RotateCcw, Send, ShieldCheck, Sparkles, Upload,
} from 'lucide-react';

const AUDIENCE_TABS = [
  ['all', 'All'],
  ['client', 'Clients'],
  ['agent', 'Agents'],
  ['admin', 'Admins'],
];

const lower = (s) => String(s || '').toLowerCase();

/** Where a template stands, and what the admin can do next. */
function stateOf(t) {
  const d = t.dashboard;
  const ds = lower(d?.status);
  const a = lower(t.approval?.status);
  if (t.sidSet) {
    if (a === 'rejected') return { tone: 'bg-red-100 text-red-700', label: 'Rejected', actions: d ? ['check', 'recreate'] : [] };
    if (a && a !== 'approved' && a !== 'error') return { tone: 'bg-amber-100 text-amber-800', label: a === 'pending' || a === 'received' ? 'In review' : t.approval.status, actions: [] };
    const live = t.source === 'env' ? 'Live (Render)' : 'Live';
    const ns = lower(t.next?.status);
    if (ns === 'pending' || ns === 'received') return { tone: 'bg-teal-100 text-teal-800', label: `${live} · new wording in review`, actions: ['check'] };
    if (ns === 'rejected') return { tone: 'bg-orange-100 text-orange-800', label: `${live} · new wording rejected`, actions: ['update', 'check'] };
    if (t.next && ns !== 'approved') return { tone: 'bg-teal-100 text-teal-800', label: `${live} · new wording not submitted`, actions: ['update', 'check'] };
    if (t.wordingChanged) return { tone: 'bg-sky-100 text-sky-800', label: `${live} · wording changed`, actions: ['update'] };
    return { tone: 'bg-emerald-100 text-emerald-700', label: live, actions: [] };
  }
  if (!d) return { tone: 'bg-gray-100 text-gray-600', label: 'Not set up', actions: ['create'] };
  if (ds === 'pending' || ds === 'received') return { tone: 'bg-amber-100 text-amber-800', label: 'In review', actions: ['check'] };
  if (ds === 'rejected') return { tone: 'bg-red-100 text-red-700', label: 'Rejected', actions: ['check', 'recreate'] };
  if (ds === 'not submitted' || ds === 'unsubmitted' || !ds) return { tone: 'bg-blue-50 text-blue-700', label: 'Created, not submitted', actions: ['submit', 'check', 'recreate'] };
  return { tone: 'bg-gray-100 text-gray-600', label: d.status, actions: ['check', 'recreate'] };
}

const ACTIONS = {
  create: { label: 'Create & submit', busy: 'Creating…', icon: Plus, primary: true },
  submit: { label: 'Submit to WhatsApp', busy: 'Submitting…', icon: Send, primary: true },
  check: { label: 'Check status', busy: 'Checking…', icon: ShieldCheck },
  update: { label: 'Update wording', busy: 'Submitting…', icon: Send, primary: true, path: 'update-wording',
    confirm: 'Submit the new wording to WhatsApp? The current version keeps sending until the new one is approved, then it switches over by itself.' },
  recreate: { label: 'Re-create', busy: 'Re-creating…', icon: RotateCcw,
    confirm: 'Replace this template with the current wording and submit it to WhatsApp again under a new name?' },
};

const doneMessage = (action, t) => {
  const s = lower(t?.status);
  if (s === 'approved') return 'Approved: messages will now be sent with this template.';
  if (s === 'pending' || s === 'received') return action === 'check' ? 'Still in WhatsApp review.' : 'Submitted. WhatsApp usually reviews within minutes to a day; it goes live automatically once approved.';
  if (s === 'rejected') return `WhatsApp rejected it${t.reason ? `: ${t.reason}` : ''}`;
  return 'Saved.';
};

function Row({ t, busy, onAction }) {
  const [open, setOpen] = useState(false);
  const st = stateOf(t);
  const quick = st.actions[0] === 'create' && t.canCreate ? 'create' : null;
  return (
    <li className="border-b border-gray-100 last:border-0">
      <div className="flex w-full items-center gap-3 px-3 py-2.5 hover:bg-gray-50 sm:px-4">
        <button type="button" onClick={() => setOpen((v) => !v)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="flex flex-wrap items-center gap-1.5">
              <code className="break-all text-xs font-semibold text-gray-900 sm:text-sm">{t.key}</code>
              {t.hasImage && <span className="inline-flex items-center gap-1 rounded-full bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-purple-700"><ImageIcon className="h-3 w-3" />image</span>}
              <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${t.category === 'MARKETING' ? 'bg-pink-50 text-pink-700' : 'bg-slate-100 text-slate-600'}`}>{t.category.toLowerCase()}</span>
              {t.custom && <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${t.active ? 'bg-violet-50 text-violet-700' : 'bg-gray-100 text-gray-500'}`}>{t.trigger ? 'automatic' : 'manual'} · builder{t.active ? '' : ' · paused'}</span>}
            </span>
            <span className="mt-0.5 block text-xs text-gray-500">{t.description}</span>
          </span>
          <span className={`flex-shrink-0 rounded-full px-2.5 py-1 text-[11px] font-semibold ${st.tone}`}>{st.label}</span>
        </button>
        {quick && (
          <button type="button" onClick={() => onAction(t, quick)} disabled={!!busy}
            className="hidden flex-shrink-0 items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 sm:inline-flex">
            {busy ? <Loader className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />} Create
          </button>
        )}
        <button type="button" onClick={() => setOpen((v) => !v)} aria-label="Details">
          <ChevronDown className={`h-4 w-4 flex-shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>
      </div>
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
          <p className="break-words">
            <span className="text-gray-500">Sending with:</span>{' '}
            {t.sid ? <><code>{t.sid}</code> {t.source === 'env' ? <>(Render <code>{t.envVar}</code>)</> : '(set up here)'}</> : 'nothing yet: this message is skipped'}
          </p>
          {t.dashboard && t.dashboard.sid !== t.sid && (
            <p className="break-words"><span className="text-gray-500">Set up here:</span> <code>{t.dashboard.sid}</code> ({t.dashboard.status}{t.dashboard.version > 1 ? `, version ${t.dashboard.version}` : ''})
              {t.source === 'env' && ' (not used while Render has a value)'}
            </p>
          )}
          {t.next && (
            <p className="break-words"><span className="text-gray-500">New wording:</span> <code>{t.next.sid}</code> (version {t.next.version}, {t.next.status || 'not submitted'})
              {t.next.reason && <span className="text-red-600"> WhatsApp: {t.next.reason}</span>}
              {' '}The current version keeps sending until it is approved.
            </p>
          )}
          {t.wordingChanged && !t.next && <p className="text-sky-700">The wording above is new: the version being sent still has the old wording. Press <b>Update wording</b> to submit it.</p>}
          <p className="break-words"><span className="text-gray-500">Sent by:</span> {t.usedBy}</p>
          {(t.approval?.reason || t.dashboard?.reason) && <p className="text-red-600">WhatsApp: {t.approval?.reason || t.dashboard?.reason}</p>}
          {st.actions.includes('create') && !t.canCreate && (
            <p className="text-amber-700">{t.hasImage ? 'Upload a sample image first (yellow box above).' : 'Twilio is not configured on the server.'}</p>
          )}
          {st.actions.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {st.actions.map((a) => {
                const A = ACTIONS[a];
                const Icon = A.icon;
                const disabled = !!busy || (a === 'create' && !t.canCreate);
                return (
                  <button key={a} type="button" disabled={disabled}
                    onClick={() => { if (!A.confirm || window.confirm(A.confirm)) onAction(t, a); }}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${A.primary ? 'bg-emerald-600 text-white hover:bg-emerald-700' : 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50'}`}>
                    {busy === a ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" />} {busy === a ? A.busy : A.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export default function WhatsAppTemplatesPanel({ waFetch, uploadImage, refreshKey = 0 }) {
  const [uploadingSample, setUploadingSample] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(false);
  const [settingUp, setSettingUp] = useState(false);
  const [busy, setBusy] = useState({}); // key → action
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

  useEffect(() => { load(false); }, [load, refreshKey]);

  const post = useCallback((url, body) => waFetch(url, { method: 'POST', body: JSON.stringify(body || {}) }), [waFetch]);

  const runAction = useCallback(async (t, action) => {
    setBusy((b) => ({ ...b, [t.key]: action }));
    try {
      const r = await post(`/catalog/${encodeURIComponent(t.key)}/${ACTIONS[action]?.path || action}`);
      const ns = lower(r.template?.next?.status);
      const msg = action === 'update'
        ? (ns === 'pending' || ns === 'received' ? 'New wording sent to WhatsApp. The current version keeps sending until it is approved.' : `New wording created (${r.template?.next?.status}). ${r.template?.next?.reason || ''}`)
        : r.template?.next && ns === 'rejected' ? `WhatsApp rejected the new wording${r.template.next.reason ? `: ${r.template.next.reason}` : ''}. The current version still sends.`
          : doneMessage(action, r.template);
      if (lower(r.template?.status) === 'rejected' || (action !== 'update' && ns === 'rejected')) toast.error(`${t.key}: ${msg}`);
      else toast.success(`${t.key}: ${msg}`);
      await load(false);
    } catch (e) {
      toast.error(`${t.key}: ${e.message}`);
    } finally {
      setBusy((b) => { const n = { ...b }; delete n[t.key]; return n; });
    }
  }, [post, load]);

  const uploadSample = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !uploadImage) return;
    setUploadingSample(true);
    try {
      await uploadImage(file, { sample: true });
      toast.success('Sample image saved. Image templates can be created now.');
      await load(false);
    } catch (err) { toast.error(err.message); } finally { setUploadingSample(false); }
  };

  const rows = useMemo(() => (data?.templates || []).filter((t) => aud === 'all' || t.audience === aud), [data, aud]);
  const missingHere = rows.filter((t) => !t.sidSet && !t.dashboard).length;
  const creatableHere = rows.filter((t) => !t.sidSet && !t.dashboard && t.canCreate).length;
  const counts = data?.counts || {};
  const changedHere = rows.filter((t) => t.sidSet && t.wordingChanged && !['pending', 'received'].includes(lower(t.next?.status))).length;
  const [updatingAll, setUpdatingAll] = useState(false);
  const updateAllWording = async () => {
    if (!window.confirm(`Submit the new wording of ${changedHere} live template${changedHere === 1 ? '' : 's'} to WhatsApp? The current versions keep sending until each new one is approved, then switch over by themselves.`)) return;
    setUpdatingAll(true);
    try {
      const r = await post('/catalog/update-wording-all', aud === 'all' ? {} : { audience: aud });
      (r.failed ? toast.error : toast.success)(`New wording: ${r.submitted} submitted${r.failed ? `, ${r.failed} failed` : ''}. Each switches over once WhatsApp approves it.`, { duration: 7000 });
      for (const f of (r.results || []).filter((x) => x.result === 'failed')) toast.error(`${f.key}: ${f.reason}`, { duration: 9000 });
      await load(false);
    } catch (e) { toast.error(e.message); } finally { setUpdatingAll(false); }
  };
  const setup = data?.setup;

  const setUpMissing = async () => {
    const scope = aud === 'all' ? 'all audiences' : AUDIENCE_TABS.find(([id]) => id === aud)[1].toLowerCase();
    if (!window.confirm(`Create ${creatableHere} template${creatableHere === 1 ? '' : 's'} (${scope}) in Twilio and submit them to WhatsApp for approval?`)) return;
    setSettingUp(true);
    try {
      const r = await post('/catalog/setup-missing', aud === 'all' ? {} : { audience: aud });
      const parts = [`${r.created} created`, r.linked && `${r.linked} linked`, r.failed && `${r.failed} failed`].filter(Boolean).join(', ');
      const say = r.failed ? toast.error : toast.success;
      say(`Templates: ${parts}. Each goes live as soon as WhatsApp approves it.`, { duration: 7000 });
      for (const f of (r.results || []).filter((x) => x.result === 'failed')) toast.error(`${f.key}: ${f.reason}`, { duration: 9000 });
      await load(false);
    } catch (e) {
      toast.error(e.message);
    } finally { setSettingUp(false); }
  };

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-3 p-4 text-left sm:p-5">
        <MessageSquareText className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-600" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-gray-900">Message templates</span>
          <span className="block text-sm text-gray-500">
            {data
              ? `${counts.configured} of ${counts.total} live${counts.inReview ? `, ${counts.inReview} in WhatsApp review` : ''}${counts.missing ? `, ${counts.missing} not set up` : ''}.`
              : 'Loading…'} Automatic messages for clients, agents and admins, and image cards for promotions.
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
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50">
                {checking ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />} Check approval
              </button>
              {changedHere > 0 && (
                <button type="button" onClick={updateAllWording} disabled={updatingAll}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50">
                  {updatingAll ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
                  {updatingAll ? 'Submitting…' : `Update wording (${changedHere})`}
                </button>
              )}
              {missingHere > 0 && (
                <button type="button" onClick={setUpMissing} disabled={settingUp || !creatableHere}
                  title={!creatableHere ? 'Nothing here can be created yet (see the notes below)' : undefined}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                  {settingUp ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  {settingUp ? 'Setting up…' : `Set up ${creatableHere} missing`}
                </button>
              )}
            </div>
          </div>
          {error && <p className="mx-4 mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 sm:mx-5">{error}{/404/.test(error) ? ' (deploy the latest backend)' : ''}</p>}
          {setup && !setup.twilioReady && (
            <p className="mx-4 mb-3 flex gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 sm:mx-5">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" /> Twilio is not configured on the server (TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN), so templates can't be created yet.
            </p>
          )}
          {setup?.twilioReady && !setup.mediaReady && rows.some((t) => t.hasImage && !t.sidSet && !t.dashboard) && (
            <div className="mx-4 mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 sm:mx-5">
              <AlertTriangle className="h-4 w-4 flex-shrink-0" />
              {setup.media ? (
                <>
                  <span className="min-w-0 flex-1">
                    Image templates need a <b>sample picture</b> for WhatsApp&apos;s reviewers (any nice promo image). It is only used for approval;
                    every message you send can use its own picture.
                  </span>
                  <label className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-600 px-3 py-1.5 font-semibold text-white hover:bg-amber-700 ${uploadingSample ? 'pointer-events-none opacity-50' : ''}`}>
                    {uploadingSample ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />} Upload sample image
                    <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={uploadSample} disabled={uploadingSample} />
                  </label>
                </>
              ) : (
                <span>Image templates need <code>CLOUDFLARE_R2_PUBLIC_URL</code> (your public R2 address) on Render first. The other templates can be created now.</span>
              )}
            </div>
          )}
          <p className="px-4 pb-2 text-xs text-gray-500 sm:px-5">
            Press <b>Create</b> (or <b>Set up missing</b>) to create a template in Twilio and submit it to WhatsApp. It goes live by itself once WhatsApp approves it, usually within a day, with no Render change. A template that is not live is simply skipped. A value set on Render always takes priority.
            {' '}Changed the wording of a live template? Press <b>Check approval</b> to find it, then <b>Update wording</b>: the old version keeps sending until WhatsApp approves the new one.
          </p>
          <ul>{rows.map((t) => <Row key={t.key} t={t} busy={busy[t.key]} onAction={runAction} />)}</ul>
        </div>
      )}
    </section>
  );
}

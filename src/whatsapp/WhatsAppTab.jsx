import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
  Send, Loader, Users, Briefcase, Phone, Bell, RefreshCw, CheckCircle, AlertTriangle, Upload, Image as ImageIcon,
  Repeat, Pause, Play, Pencil, Trash2, X,
} from 'lucide-react';
import toast from 'react-hot-toast';
import { format } from 'date-fns';
import WhatsAppTemplatesPanel from './WhatsAppTemplatesPanel';
import WhatsAppTemplateBuilder from './WhatsAppTemplateBuilder';

// Labels/hints for the named variables of UmrahMarket's own templates.
const VAR_HINTS = {
  name: 'Use {name}: replaced with each person’s first name',
  image_path: 'Image path after the media host, e.g. whatsapp/ramadan-2027.jpg (JPG/PNG under 5 MB)',
  package_path: 'Package link after umrahmarket.net/, e.g. package/abc123',
  offer_path: 'Page after umrahmarket.net/, e.g. umrah-packages-kenya',
  article_path: 'Article after umrahmarket.net/, e.g. blog/packing-list',
  reopen_date: 'e.g. "on 15 June" (a reminder before) or "today" (on the day)',
  last_date: 'Last day before the Hajj pause, e.g. 20 April',
  season: 'e.g. Ramadan 2027, December holiday, Umrah 1448',
};
// Sensible starting values when a template is picked (editable).
const VAR_DEFAULTS = { name: '{name}', offer_path: 'umrah-packages-kenya', reopen_date: 'today' };
const varLabel = (t, v) => {
  const n = t?.variableNames?.[v];
  return n ? `${n.replace(/_/g, ' ')} {{${v}}}` : `Variable {{${v}}}`;
};

const _base = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE || 'http://localhost:5000';
const BASE_API = _base.endsWith('/api') ? _base : `${_base}/api`;

const waFetch = async (url, options = {}) => {
  const token = localStorage.getItem('superadmin_token');
  const res = await fetch(`${BASE_API}/superadmin/whatsapp${url}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data;
};
const post = (url, body) => waFetch(url, { method: 'POST', body: JSON.stringify(body || {}) });
const patchReq = (url, body) => waFetch(url, { method: 'PATCH', body: JSON.stringify(body || {}) });

/** Upload a picture for an image-card template. Returns { path, url }. sample: also use it for WhatsApp's review. */
async function uploadWhatsAppImage(file, { sample = false } = {}) {
  const token = localStorage.getItem('superadmin_token');
  const fd = new FormData();
  fd.append('image', file);
  const res = await fetch(`${BASE_API}/superadmin/whatsapp/media${sample ? '?sample=1' : ''}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || `HTTP ${res.status}`);
  return data;
}

const AUDIENCE_LABELS = {
  numbers_only: 'Phone numbers', all_agents: 'All agents', selected_agents: 'Selected agents', clients: 'All clients',
};
const INTERVALS = [[1, 'Every day'], [2, 'Every 2 days'], [3, 'Every 3 days'], [7, 'Every week'], [14, 'Every 2 weeks'], [30, 'Every 30 days']];
const hourLabel = (h) => `${String(h).padStart(2, '0')}:00`;
const everyLabel = (d) => INTERVALS.find(([n]) => n === d)?.[1] || `Every ${d} days`;

/** Picture for a template's image variable: upload → path; shows a preview. */
function ImageField({ path, mediaBase, onChange }) {
  const [busy, setBusy] = useState(false);
  const [localUrl, setLocalUrl] = useState(null);
  const url = localUrl || (path && mediaBase ? `${mediaBase}/${path}` : null);
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const r = await uploadWhatsAppImage(file);
      setLocalUrl(r.url);
      onChange(r.path);
      toast.success('Image uploaded');
    } catch (err) { toast.error(err.message); } finally { setBusy(false); }
  };
  return (
    <div className="flex items-start gap-3">
      {url
        ? <img src={url} alt="" className="h-24 w-40 flex-shrink-0 rounded-lg border border-gray-200 object-cover" />
        : <div className="flex h-24 w-40 flex-shrink-0 items-center justify-center rounded-lg border border-dashed border-gray-300 text-gray-400"><ImageIcon className="h-6 w-6" /></div>}
      <div className="min-w-0 flex-1 space-y-1">
        <label className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50 ${busy ? 'pointer-events-none opacity-50' : ''}`}>
          {busy ? <Loader className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
          {busy ? 'Uploading…' : path ? 'Change image' : 'Upload image'}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={pick} disabled={busy} />
        </label>
        <p className="text-xs text-gray-500">JPG, PNG or WebP. It is resized and compressed for WhatsApp automatically (landscape 1200×628 looks best).</p>
        {path && <p className="break-all text-xs text-gray-400"><code>{path}</code></p>}
      </div>
    </div>
  );
}

// Mirrors the backend parser closely enough to give a live count; the server is the source of truth.
const previewNumbers = (text) => {
  const items = text.split(/[\n,;]+/).map((s) => s.trim()).filter(Boolean);
  const seen = new Set();
  let invalid = 0;
  items.forEach((raw) => {
    let n = raw.replace(/[\s\-().]/g, '');
    if (n.startsWith('00')) n = `+${n.slice(2)}`;
    const d = n.replace(/\D/g, '');
    let e = null;
    if (d.startsWith('254') && d.length === 12) e = `+${d}`;
    else if (d.startsWith('0') && d.length === 10) e = `+254${d.slice(1)}`;
    else if ((d.startsWith('7') || d.startsWith('1')) && d.length === 9) e = `+254${d}`;
    else if (n.startsWith('+') && /^\+\d{8,15}$/.test(n)) e = n;
    if (e) seen.add(e); else invalid += 1;
  });
  return { valid: seen.size, invalid };
};

const Stat = ({ icon: Icon, label, value }) => (
  <div className="bg-white border border-gray-200 rounded-xl p-4 flex items-center gap-3">
    <div className="w-10 h-10 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center"><Icon className="h-5 w-5" /></div>
    <div><p className="text-xs text-gray-500">{label}</p><p className="text-xl font-bold text-gray-900">{value ?? '—'}</p></div>
  </div>
);

export default function WhatsAppTab() {
  const [audienceInfo, setAudienceInfo] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [catalogVersion, setCatalogVersion] = useState(0); // bumped when the builder saves
  const [agents, setAgents] = useState([]);
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [config, setConfig] = useState(null); // { ready, sender, problems[] }
  const [openBroadcast, setOpenBroadcast] = useState(null); // { id, loading, summary, messages }

  const [onlyWithoutPackages, setOnlyWithoutPackages] = useState(true);
  const [reminding, setReminding] = useState(false);

  const [audience, setAudience] = useState('numbers_only');
  const [agentIds, setAgentIds] = useState([]);
  const [agentFilter, setAgentFilter] = useState('');
  const [numbers, setNumbers] = useState('');
  const [templateSid, setTemplateSid] = useState('');
  const [vars, setVars] = useState({});
  const [consent, setConsent] = useState(false);
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState(null);

  // Repeating campaign options (and which campaign is being edited, if any).
  const [campaigns, setCampaigns] = useState([]);
  const [repeat, setRepeat] = useState(false);
  const [campName, setCampName] = useState('');
  const [intervalDays, setIntervalDays] = useState(7);
  const [sendHour, setSendHour] = useState(10);
  const [endsAt, setEndsAt] = useState('');
  const [sendNow, setSendNow] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [campBusy, setCampBusy] = useState({}); // id → action

  const load = useCallback(async () => {
    setLoading(true);
    const [a, t, ag, h, c, cp] = await Promise.allSettled([
      waFetch('/audience'), waFetch('/templates'), waFetch('/agents'), waFetch('/broadcasts'), waFetch('/config?verify=1'), waFetch('/campaigns'),
    ]);
    if (cp.status === 'fulfilled') setCampaigns(cp.value.campaigns || []);
    if (c.status === 'fulfilled') setConfig(c.value);
    else setConfig({ ready: false, problems: [`Could not reach ${BASE_API}: ${c.reason?.message || 'network error'}`] });
    if (a.status === 'fulfilled') setAudienceInfo(a.value);
    if (t.status === 'fulfilled') setTemplates(t.value.templates || []);
    else toast.error('Could not load templates from Twilio');
    if (ag.status === 'fulfilled') setAgents(ag.value.agents || []);
    if (h.status === 'fulfilled') setHistory(h.value.broadcasts || []);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const template = useMemo(() => templates.find((t) => t.sid === templateSid), [templates, templateSid]);
  const numberStats = useMemo(() => previewNumbers(numbers), [numbers]);
  const filteredAgents = useMemo(
    () => agents.filter((a) => a.name.toLowerCase().includes(agentFilter.toLowerCase())),
    [agents, agentFilter]
  );

  const preview = useMemo(() => {
    if (!template) return '';
    return template.body.replace(/\{\{\s*(\d+)\s*\}\}/g, (_, n) => vars[n] || `{{${n}}}`).replace(/\{name\}/gi, 'Amina');
  }, [template, vars]);

  const profileTargets =
    audience === 'all_agents' ? audienceInfo?.agents
      : audience === 'clients' ? audienceInfo?.clients
        : audience === 'selected_agents' ? agentIds.length : 0;
  const totalEstimate = (profileTargets || 0) + numberStats.valid;

  const sendReminders = async () => {
    const n = onlyWithoutPackages ? audienceInfo?.agentsWithoutPackages : audienceInfo?.agents;
    if (!window.confirm(`Send the "add your packages" reminder to up to ${n ?? 'all'} agent(s)?`)) return;
    setReminding(true);
    try {
      const r = await post('/agent-package-reminder', { onlyWithoutPackages });
      toast.success(r.recipientCount === 0
        ? 'Nobody to remind — everyone was reminded recently or already has packages'
        : `Reminder sent to ${r.sentCount} agent(s)${r.failedCount ? `, ${r.failedCount} failed` : ''}`);
      load();
    } catch (e) { toast.error(e.message); } finally { setReminding(false); }
  };

  const toggleBroadcast = async (id) => {
    if (openBroadcast?.id === id) { setOpenBroadcast(null); return; }
    setOpenBroadcast({ id, loading: true });
    try {
      const r = await waFetch(`/broadcasts/${id}/messages`);
      setOpenBroadcast({ id, loading: false, summary: r.summary, messages: r.messages });
    } catch (e) {
      toast.error(e.message);
      setOpenBroadcast(null);
    }
  };

  const configBlocked = config && !config.ready;
  const asCampaign = repeat || !!editingId;
  const canSend = !configBlocked && templateSid && consent && !sending && totalEstimate > 0 &&
    (!template || template.variables.every((v) => (vars[v] || '').trim())) &&
    (!asCampaign || campName.trim());
  const imageVar = template?.variableNames ? Object.entries(template.variableNames).find(([, n]) => n === 'image_path')?.[0] : null;

  const resetForm = () => {
    setEditingId(null); setRepeat(false); setCampName(''); setIntervalDays(7); setSendHour(10); setEndsAt(''); setSendNow(true);
    setTemplateSid(''); setVars({}); setNumbers(''); setAgentIds([]); setAudience('numbers_only'); setConsent(false);
  };

  const campaignBody = () => ({
    name: campName.trim(), templateSid, templateName: template?.name, variables: vars,
    audience, agentIds, extraNumbers: numbers, intervalDays, sendHour, endsAt: endsAt || null,
  });

  const saveCampaign = async () => {
    if (!editingId && !window.confirm(`Start "${campName.trim()}": send "${template?.name}" to about ${totalEstimate} recipient(s) ${everyLabel(intervalDays).toLowerCase()} at ${hourLabel(sendHour)}${sendNow ? ', starting now' : ''}?`)) return;
    setSending(true); setResult(null);
    try {
      if (editingId) {
        await patchReq(`/campaigns/${editingId}`, campaignBody());
        toast.success('Campaign updated. The next send uses the new content.');
      } else {
        const r = await post('/campaigns', { ...campaignBody(), sendNow });
        const f = r.firstRound;
        if (f && !f.ok) toast.error(`Campaign saved, but the first send failed: ${f.error || 'nothing sent'}`);
        else toast.success(f ? `Campaign started: sent to ${f.sent}. Next send ${format(new Date(r.campaign.next_run_at ?? Date.now()), 'dd MMM HH:mm')}` : 'Campaign scheduled');
      }
      resetForm();
      load();
    } catch (e) { toast.error(e.message); } finally { setSending(false); }
  };

  const editCampaign = (c) => {
    setEditingId(c.id); setRepeat(true); setCampName(c.name); setIntervalDays(c.interval_days); setSendHour(c.send_hour);
    setEndsAt(c.ends_at ? c.ends_at.slice(0, 10) : ''); setTemplateSid(c.template_sid); setVars(c.variables || {});
    setAudience(c.audience); setAgentIds(c.agent_ids || []); setNumbers(c.extra_numbers || ''); setConsent(true); setResult(null);
    document.getElementById('wa-compose')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const campaignAction = async (c, action) => {
    if (action === 'run' && !window.confirm(`Send "${c.name}" now? The schedule restarts from today.`)) return;
    if (action === 'delete' && !window.confirm(`Delete "${c.name}"? Past sends stay in Recent broadcasts.`)) return;
    setCampBusy((b) => ({ ...b, [c.id]: action }));
    try {
      if (action === 'delete') await waFetch(`/campaigns/${c.id}`, { method: 'DELETE' });
      else {
        const r = await post(`/campaigns/${c.id}/${action}`);
        if (action === 'run') {
          if (r.result?.ok) toast.success(`Sent to ${r.result.sent}${r.result.optedOut ? ` (${r.result.optedOut} opted out, skipped)` : ''}`);
          else toast.error(r.result?.error || 'Nothing was sent');
        }
      }
      if (editingId === c.id && action === 'delete') resetForm();
      load();
    } catch (e) { toast.error(e.message); } finally { setCampBusy((b) => { const n = { ...b }; delete n[c.id]; return n; }); }
  };

  const sendBroadcast = async () => {
    if (asCampaign) return saveCampaign();
    if (!window.confirm(`Send "${template?.name}" to about ${totalEstimate} recipient(s)? This cannot be undone.`)) return;
    setSending(true); setResult(null);
    try {
      const r = await post('/broadcast', {
        audience, agentIds, extraNumbers: numbers, templateSid, templateName: template?.name, variables: vars,
      });
      setResult(r);
      if (r.failedCount === 0) toast.success(`Sent ${r.sentCount} of ${r.recipientCount}`);
      else if (r.sentCount === 0) toast.error(r.abortedReason || 'No messages were sent');
      else toast(`Sent ${r.sentCount} of ${r.recipientCount} — ${r.failedCount} failed`);
      load();
    } catch (e) { toast.error(e.message); } finally { setSending(false); }
  };

  if (loading && !audienceInfo) {
    return <div className="flex justify-center py-20"><Loader className="h-8 w-8 animate-spin text-blue-600" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-xl font-bold text-gray-900">WhatsApp Messaging</h2>
          <p className="text-sm text-gray-500">Send approved template messages to agents, clients, or any phone number.</p>
        </div>
        <button onClick={load} className="p-2 rounded-lg hover:bg-gray-100" title="Refresh"><RefreshCw className="h-4 w-4" /></button>
      </div>

      {configBlocked && (
        <div className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl p-4 flex gap-2">
          <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-semibold">WhatsApp sending is not configured on the server</p>
            <ul className="list-disc ml-5 mt-1">{config.problems.map((p) => <li key={p}>{p}</li>)}</ul>
            <p className="text-xs mt-2 text-red-600">
              These settings are read by the backend at <code>{BASE_API}</code>
              {config.build && <> (commit <code>{config.build.commit}</code>, {config.build.env})</>}. Set the variable there and restart/redeploy it.
            </p>
          </div>
        </div>
      )}

      {config && (
        <p className="text-xs text-gray-500 flex flex-wrap gap-x-4 gap-y-1">
          <span>Backend: <code>{BASE_API}</code></span>
          {config.build && <span>Build: <code>{config.build.commit}</code> ({config.build.env})</span>}
          <span>Sender: <code>{config.sender || 'not set'}</code></span>
          {config.twilio && (
            <span className={config.twilio.ok ? 'text-green-700' : 'text-red-600'}>
              Twilio: {config.twilio.ok ? `connected (${config.twilio.accountName}, ${config.twilio.accountType})` : config.twilio.error}
            </span>
          )}
        </p>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat icon={Briefcase} label="Agents reachable" value={audienceInfo?.agents} />
        <Stat icon={Users} label="Clients reachable" value={audienceInfo?.clients} />
        <Stat icon={Bell} label="Agents with no packages" value={audienceInfo?.agentsWithoutPackages} />
        <Stat icon={Phone} label="Recent broadcasts" value={history.length} />
      </div>

      <WhatsAppTemplatesPanel waFetch={waFetch} uploadImage={uploadWhatsAppImage} refreshKey={catalogVersion} />

      <WhatsAppTemplateBuilder waFetch={waFetch} onSaved={() => { setCatalogVersion((v) => v + 1); load(); }} />

      <section className="bg-white border border-gray-200 rounded-xl p-5 space-y-3">
        <div className="flex items-start gap-3">
          <Bell className="h-5 w-5 text-amber-500 mt-0.5" />
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900">Remind agents to log in and add packages</h3>
            <p className="text-sm text-gray-500">
              Sends your approved <code>agent_package_reminder</code> template, personalised with each agent&apos;s first name.
              Agents reminded in the last few days are skipped automatically.
            </p>
          </div>
        </div>
        {audienceInfo && !audienceInfo.reminderTemplateConfigured && (
          <p className="text-sm text-amber-700 bg-amber-50 border border-amber-200 rounded-lg p-3 flex gap-2">
            <AlertTriangle className="h-4 w-4 mt-0.5 flex-shrink-0" />
            <span>
              The <code>agent_package_reminder</code> template isn&apos;t live yet. Open <b>Message templates</b> above,
              choose <b>Agents</b> and press <b>Create</b> on its row. It turns on by itself once WhatsApp approves it
              (marketing templates can take up to 24 hours).
            </span>
          </p>
        )}
        <label className="flex items-center gap-2 text-sm text-gray-700">
          <input type="checkbox" checked={onlyWithoutPackages} onChange={(e) => setOnlyWithoutPackages(e.target.checked)} />
          Only agents who haven&apos;t created a package yet
        </label>
        <button
          onClick={sendReminders}
          disabled={reminding || configBlocked || !audienceInfo?.reminderTemplateConfigured}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50"
        >
          {reminding ? <Loader className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Send reminder
        </button>
      </section>

      <section id="wa-compose" className={`bg-white border rounded-xl p-5 space-y-4 scroll-mt-4 ${editingId ? 'border-blue-300 ring-2 ring-blue-100' : 'border-gray-200'}`}>
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-semibold text-gray-900">{editingId ? `Edit campaign: ${campName}` : 'Send a message'}</h3>
          {editingId && (
            <button type="button" onClick={resetForm} className="inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-800">
              <X className="h-4 w-4" /> Cancel editing
            </button>
          )}
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Recipients</label>
          <select value={audience} onChange={(e) => setAudience(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
            <option value="numbers_only">Phone numbers only (people not in the system)</option>
            <option value="all_agents">All agents</option>
            <option value="selected_agents">Selected agents</option>
            <option value="clients">All clients</option>
          </select>
        </div>

        {audience === 'selected_agents' && (
          <div className="border border-gray-200 rounded-lg">
            <input value={agentFilter} onChange={(e) => setAgentFilter(e.target.value)} placeholder="Search agents…" className="w-full px-3 py-2 text-sm border-b border-gray-200 rounded-t-lg" />
            <div className="max-h-48 overflow-y-auto divide-y">
              {filteredAgents.map((a) => (
                <label key={a.id} className={`flex items-center gap-2 px-3 py-2 text-sm ${a.sendable ? '' : 'opacity-40'}`}>
                  <input
                    type="checkbox"
                    disabled={!a.sendable}
                    checked={agentIds.includes(a.id)}
                    onChange={(e) => setAgentIds((p) => (e.target.checked ? [...p, a.id] : p.filter((x) => x !== a.id)))}
                  />
                  <span className="flex-1">{a.name}</span>
                  <span className="text-xs text-gray-400">{a.sendable ? a.phone : 'no number / opted out'}</span>
                </label>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Extra phone numbers (optional)</label>
          <textarea
            value={numbers}
            onChange={(e) => setNumbers(e.target.value)}
            rows={4}
            placeholder={'One per line or comma-separated\n0712345678\n+255712345678'}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm font-mono"
          />
          <p className="text-xs text-gray-500 mt-1">
            {numberStats.valid} valid{numberStats.invalid > 0 && <span className="text-red-600"> · {numberStats.invalid} invalid (will be skipped)</span>}.
            Use international format (+code) for non-Kenyan numbers.
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-1">Template</label>
          <select
            value={templateSid}
            onChange={(e) => {
              const sid = e.target.value;
              const t = templates.find((x) => x.sid === sid);
              setTemplateSid(sid);
              const nameVar = t?.variableNames
                ? Object.entries(t.variableNames).find(([, n]) => n === 'name')?.[0]
                : (t?.variables?.includes('1') ? '1' : null);
              setVars(t?.variableNames
                ? Object.fromEntries(Object.entries(t.variableNames).filter(([, n]) => VAR_DEFAULTS[n]).map(([k, n]) => [k, VAR_DEFAULTS[n]]))
                : (nameVar ? { [nameVar]: '{name}' } : {}));
              // Our templates know who they're for: start from that audience.
              if (!editingId && t?.audience === 'agent' && audience !== 'selected_agents') setAudience('all_agents');
              if (!editingId && t?.audience === 'client') setAudience('clients');
            }}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
          >
            <option value="">Select an approved template…</option>
            {templates.map((t) => (
              <option key={t.sid} value={t.sid}>
                {t.name}{t.hasImage ? ' · image card' : ''}{t.category === 'MARKETING' ? ' · marketing' : ''}
              </option>
            ))}
          </select>
        </div>

        {template && template.variables.length > 0 && (
          <div className="space-y-2">
            {template.variables.map((v) => (
              <div key={v}>
                <label className="block text-xs font-medium text-gray-600 mb-1 capitalize">{v === imageVar ? `Image {{${v}}}` : varLabel(template, v)}</label>
                {v === imageVar ? (
                  <ImageField path={vars[v] || ''} mediaBase={config?.mediaBase} onChange={(p) => setVars((prev) => ({ ...prev, [v]: p }))} />
                ) : (
                <input
                  value={vars[v] || ''}
                  onChange={(e) => setVars((p) => ({ ...p, [v]: e.target.value }))}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm"
                  placeholder={VAR_HINTS[template?.variableNames?.[v]] || (v === '1' && !template?.variableNames ? 'e.g. {name} — replaced with each person’s first name' : '')}
                />
                )}
              </div>
            ))}
            <p className="text-xs text-gray-500">Use <code>{'{name}'}</code> to personalise (falls back to “there” for numbers outside the system). Line breaks are not allowed.</p>
          </div>
        )}

        {template && (
          <div className="max-w-md bg-emerald-50 border border-emerald-100 rounded-lg p-3 text-sm text-gray-800 whitespace-pre-wrap">
            {imageVar && vars[imageVar] && config?.mediaBase && (
              <img src={`${config.mediaBase}/${vars[imageVar]}`} alt="" className="mb-2 w-full rounded-md object-cover" />
            )}
            {imageVar ? preview.replace(vars[imageVar] || `{{${imageVar}}}`, '').trim() : preview}
          </div>
        )}

        <div className={`rounded-lg border p-3 space-y-3 ${asCampaign ? 'border-blue-200 bg-blue-50/40' : 'border-gray-200'}`}>
          {!editingId && (
            <label className="flex items-start gap-2 text-sm font-medium text-gray-800">
              <input type="checkbox" className="mt-1" checked={repeat} onChange={(e) => setRepeat(e.target.checked)} />
              <span>
                <span className="inline-flex items-center gap-1"><Repeat className="h-4 w-4 text-blue-600" /> Repeat automatically</span>
                <span className="block text-xs font-normal text-gray-500">The server re-sends this on a schedule until you pause it. Change the image or text any time; the next send uses the new version.</span>
              </span>
            </label>
          )}
          {asCampaign && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-gray-600 mb-1">Campaign name</label>
                <input value={campName} onChange={(e) => setCampName(e.target.value)} maxLength={120} placeholder="e.g. Ramadan offers"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">How often</label>
                <select value={intervalDays} onChange={(e) => setIntervalDays(Number(e.target.value))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                  {INTERVALS.map(([n, l]) => <option key={n} value={n}>{l}</option>)}
                  {!INTERVALS.some(([n]) => n === intervalDays) && <option value={intervalDays}>{everyLabel(intervalDays)}</option>}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Time (Nairobi)</label>
                <select value={sendHour} onChange={(e) => setSendHour(Number(e.target.value))} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm">
                  {Array.from({ length: 24 }, (_, h) => <option key={h} value={h}>{hourLabel(h)}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-600 mb-1">Stop after (optional)</label>
                <input type="date" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm" />
              </div>
              {!editingId && (
                <label className="flex items-center gap-2 text-sm text-gray-700 sm:pt-5">
                  <input type="checkbox" checked={sendNow} onChange={(e) => setSendNow(e.target.checked)} />
                  Send the first one now
                </label>
              )}
              {intervalDays < 7 && template?.category === 'MARKETING' && (
                <p className="sm:col-span-2 text-xs text-amber-700">
                  More than one promotion a week can annoy people and lower your WhatsApp number&apos;s quality rating. Weekly or less is safer.
                </p>
              )}
            </div>
          )}
        </div>

        <label className="flex items-start gap-2 text-sm text-gray-700">
          <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
          I confirm these recipients have agreed to receive WhatsApp messages from UmrahMarket.
        </label>

        <button
          onClick={sendBroadcast}
          disabled={!canSend}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50"
        >
          {sending ? <Loader className="h-4 w-4 animate-spin" /> : asCampaign ? <Repeat className="h-4 w-4" /> : <Send className="h-4 w-4" />}
          {editingId ? 'Save changes'
            : repeat ? `Start campaign (~${totalEstimate} recipient${totalEstimate === 1 ? '' : 's'})`
              : `Send to ~${totalEstimate} recipient${totalEstimate === 1 ? '' : 's'}`}
        </button>
        {!canSend && templateSid && !sending && (
          <p className="text-xs text-amber-600">
            {!template?.variables.every((v) => (vars[v] || '').trim()) ? (imageVar && !vars[imageVar] ? 'Upload an image and fill in every template variable above.' : 'Fill in every template variable above.')
              : !consent ? 'Tick the consent box.'
                : totalEstimate === 0 ? 'Select at least one recipient.'
                  : asCampaign && !campName.trim() ? 'Give the campaign a name.' : ''}
          </p>
        )}

        {result && (
          <div className="border border-gray-200 rounded-lg p-3 text-sm space-y-1">
            <p className={`flex items-center gap-2 font-medium ${result.sentCount === 0 ? 'text-red-700' : result.failedCount ? 'text-amber-700' : 'text-green-700'}`}>
              {result.sentCount === 0 ? <AlertTriangle className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
              Sent {result.sentCount} of {result.recipientCount}
            </p>
            {result.abortedReason && (
              <p className="text-red-700 bg-red-50 rounded p-2">Stopped: {result.abortedReason}</p>
            )}
            {result.sentCount > 0 && (
              <p className="text-xs text-gray-500">“Sent” means Twilio accepted the message. Delivery/read status updates appear under Recent broadcasts.</p>
            )}
            {result.failedCount > 0 && (
              <details className="text-red-600">
                <summary>{result.failedCount} failed</summary>
                <ul className="list-disc ml-5">{result.failed.map((f, i) => <li key={i}>{f.phone}: {f.error}</li>)}</ul>
              </details>
            )}
            {result.invalidNumbers?.length > 0 && <p className="text-amber-700">Skipped invalid: {result.invalidNumbers.join(', ')}</p>}
          </div>
        )}
      </section>

      <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="p-4 border-b">
          <h3 className="font-semibold text-gray-900 flex items-center gap-2"><Repeat className="h-4 w-4 text-blue-600" /> Repeating campaigns</h3>
          <p className="text-xs text-gray-500 mt-0.5">Sent automatically on schedule. People who replied STOP are always skipped. To change the picture or text, press Edit.</p>
        </div>
        {campaigns.length === 0 ? (
          <p className="px-4 py-6 text-center text-sm text-gray-400">No campaigns yet. Tick &quot;Repeat automatically&quot; when sending a message.</p>
        ) : (
          <ul className="divide-y">
            {campaigns.map((c) => {
              const t = templates.find((x) => x.sid === c.template_sid);
              const imgVar = t?.variableNames ? Object.entries(t.variableNames).find(([, n]) => n === 'image_path')?.[0] : null;
              const img = imgVar && c.variables?.[imgVar] && config?.mediaBase ? `${config.mediaBase}/${c.variables[imgVar]}` : null;
              const last = c.last_result;
              const busy = campBusy[c.id];
              return (
                <li key={c.id} className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center ${editingId === c.id ? 'bg-blue-50/60' : ''}`}>
                  {img
                    ? <img src={img} alt="" className="h-14 w-24 flex-shrink-0 rounded-md border border-gray-200 object-cover" />
                    : <div className="hidden h-14 w-24 flex-shrink-0 items-center justify-center rounded-md bg-gray-50 text-gray-300 sm:flex"><ImageIcon className="h-5 w-5" /></div>}
                  <div className="min-w-0 flex-1 text-sm">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-gray-900">
                      {c.name}
                      <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${c.active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'}`}>{c.active ? 'Active' : 'Paused'}</span>
                    </p>
                    <p className="text-xs text-gray-500">
                      {c.template_name || 'template'} · {AUDIENCE_LABELS[c.audience] || c.audience} · {everyLabel(c.interval_days).toLowerCase()} at {hourLabel(c.send_hour)}
                      {c.ends_at && <> · until {format(new Date(c.ends_at), 'dd MMM yyyy')}</>}
                    </p>
                    <p className="text-xs text-gray-500">
                      {c.active && c.next_run_at ? <>Next: <b>{format(new Date(c.next_run_at), 'EEE dd MMM, HH:mm')}</b></> : 'Not scheduled'}
                      {last && (
                        <span className={last.ok ? 'text-gray-500' : 'text-red-600'}>
                          {' · '}Last ({format(new Date(last.at), 'dd MMM HH:mm')}): {last.ok ? `sent ${last.sent}${last.failed ? `, ${last.failed} failed` : ''}${last.optedOut ? `, ${last.optedOut} opted out` : ''}` : last.error || 'nothing sent'}
                        </span>
                      )}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      ['edit', 'Edit', Pencil],
                      ['run', 'Send now', Send],
                      c.active ? ['pause', 'Pause', Pause] : ['resume', 'Resume', Play],
                      ['delete', '', Trash2],
                    ].map(([a, label, Icon]) => (
                      <button key={a} type="button" disabled={!!busy || (a === 'run' && configBlocked)} title={a === 'delete' ? 'Delete' : undefined}
                        onClick={() => (a === 'edit' ? editCampaign(c) : campaignAction(c, a))}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium disabled:opacity-50 ${a === 'delete' ? 'border-red-200 text-red-600 hover:bg-red-50' : 'border-gray-200 text-gray-700 hover:bg-gray-50'}`}>
                        {busy === a ? <Loader className="h-3.5 w-3.5 animate-spin" /> : <Icon className="h-3.5 w-3.5" />}{label}
                      </button>
                    ))}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <h3 className="font-semibold text-gray-900 p-4 border-b">Recent broadcasts</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-500 text-left">
              <tr><th className="px-4 py-2">Date</th><th className="px-4 py-2">Template</th><th className="px-4 py-2">Audience</th><th className="px-4 py-2">Sent</th><th className="px-4 py-2">Failed</th><th className="px-4 py-2" /></tr>
            </thead>
            <tbody className="divide-y">
              {history.length === 0 && <tr><td colSpan={6} className="px-4 py-6 text-center text-gray-400">No broadcasts yet</td></tr>}
              {history.map((b) => (
                <React.Fragment key={b.id}>
                <tr>
                  <td className="px-4 py-2 whitespace-nowrap">{format(new Date(b.created_at), 'dd MMM yyyy HH:mm')}</td>
                  <td className="px-4 py-2">{b.template_name}</td>
                  <td className="px-4 py-2">{b.audience}</td>
                  <td className="px-4 py-2">{b.sent_count}/{b.recipient_count}</td>
                  <td className="px-4 py-2">{b.failed_count}</td>
                  <td className="px-4 py-2 text-right">
                    <button onClick={() => toggleBroadcast(b.id)} className="text-blue-600 hover:underline text-xs whitespace-nowrap">
                      {openBroadcast?.id === b.id ? 'Hide' : 'Delivery status'}
                    </button>
                  </td>
                </tr>
                {openBroadcast?.id === b.id && (
                  <tr>
                    <td colSpan={6} className="px-4 py-3 bg-gray-50">
                      {openBroadcast.loading ? <Loader className="h-4 w-4 animate-spin text-blue-600" /> : (
                        <div className="space-y-2">
                          <p className="text-xs text-gray-600">
                            {Object.entries(openBroadcast.summary || {}).map(([k, v]) => `${k}: ${v}`).join(' · ') || 'No messages logged'}
                          </p>
                          <ul className="text-xs max-h-56 overflow-y-auto divide-y">
                            {(openBroadcast.messages || []).map((m, i) => (
                              <li key={m.twilio_sid || i} className="py-1 flex gap-3">
                                <span className="font-mono">{m.to_number}</span>
                                <span className={['failed', 'undelivered'].includes(m.status) ? 'text-red-600' : m.status === 'read' || m.status === 'delivered' ? 'text-green-700' : 'text-gray-600'}>{m.status}</span>
                                {m.error_message && <span className="text-red-600 truncate">{m.error_message}</span>}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </td>
                  </tr>
                )}
                </React.Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

// Superadmin → WhatsApp → Template builder
// Make a new WhatsApp template without code: pick how it is sent (manually
// from Broadcast / a campaign, or automatically when something happens), who
// gets it, the category and layout, write the message with {placeholders},
// add buttons, and see a live preview with WhatsApp's rules checked.
// Saved templates appear in "Message templates" with Create & submit.
// Data: GET    /api/superadmin/whatsapp/custom-templates
//       POST   /api/superadmin/whatsapp/custom-templates/preview { definition, key? }
//       POST   /api/superadmin/whatsapp/custom-templates { definition, submit }
//       PUT    /api/superadmin/whatsapp/custom-templates/:key { definition }
//       POST   /api/superadmin/whatsapp/custom-templates/:key/(pause|resume)
//       DELETE /api/superadmin/whatsapp/custom-templates/:key
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import {
  AlertTriangle, CheckCircle2, ChevronDown, Copy, Image as ImageIcon, Link2, Loader, Megaphone, MousePointerClick,
  Pause, Pencil, Play, Plus, Send, Trash2, Wand2, X, Zap,
} from 'lucide-react';

const AUDIENCES = [['client', 'Clients (pilgrims)'], ['agent', 'Agents'], ['admin', 'Admins']];
const LAYOUTS = [
  ['text', 'Text only', 'Just the message.'],
  ['buttons', 'Text + buttons', 'Up to 2 buttons that open a page.'],
  ['card', 'Image card', 'A picture, the message and buttons. You pick the picture each time you send.'],
];
const LINKS = [
  ['Umrah packages', '/umrah-packages-kenya'],
  ['Client dashboard', '/client/dashboard'],
  ['Lipa mdogo mdogo', '/lipa-mdogo-mdogo'],
  ['Agent dashboard', '/agent/dashboard'],
  ['Agent: batch upload', '/agent/dashboard?tab=packages&batch=1'],
  ['Agent: documents', '/agent/dashboard?tab=documents'],
];
const MANUAL_CHIPS = ['name', 'date', 'package', 'price', 'discount'];

const EXAMPLES = [
  {
    label: 'Holiday offer (image)',
    def: {
      key: 'holiday_offer', description: 'Seasonal offer with a picture', audience: 'client', category: 'MARKETING', kind: 'card',
      body: 'Assalamu alaikum {name}, this {season} enjoy special prices on Umrah packages from licensed agents. Offers end {date}.',
      buttons: [{ title: 'See offers', url: '/umrah-packages-kenya' }],
      samples: { name: 'Amina', season: 'December holiday', date: 'on 31 December' },
    },
  },
  {
    label: 'Payment thank-you (automatic)',
    def: {
      key: 'booking_thank_you', description: 'Extra thank-you after a booking is paid', audience: 'client', category: 'UTILITY', kind: 'buttons',
      trigger: 'booking_confirmed',
      body: 'Jazakum Allahu khairan {name} for booking {package} with UmrahMarket. Your agent will contact you soon about the next steps.',
      buttons: [{ title: 'My bookings', url: '/client/dashboard' }],
    },
  },
  {
    label: 'Agent reminder (manual)',
    def: {
      key: 'agent_price_update', description: 'Ask agents to update prices', audience: 'agent', category: 'UTILITY', kind: 'buttons',
      body: 'Hello {name}, please review your package prices for {season} so pilgrims see the right amounts. It only takes a minute.',
      buttons: [{ title: 'My packages', url: '/agent/dashboard?tab=packages' }],
      samples: { name: 'Hassan', season: 'Ramadan 2027' },
    },
  },
];

const blank = () => ({
  key: '', description: '', audience: 'client', category: 'UTILITY', kind: 'text',
  body: '', footer: '', buttons: [], samples: {}, trigger: null, replaceBuiltIn: false,
});
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^[^a-z]+/, '').slice(0, 50);
const placeholders = (text) => [...new Set([...String(text || '').matchAll(/\{([a-z][a-z0-9_]{0,30})\}/g)].map((m) => m[1]))];

function Choice({ active, onClick, icon: Icon, title, text, disabled }) {
  return (
    <button type="button" disabled={disabled} onClick={onClick}
      className={`flex-1 rounded-xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-50 ${active ? 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500' : 'border-gray-200 hover:border-gray-300'}`}>
      <span className="flex items-center gap-2 text-sm font-semibold text-gray-900">{Icon && <Icon className="h-4 w-4 text-emerald-600" />}{title}</span>
      {text && <span className="mt-0.5 block text-xs text-gray-500">{text}</span>}
    </button>
  );
}

function Preview({ preview, kind }) {
  if (!preview) return <p className="text-sm text-gray-400">Start writing to see the preview.</p>;
  const html = String(preview.body || '').split(/(\{\{\d+\}\})/g);
  return (
    <div className="rounded-2xl bg-[#e5ddd5] p-3">
      <div className="max-w-sm overflow-hidden rounded-lg bg-white shadow-sm">
        {kind === 'card' && (
          <div className="flex h-32 items-center justify-center bg-gradient-to-br from-emerald-100 to-amber-100 text-xs text-gray-500">
            <ImageIcon className="mr-1 h-4 w-4" /> your picture
          </div>
        )}
        <p className="whitespace-pre-wrap px-3 pt-2 text-sm text-gray-900">
          {html.map((part, i) => (/^\{\{\d+\}\}$/.test(part)
            ? <span key={i} className="rounded bg-emerald-100 px-1 font-mono text-[12px] text-emerald-800">{preview.vars?.[Number(part.slice(2, -2)) - 1] || part}</span>
            : <React.Fragment key={i}>{part}</React.Fragment>))}
        </p>
        {preview.footer && <p className="px-3 pt-1 text-xs text-gray-400">{preview.footer}</p>}
        <p className="px-3 pb-1 text-right text-[10px] text-gray-400">10:30</p>
        {preview.buttons?.map((b) => (
          <div key={b.title} className="flex items-center justify-center gap-1 border-t border-gray-100 py-2 text-sm font-medium text-sky-600">
            <Link2 className="h-3.5 w-3.5" />{b.title}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function WhatsAppTemplateBuilder({ waFetch, onSaved }) {
  const [open, setOpen] = useState(false);
  const [list, setList] = useState([]);
  const [options, setOptions] = useState({ events: [] });
  const [form, setForm] = useState(null); // null = closed
  const [editingKey, setEditingKey] = useState(null);
  const [check, setCheck] = useState({ problems: [], preview: null });
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState('');
  const [busy, setBusy] = useState({});
  const [newVar, setNewVar] = useState('');
  const bodyRef = useRef(null);

  const send = useCallback((url, method, body) => waFetch(url, { method, body: body ? JSON.stringify(body) : undefined }), [waFetch]);

  const load = useCallback(async () => {
    try {
      const r = await waFetch('/custom-templates');
      setList(r.templates || []);
      setOptions(r.options || { events: [] });
    } catch (e) {
      toast.error(`Template builder: ${e.message}`);
    }
  }, [waFetch]);
  useEffect(() => { if (open) load(); }, [open, load]);

  const event = useMemo(() => options.events.find((e) => e.key === form?.trigger) || null, [options.events, form?.trigger]);
  const vars = useMemo(() => placeholders(form?.body), [form?.body]);

  // Live check + preview (debounced).
  useEffect(() => {
    if (!form) return undefined;
    setChecking(true);
    const t = setTimeout(async () => {
      try {
        const r = await send('/custom-templates/preview', 'POST', { definition: form, key: editingKey });
        setCheck({ problems: r.problems || [], preview: r.preview });
      } catch (e) { setCheck({ problems: [e.message], preview: null }); }
      finally { setChecking(false); }
    }, 400);
    return () => clearTimeout(t);
  }, [form, editingKey, send]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const start = (def = blank(), key = null) => {
    setForm({ ...blank(), ...def, buttons: def.buttons || [], samples: def.samples || {} });
    setEditingKey(key);
    setOpen(true);
    setTimeout(() => document.getElementById('wa-builder-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };
  const close = () => { setForm(null); setEditingKey(null); };

  const insertVar = (name) => {
    const v = slug(name);
    if (!v) return;
    const el = bodyRef.current;
    const text = form.body || '';
    const at = el ? el.selectionStart : text.length;
    const ins = `{${v}}`;
    set({ body: text.slice(0, at) + ins + text.slice(el ? el.selectionEnd : at) });
    setTimeout(() => { if (el) { el.focus(); el.selectionStart = el.selectionEnd = at + ins.length; } }, 0);
  };

  const setMode = (automatic) => {
    if (automatic) {
      const first = options.events.find((e) => e.audience === form.audience) || options.events[0];
      set({ trigger: first?.key || null, audience: first?.audience || form.audience, kind: form.kind === 'card' ? 'buttons' : form.kind, category: 'UTILITY' });
    } else set({ trigger: null, replaceBuiltIn: false });
  };

  const setButton = (i, patch) => set({ buttons: form.buttons.map((b, j) => (j === i ? { ...b, ...patch } : b)) });

  const save = async (submit) => {
    setSaving(submit ? 'submit' : 'save');
    try {
      if (editingKey) {
        const r = await send(`/custom-templates/${editingKey}`, 'PUT', { definition: form });
        toast.success(r.recreated ? 'Saved. The new wording was re-created in Twilio: press Submit to WhatsApp in Message templates.' : 'Saved');
      } else {
        const r = await send('/custom-templates', 'POST', { definition: form, submit });
        toast.success(submit
          ? `Saved and sent to WhatsApp for approval${r.setup?.status ? ` (${r.setup.status})` : ''}. It goes live once approved.`
          : 'Saved. Find it in Message templates and press Create & submit when ready.');
      }
      close();
      await load();
      onSaved?.();
    } catch (e) { toast.error(e.message); }
    finally { setSaving(''); }
  };

  const act = async (key, action) => {
    if (action === 'delete' && !window.confirm(`Delete "${key}"? It is removed from Twilio too and can't be sent any more.`)) return;
    setBusy((b) => ({ ...b, [key]: action }));
    try {
      if (action === 'delete') await send(`/custom-templates/${key}`, 'DELETE');
      else await send(`/custom-templates/${key}/${action}`, 'POST', {});
      toast.success(action === 'delete' ? 'Deleted' : action === 'pause' ? 'Paused: it won\'t be sent automatically' : 'Switched on');
      await load();
      onSaved?.();
    } catch (e) { toast.error(e.message); }
    finally { setBusy((b) => ({ ...b, [key]: undefined })); }
  };

  const automatic = !!form?.trigger;
  const eventsFor = (aud) => options.events.filter((e) => e.audience === aud);

  return (
    <section className="overflow-hidden rounded-xl border border-gray-200 bg-white">
      <button type="button" onClick={() => setOpen((v) => !v)} className="flex w-full items-start gap-3 p-4 text-left sm:p-5">
        <Wand2 className="mt-0.5 h-5 w-5 flex-shrink-0 text-violet-600" />
        <span className="min-w-0 flex-1">
          <span className="block font-semibold text-gray-900">Template builder</span>
          <span className="block text-sm text-gray-500">
            Make your own WhatsApp templates: sent by you (Broadcast / campaign) or automatically when something happens.
          </span>
        </span>
        <ChevronDown className={`mt-1 h-5 w-5 flex-shrink-0 text-gray-400 transition ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="space-y-4 border-t border-gray-100 p-4 sm:p-5">
          {!form && (
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => start()} className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-700">
                <Plus className="h-4 w-4" /> New template
              </button>
              <span className="text-xs text-gray-500">or start from an example:</span>
              {EXAMPLES.map((ex) => (
                <button key={ex.label} type="button" onClick={() => start(ex.def)} className="rounded-full border border-gray-200 px-3 py-1 text-xs text-gray-700 hover:border-violet-400 hover:text-violet-700">
                  {ex.label}
                </button>
              ))}
            </div>
          )}

          {form && (
            <div id="wa-builder-form" className="grid gap-5 lg:grid-cols-[1fr_340px]">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-gray-900">{editingKey ? `Edit ${editingKey}` : 'New template'}</h4>
                  <button type="button" onClick={close} className="rounded p-1 text-gray-400 hover:bg-gray-100"><X className="h-4 w-4" /></button>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">1. How is it sent?</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <Choice active={!automatic} onClick={() => setMode(false)} icon={Megaphone} title="By you"
                      text="Semi-automatic: pick it in Broadcast, once or as a repeating campaign." />
                    <Choice active={automatic} onClick={() => setMode(true)} icon={Zap} title="Automatically"
                      text="Sent by the system whenever something happens." />
                  </div>
                  {automatic && (
                    <div className="mt-2 space-y-2 rounded-lg bg-violet-50 p-3">
                      <label className="block text-sm">
                        <span className="text-gray-700">When</span>
                        <select value={form.trigger || ''} onChange={(e) => {
                          const ev = options.events.find((x) => x.key === e.target.value);
                          set({ trigger: e.target.value, audience: ev?.audience || form.audience });
                        }} className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm">
                          {AUDIENCES.map(([aud, label]) => (
                            <optgroup key={aud} label={label}>
                              {eventsFor(aud).map((e) => <option key={e.key} value={e.key}>{e.label}</option>)}
                            </optgroup>
                          ))}
                        </select>
                      </label>
                      <div className="flex flex-col gap-1 text-sm text-gray-700">
                        <label className="flex items-center gap-2"><input type="radio" checked={!form.replaceBuiltIn} onChange={() => set({ replaceBuiltIn: false })} /> Send it as well as the standard message</label>
                        <label className="flex items-center gap-2"><input type="radio" checked={!!form.replaceBuiltIn} onChange={() => set({ replaceBuiltIn: true })} /> Send it instead of the standard message (<code className="text-xs">{form.trigger}</code>)</label>
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">2. Who receives it</span>
                    <select value={form.audience} disabled={automatic} onChange={(e) => set({ audience: e.target.value })}
                      className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm disabled:bg-gray-50">
                      {AUDIENCES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">3. Type</span>
                    <select value={form.category} onChange={(e) => set({ category: e.target.value })}
                      className="w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm">
                      <option value="UTILITY">Update (about their booking, account, documents)</option>
                      <option value="MARKETING">Promotion (offers, news: "Reply STOP" is added)</option>
                    </select>
                  </label>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">4. Layout</p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    {LAYOUTS.map(([k, t, d]) => (
                      <Choice key={k} active={form.kind === k} disabled={k === 'card' && automatic}
                        onClick={() => set({ kind: k, buttons: k === 'text' ? [] : form.buttons.length ? form.buttons : [{ title: '', url: '' }] })}
                        icon={k === 'card' ? ImageIcon : k === 'buttons' ? MousePointerClick : null} title={t} text={d} />
                    ))}
                  </div>
                </div>

                <div>
                  <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">5. Message</p>
                  <div className="mb-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-xs text-gray-500">Insert:</span>
                    {(automatic ? event?.vars || [] : MANUAL_CHIPS).map((v) => (
                      <button key={v} type="button" onClick={() => insertVar(v)} className="rounded-full bg-emerald-50 px-2 py-0.5 font-mono text-xs text-emerald-800 hover:bg-emerald-100">{`{${v}}`}</button>
                    ))}
                    {!automatic && (
                      <span className="inline-flex items-center gap-1">
                        <input value={newVar} onChange={(e) => setNewVar(e.target.value)} placeholder="your own…" className="w-24 rounded border border-gray-200 px-1.5 py-0.5 text-xs"
                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); insertVar(newVar); setNewVar(''); } }} />
                        <button type="button" onClick={() => { insertVar(newVar); setNewVar(''); }} className="text-xs text-emerald-700">add</button>
                      </span>
                    )}
                  </div>
                  <textarea ref={bodyRef} rows={4} value={form.body} onChange={(e) => set({ body: e.target.value })} maxLength={1024}
                    placeholder={automatic ? 'Hello {name}, …' : 'Assalamu alaikum {name}, …'}
                    className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-emerald-500 focus:outline-none" />
                  <p className="mt-1 text-xs text-gray-500">
                    {automatic
                      ? 'Placeholders are filled in by the system for each person.'
                      : '{name} is filled with each person\'s first name; you fill the others when you send.'}
                    {' '}Rules: don&apos;t start or end with a placeholder, and put words between two placeholders.
                  </p>
                </div>

                {!automatic && vars.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">Example values (WhatsApp&apos;s reviewers read these)</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {vars.map((v) => (
                        <label key={v} className="flex items-center gap-2 text-sm">
                          <code className="w-28 flex-shrink-0 truncate text-xs text-emerald-800">{`{${v}}`}</code>
                          <input value={form.samples?.[v] || ''} onChange={(e) => set({ samples: { ...form.samples, [v]: e.target.value } })}
                            placeholder={v === 'name' ? 'Amina' : 'example'} className="w-full rounded border border-gray-300 px-2 py-1 text-sm" />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                {form.kind !== 'text' && (
                  <div>
                    <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500">6. Buttons</p>
                    <div className="space-y-2">
                      {form.buttons.map((b, i) => (
                        <div key={i} className="flex flex-col gap-2 rounded-lg border border-gray-200 p-2 sm:flex-row sm:items-center">
                          <input value={b.title} maxLength={25} onChange={(e) => setButton(i, { title: e.target.value })} placeholder="Label (max 25)"
                            className="rounded border border-gray-300 px-2 py-1 text-sm sm:w-40" />
                          <input value={b.url} onChange={(e) => setButton(i, { url: e.target.value })} placeholder="/page-on-the-site or https://…"
                            className="min-w-0 flex-1 rounded border border-gray-300 px-2 py-1 text-sm" />
                          <select value="" onChange={(e) => e.target.value && setButton(i, { url: e.target.value })} className="rounded border border-gray-300 px-1 py-1 text-xs">
                            <option value="">Pick a page…</option>
                            {LINKS.map(([l, u]) => <option key={u} value={u}>{l}</option>)}
                          </select>
                          <button type="button" onClick={() => set({ buttons: form.buttons.filter((_, j) => j !== i) })} className="text-gray-400 hover:text-red-600"><X className="h-4 w-4" /></button>
                        </div>
                      ))}
                      {form.buttons.length < 2 && (
                        <button type="button" onClick={() => set({ buttons: [...form.buttons, { title: '', url: '' }] })} className="inline-flex items-center gap-1 text-sm text-emerald-700">
                          <Plus className="h-4 w-4" /> Add button
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {form.kind === 'card' && form.category === 'UTILITY' && (
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Small grey line under the message (optional)</span>
                    <input value={form.footer} maxLength={60} onChange={(e) => set({ footer: e.target.value })} className="w-full rounded border border-gray-300 px-2 py-1 text-sm" />
                  </label>
                )}

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Template name</span>
                    <input value={form.key} disabled={!!editingKey} onChange={(e) => set({ key: slug(e.target.value) })} placeholder="e.g. eid_offer"
                      className="w-full rounded border border-gray-300 px-2 py-1 font-mono text-sm disabled:bg-gray-50" />
                    <span className="text-xs text-gray-400">Lower-case, numbers and _ only. Can&apos;t change later.</span>
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1 block text-xs font-semibold uppercase tracking-wide text-gray-500">Note for yourself (optional)</span>
                    <input value={form.description} maxLength={200} onChange={(e) => set({ description: e.target.value })} placeholder="What it is for"
                      className="w-full rounded border border-gray-300 px-2 py-1 text-sm" />
                  </label>
                </div>
              </div>

              <div className="space-y-3 lg:sticky lg:top-4 lg:self-start">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Preview</p>
                <Preview preview={check.preview} kind={form.kind} />
                {checking ? (
                  <p className="flex items-center gap-1 text-xs text-gray-400"><Loader className="h-3 w-3 animate-spin" /> Checking WhatsApp rules…</p>
                ) : check.problems.length ? (
                  <ul className="space-y-1 rounded-lg bg-amber-50 p-3 text-xs text-amber-900">
                    {check.problems.map((p) => <li key={p} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />{p}</li>)}
                  </ul>
                ) : (
                  <p className="flex items-center gap-1 rounded-lg bg-emerald-50 p-2 text-xs text-emerald-800"><CheckCircle2 className="h-4 w-4" /> Follows WhatsApp&apos;s rules</p>
                )}
                <div className="flex flex-col gap-2">
                  {!editingKey && (
                    <button type="button" disabled={!!saving || checking || check.problems.length > 0} onClick={() => save(true)}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                      {saving === 'submit' ? <Loader className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} Save &amp; submit to WhatsApp
                    </button>
                  )}
                  <button type="button" disabled={!!saving || checking || check.problems.length > 0} onClick={() => save(false)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-gray-300 px-3 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50">
                    {saving === 'save' && <Loader className="h-4 w-4 animate-spin" />} {editingKey ? 'Save changes' : 'Save as draft'}
                  </button>
                  <p className="text-xs text-gray-500">
                    WhatsApp usually approves updates within minutes and promotions within a day. {automatic
                      ? 'Once approved it is sent automatically.'
                      : 'Once approved, pick it in the Broadcast form below.'}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Your templates ({list.length})</p>
            {list.length === 0 ? (
              <p className="text-sm text-gray-400">None yet.</p>
            ) : (
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                {list.map((t) => {
                  const d = t.definition || {};
                  const ev = options.events.find((e) => e.key === d.trigger);
                  return (
                    <li key={t.key} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-1.5 text-sm">
                          <code className="font-semibold text-gray-900">{t.key}</code>
                          <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-600">{d.audience}</span>
                          <span className={`rounded-full px-2 py-0.5 text-[10px] ${d.trigger ? 'bg-violet-50 text-violet-700' : 'bg-sky-50 text-sky-700'}`}>
                            {d.trigger ? `automatic${d.replaceBuiltIn ? ' (replaces standard)' : ''}` : 'manual'}
                          </span>
                          {!t.active && <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[10px] text-gray-500">paused</span>}
                        </p>
                        <p className="truncate text-xs text-gray-500">{ev ? `When: ${ev.label}` : d.description || d.body}</p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <button type="button" onClick={() => start({ ...d, key: t.key }, t.key)} className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 py-1 text-xs hover:bg-gray-50"><Pencil className="h-3 w-3" /> Edit</button>
                        <button type="button" onClick={() => start({ ...d, key: `${t.key}_2`.slice(0, 50) })} className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 py-1 text-xs hover:bg-gray-50"><Copy className="h-3 w-3" /> Duplicate</button>
                        {d.trigger && (
                          <button type="button" disabled={!!busy[t.key]} onClick={() => act(t.key, t.active ? 'pause' : 'resume')} className="inline-flex items-center gap-1 rounded border border-gray-200 px-2 py-1 text-xs hover:bg-gray-50">
                            {t.active ? <><Pause className="h-3 w-3" /> Pause</> : <><Play className="h-3 w-3" /> Switch on</>}
                          </button>
                        )}
                        <button type="button" disabled={!!busy[t.key]} onClick={() => act(t.key, 'delete')} className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50">
                          {busy[t.key] === 'delete' ? <Loader className="h-3 w-3 animate-spin" /> : <Trash2 className="h-3 w-3" />} Delete
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="mt-2 text-xs text-gray-500">
              Saved templates also appear in <b>Message templates</b> above, where you can submit them and see WhatsApp&apos;s answer.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}

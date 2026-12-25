// Superadmin → Blog: write a post with a live preview beside it. The preview
// is the real article (src/blog/BlogArticle), so it is what readers will see.
import React, { useCallback, useDeferredValue, useEffect, useRef, useState } from 'react';
import {
  AlertCircle, Bold, Heading2, Heading3, Image as ImageIcon, Info, Italic, Lightbulb, Link2, List, ListOrdered,
  Loader2, Minus, Monitor, MousePointerClick, Quote, Smartphone, TriangleAlert, Video, WandSparkles, X,
} from 'lucide-react';
import { createBlogPost, getBlogPost, updateBlogPost, uploadBlogMedia } from '../services/blogApi';
import BlogArticle from '../../blog/BlogArticle';
import { LAYOUTS, layoutOf, readingMinutes, tidy, writingTips, youtubeId } from '../../blog/blogFormat';
import { AttachmentUploadField, MediaUploadField } from './MediaFields';
import { CATEGORIES } from './categories';

const EMPTY = {
  title: '', slug: '', excerpt: '', content: '', category: 'News', tags: '', meta_title: '', meta_description: '',
  author_name: '', layout: 'classic', cover_image: null, cover_video: null, attachment: null,
};
const IMAGES = 'image/jpeg,image/png,image/webp,image/gif';
const field = 'w-full rounded-xl border border-gray-300 bg-white px-3.5 py-2.5 text-sm text-gray-900 focus:outline-none focus:ring-2 focus:ring-emerald-500';
const label = 'mb-1.5 block text-sm font-medium text-gray-800';
const slugify = (s) => s.toLowerCase().trim().replace(/[^\w\s-]/g, '').replace(/[\s_-]+/g, '-').replace(/^-+|-+$/g, '');

function fromPost(p) {
  const media = (url, key, name) => (url ? { url, key, name } : null);
  return {
    title: p.title || '', slug: p.slug || '', excerpt: p.excerpt || '', content: p.content || '', category: p.category || 'News',
    tags: (p.tags || []).join(', '), meta_title: p.meta_title || '', meta_description: p.meta_description || '', author_name: p.author_name || '',
    layout: layoutOf(p),
    cover_image: media(p.cover_image_url, p.cover_image_key), cover_video: media(p.cover_video_url, p.cover_video_key),
    attachment: media(p.attachment_url, p.attachment_key, p.attachment_name),
  };
}
const toPost = (f) => ({
  title: f.title, slug: f.slug, excerpt: f.excerpt, content: f.content, category: f.category, layout: f.layout,
  tags: f.tags.split(',').map((t) => t.trim()).filter(Boolean), meta_title: f.meta_title, meta_description: f.meta_description, author_name: f.author_name,
  cover_image_url: f.cover_image?.url || null, cover_image_key: f.cover_image?.key || null,
  cover_video_url: f.cover_video?.url || null, cover_video_key: f.cover_video?.key || null,
  attachment_url: f.attachment?.url || null, attachment_key: f.attachment?.key || null, attachment_name: f.attachment?.name || null,
});

/** Small drawing of each layout: grey is the photo, dark lines are the title, light lines the text. */
function LayoutSketch({ id }) {
  const line = (w, dark) => <span className={`block h-1 rounded ${w} ${dark ? 'bg-gray-700' : 'bg-gray-300'}`} />;
  const photo = 'bg-emerald-200';
  if (id === 'cover') return <span className={`flex h-full flex-col justify-end gap-1 p-2 ${photo}`}>{line('w-3/4', true)}{line('w-1/2', true)}</span>;
  if (id === 'magazine') return <span className="grid h-full grid-cols-2 items-center gap-2 p-2"><span className="space-y-1">{line('w-full', true)}{line('w-2/3', true)}{line('w-full')}</span><span className={`h-full rounded ${photo}`} /></span>;
  if (id === 'photo') return <span className="flex h-full flex-col gap-1.5 pt-2"><span className="space-y-1 px-4">{line('w-2/3', true)}</span><span className={`flex-1 ${photo}`} /><span className="px-4">{line('w-full')}</span><span className={`h-3 ${photo}`} /></span>;
  return <span className="flex h-full flex-col gap-1.5 px-4 py-2">{line('w-3/4', true)}{line('w-1/2')}<span className={`flex-1 rounded ${photo}`} />{line('w-full')}</span>;
}

function LayoutPicker({ value, onChange, image, video }) {
  const note = value === 'cover' && video ? 'With a cover video the title goes above it, so it does not hide the video.'
    : value === 'cover' && image ? 'Use a photo without writing on it. For a poster, choose Classic or Magazine.'
      : ['cover', 'magazine'].includes(value) && !image && !video ? 'Add a cover photo below to see this layout.' : '';
  return (
    <fieldset>
      <legend className={label}>Layout</legend>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {LAYOUTS.map((l) => (
          <label key={l.id} title={l.about} className={`cursor-pointer rounded-xl border-2 p-1.5 focus-within:ring-2 focus-within:ring-emerald-500 ${value === l.id ? 'border-emerald-600' : 'border-gray-200 hover:border-gray-400'}`}>
            <input type="radio" name="blog-layout" value={l.id} checked={value === l.id} onChange={() => onChange(l.id)} className="sr-only" />
            <span aria-hidden="true" className="block h-20 overflow-hidden rounded-lg bg-gray-50"><LayoutSketch id={l.id} /></span>
            <span className="block px-1 pt-1.5 text-xs font-semibold text-gray-900">{l.name}</span>
          </label>
        ))}
      </div>
      <p className="mt-2 text-xs text-gray-600">{LAYOUTS.find((l) => l.id === value).about}</p>
      {note && <p role="status" className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">{note}</p>}
    </fieldset>
  );
}

/** One or more photos: uploads them, asks for caption and size, returns Markdown. */
function PhotoBox({ files, onInsert, onClose }) {
  const [photos, setPhotos] = useState(() => files.map((file) => ({ file, url: null, alt: '', caption: '', error: '' })));
  const [size, setSize] = useState('normal');
  const patch = (i, p) => setPhotos((l) => l.map((x, n) => (n === i ? { ...x, ...p } : x)));
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    files.forEach((file, i) => uploadBlogMedia(file, 'image')
      .then(({ publicUrl }) => patch(i, publicUrl ? { url: publicUrl } : { error: 'Photo storage is not set up.' }))
      .catch((err) => patch(i, { error: err.message || 'This photo could not be uploaded.' })));
  }, [files]);

  const ready = photos.filter((p) => p.url);
  const waiting = photos.some((p) => !p.url && !p.error);
  const clean = (s) => s.replace(/[[\]\n]/g, ' ').trim();
  const insert = () => onInsert(ready.map((p) => {
    const caption = p.caption.replace(/["\n\\]/g, (c) => (c === '"' ? '”' : ' ')).trim();
    return `![${clean(p.alt)}](${p.url}${ready.length === 1 && size !== 'normal' ? `#${size}` : ''}${caption ? ` "${caption}"` : ''})`;
  }).join('\n'));
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Add photos">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-5">
        <h4 className="text-lg font-bold text-gray-900">{photos.length > 1 ? `Add a gallery of ${photos.length} photos` : 'Add a photo'}</h4>
        <ul className="mt-4 space-y-4">
          {photos.map((p, i) => (
            <li key={i} className="flex gap-3">
              <span className="flex h-24 w-24 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-100">
                {p.url ? <img src={p.url} alt="" className="h-full w-full object-cover" /> : p.error ? <AlertCircle className="h-5 w-5 text-red-600" /> : <Loader2 className="h-5 w-5 animate-spin text-emerald-600" />}
              </span>
              <span className="min-w-0 flex-1 space-y-2">
                {p.error ? <span role="alert" className="text-sm text-red-700">{p.file.name}: {p.error}</span> : (
                  <>
                    <input aria-label="What the photo shows" placeholder="What the photo shows (for blind readers and Google)" value={p.alt} onChange={(e) => patch(i, { alt: e.target.value })} className={field} />
                    <input aria-label="Caption" placeholder="Caption under the photo (optional)" value={p.caption} onChange={(e) => patch(i, { caption: e.target.value })} className={field} />
                  </>
                )}
              </span>
            </li>
          ))}
        </ul>
        {photos.length === 1 && (
          <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Size">
            {[['normal', 'Normal'], ['wide', 'Wide'], ['full', 'Edge to edge'], ['left', 'Left, text beside'], ['right', 'Right, text beside']].map(([v, l]) => (
              <button key={v} type="button" role="radio" aria-checked={size === v} onClick={() => setSize(v)} className={`rounded-full border px-3.5 py-1.5 text-sm ${size === v ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-gray-300 text-gray-800'}`}>{l}</button>
            ))}
          </div>
        )}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-100">Cancel</button>
          <button type="button" onClick={insert} disabled={waiting || !ready.length} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{waiting ? 'Uploading…' : 'Add to post'}</button>
        </div>
      </div>
    </div>
  );
}

/** Asks for an address (and a label): for links, buttons and videos. */
function AskBox({ kind, selected, onInsert, onClose }) {
  const [text, setText] = useState(selected);
  const [url, setUrl] = useState(kind === 'button' ? '/umrah-waitlist' : '');
  const [error, setError] = useState('');
  const title = { link: 'Add a link', button: 'Add a button', video: 'Add a YouTube video' }[kind];
  const submit = (e) => {
    e.preventDefault();
    let u = url.trim();
    if (kind === 'video') {
      if (!youtubeId(u)) { setError('Paste the address of a YouTube video, for example https://youtu.be/…'); return; }
      onInsert(u);
      return;
    }
    if (/^www\./i.test(u)) u = `https://${u}`;
    if (!/^(https?:\/\/|\/(?!\/)|mailto:|tel:)\S+$/.test(u)) { setError('Start the address with https://, or / for a page on this site.'); return; }
    onInsert(`[${text.trim().replace(/[[\]]/g, '')}](${u.replace(/\(/g, '%28').replace(/\)/g, '%29')}${kind === 'button' ? ' "button"' : ''})`);
  };
  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label={title}>
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 rounded-2xl bg-white p-5">
        <h4 className="text-lg font-bold text-gray-900">{title}</h4>
        {kind !== 'video' && <input aria-label="Text" required autoFocus placeholder={kind === 'button' ? 'Join the waiting list' : 'Words to click on'} value={text} onChange={(e) => setText(e.target.value)} className={field} />}
        <input aria-label="Address" required autoFocus={kind === 'video'} placeholder="https://" value={url} onChange={(e) => setUrl(e.target.value)} className={field} />
        {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-100">Cancel</button>
          <button type="submit" className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Add</button>
        </div>
      </form>
    </div>
  );
}

export default function PostEditor({ post, onClose, onSaved }) {
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(!!post);
  const [saving, setSaving] = useState('');
  const [error, setError] = useState('');
  const [view, setView] = useState('write'); // small screens: write | preview
  const [phone, setPhone] = useState(false);
  const [box, setBox] = useState(null); // { files } | { ask, selected }
  const [saved, setSaved] = useState(JSON.stringify(EMPTY));
  const [slugTouched, setSlugTouched] = useState(!!post);
  const area = useRef(null);
  const picker = useRef(null);

  useEffect(() => {
    if (!post) return;
    getBlogPost(post.id).then((full) => { const f = fromPost(full); setForm(f); setSaved(JSON.stringify(f)); })
      .catch((err) => setError(err.message || 'This post could not be loaded.')).finally(() => setLoading(false));
  }, [post]);
  // The page behind must not scroll while the editor covers it.
  useEffect(() => {
    const old = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = old; };
  }, []);

  const dirty = JSON.stringify(form) !== saved;
  useEffect(() => {
    if (!dirty) return undefined;
    const warn = (e) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  const close = () => { if (!dirty || window.confirm('Close without saving? Your changes will be lost.')) onClose(); };

  const update = useCallback((patch) => setForm((f) => ({ ...f, ...patch })), []);

  /** Replace the selection; `edit` gets the selected text. Uses the browser's own edit, so Ctrl+Z works. */
  const replace = (edit, { block = false } = {}) => {
    const el = area.current;
    if (!el) return;
    let { selectionStart: a, selectionEnd: b } = el;
    const v = el.value;
    if (block === 'line') { a = v.lastIndexOf('\n', a - 1) + 1; const e = v.indexOf('\n', b); b = e < 0 ? v.length : e; }
    let text = edit(v.slice(a, b));
    if (block) {
      const before = v.slice(0, a);
      const after = v.slice(b);
      text = (!before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n') + text + (after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n');
    }
    el.focus();
    el.setSelectionRange(a, b);
    if (!document.execCommand?.('insertText', false, text)) { el.setRangeText(text, a, b, 'end'); update({ content: el.value }); }
  };
  const wrap = (mark, sample) => () => replace((s) => `${mark}${s || sample}${mark}`);
  const lines = (prefix, sample) => () => replace((s) => (s.trim() || sample).split('\n').filter((l) => l.trim())
    .map((l, i) => (typeof prefix === 'function' ? prefix(i) : prefix) + l.replace(/^\s*(#{1,4}\s+|[-*>]\s+|\d+\.\s+)/, '')).join('\n'), { block: 'line' });
  const callout = (type, sample) => () => replace((s) => `> [!${type}] ${(s.trim() || sample).replace(/\n+/g, ' ')}`, { block: true });
  const ask = (kind) => () => { const el = area.current; setBox({ ask: kind, selected: el ? el.value.slice(el.selectionStart, el.selectionEnd) : '' }); };
  const addPhotos = (list) => { const files = [...list].filter((f) => IMAGES.split(',').includes(f.type)); if (files.length) setBox({ files }); };

  const TOOLS = [
    [[Heading2, 'Heading', lines('## ', 'Heading')], [Heading3, 'Smaller heading', lines('### ', 'Smaller heading')], [Bold, 'Bold', wrap('**', 'bold text')], [Italic, 'Italic', wrap('*', 'italic text')], [Link2, 'Link', ask('link')]],
    [[List, 'Bullet list', lines('- ', 'First point')], [ListOrdered, 'Numbered list', lines((i) => `${i + 1}. `, 'First step')], [Quote, 'Big quote', lines('> ', 'A sentence worth remembering')], [Minus, 'Break between parts', () => replace(() => '---', { block: true })]],
    [[ImageIcon, 'Photo or gallery', () => picker.current?.click()], [Video, 'YouTube video', ask('video')], [MousePointerClick, 'Button', ask('button')]],
    [[Lightbulb, 'Tip box', callout('TIP', 'Write a helpful tip here.')], [Info, 'Good to know box', callout('NOTE', 'Write something good to know here.')], [TriangleAlert, 'Warning box', callout('WARNING', 'Write a warning here.')]],
  ];

  const save = async (status) => {
    if (!form.title.trim() || !form.content.trim()) { setError('Add a title and some text first.'); setView('write'); return; }
    if (status === 'draft' && post?.status === 'published' && !window.confirm('This takes the post off the website until you publish it again. Continue?')) return;
    setSaving(status);
    setError('');
    try {
      const body = { ...toPost(form), status };
      const result = post ? await updateBlogPost(post.id, body) : await createBlogPost(body);
      if (result?.warning) window.alert(result.warning);
      onSaved();
    } catch (err) { setError(err.message || 'The post could not be saved.'); setSaving(''); }
  };

  const shown = useDeferredValue(form);
  const preview = { ...toPost(shown), published_at: post?.published_at || new Date().toISOString() };
  const tips = writingTips(shown.content, { cover: shown.cover_image || shown.cover_video });
  const tidied = tidy(shown.content, shown);
  const canTidy = shown.content.trim() && tidied !== shown.content.replace(/\r\n?/g, '\n').trim();

  return (
    <div className="fixed inset-0 z-[70] flex flex-col bg-gray-100" role="dialog" aria-modal="true" aria-label={post ? 'Edit post' : 'New post'}>
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 bg-white px-3 py-2.5 sm:px-5">
        <button type="button" onClick={close} aria-label="Close" className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"><X className="h-5 w-5" /></button>
        <h3 className="mr-auto font-bold text-gray-900">{post ? 'Edit post' : 'New post'}</h3>
        <div className="order-last flex w-full rounded-xl bg-gray-100 p-1 lg:hidden">
          {[['write', 'Write'], ['preview', 'Preview']].map(([v, l]) => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`flex-1 rounded-lg py-1.5 text-sm font-semibold ${view === v ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-600'}`}>{l}</button>
          ))}
        </div>
        <button type="button" onClick={() => save('draft')} disabled={!!saving || loading} className="rounded-xl border border-gray-300 px-3.5 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50">{saving === 'draft' ? 'Saving…' : 'Save draft'}</button>
        <button type="button" onClick={() => save('published')} disabled={!!saving || loading} className="rounded-xl bg-emerald-600 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">{saving === 'published' ? 'Publishing…' : post?.status === 'published' ? 'Update' : 'Publish'}</button>
      </div>
      {error && <p role="alert" className="flex items-center gap-2 border-b border-red-200 bg-red-50 px-5 py-2.5 text-sm text-red-700"><AlertCircle className="h-4 w-4 flex-shrink-0" /> {error}</p>}

      {loading ? <div className="flex flex-1 items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-emerald-600" /></div> : (
        <div className="grid min-h-0 flex-1 lg:grid-cols-2">
          <div className={`min-h-0 space-y-6 overflow-y-auto bg-white p-4 sm:p-6 ${view === 'write' ? '' : 'hidden lg:block'}`}>
            <LayoutPicker value={form.layout} onChange={(layout) => update({ layout })} image={form.cover_image} video={form.cover_video} />
            <div>
              <label className={label} htmlFor="post-title">Title</label>
              <input id="post-title" value={form.title} onChange={(e) => update({ title: e.target.value, ...(slugTouched ? {} : { slug: slugify(e.target.value) }) })} placeholder="7 things first-time pilgrims wish they knew" className={`${field} !text-lg font-bold`} />
            </div>
            <div>
              <label className={label} htmlFor="post-subtitle">Subtitle</label>
              <textarea id="post-subtitle" rows={2} value={form.excerpt} onChange={(e) => update({ excerpt: e.target.value })} placeholder="One or two sentences that make people want to read on." className={field} />
              <p className="mt-1 text-xs text-gray-600">Shown under the title, on the blog page and when the link is shared.</p>
            </div>
            <div className="grid gap-5 sm:grid-cols-2">
              <MediaUploadField label="Cover photo" icon={ImageIcon} mediaType="image" accept={IMAGES} value={form.cover_image} onChange={(v) => update({ cover_image: v })} />
              <MediaUploadField label="Cover video (optional)" icon={Video} mediaType="video" accept="video/mp4,video/webm,video/quicktime" value={form.cover_video} onChange={(v) => update({ cover_video: v })} />
            </div>

            <div>
              <label className={label} htmlFor="post-content">Article</label>
              <div className="rounded-xl border border-gray-300 focus-within:ring-2 focus-within:ring-emerald-500">
                <div role="toolbar" aria-label="Add to the article" className="sticky -top-4 z-10 flex flex-wrap gap-x-2 rounded-t-xl border-b border-gray-200 bg-gray-50 p-1 sm:-top-6">
                  {TOOLS.map((group, g) => (
                    <span key={g} className="flex">
                      {group.map(([Icon, name, run]) => (
                        <button key={name} type="button" title={name} aria-label={name} onMouseDown={(e) => e.preventDefault()} onClick={run} className="rounded-lg p-2 text-gray-700 hover:bg-gray-200"><Icon className="h-[18px] w-[18px]" /></button>
                      ))}
                    </span>
                  ))}
                </div>
                <textarea id="post-content" ref={area} value={form.content} onChange={(e) => update({ content: e.target.value })} rows={20}
                  onPaste={(e) => { if (e.clipboardData.files.length) { e.preventDefault(); addPhotos(e.clipboardData.files); } }}
                  onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }}
                  onDrop={(e) => { if (e.dataTransfer.files.length) { e.preventDefault(); addPhotos(e.dataTransfer.files); } }}
                  placeholder="Write or paste your article. Use the buttons above to add headings, photos and boxes. You can also drop photos here."
                  className="block w-full resize-y rounded-b-xl bg-white p-3.5 text-[15px] leading-relaxed text-gray-900 focus:outline-none" />
              </div>
              <input ref={picker} type="file" accept={IMAGES} multiple hidden onChange={(e) => { addPhotos(e.target.files); e.target.value = ''; }} />
              <p className="mt-2 text-xs text-gray-600">{readingMinutes(tidied)} min read. Choose several photos at once to make a gallery.</p>
              {canTidy && (
                <button type="button" onClick={() => replaceAll(area.current, tidied, update)} className="mt-3 inline-flex items-center gap-2 rounded-xl border border-emerald-600 px-3.5 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"><WandSparkles className="h-4 w-4" /> Tidy pasted text: find headings and paragraphs</button>
              )}
              {shown.content.trim() && tips.length > 0 && (
                <div className="mt-3 rounded-xl bg-amber-50 p-3.5 text-sm text-amber-950">
                  <p className="font-semibold">Make it easier to read</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5">{tips.map((t) => <li key={t}>{t}</li>)}</ul>
                </div>
              )}
            </div>

            <div className="grid gap-5 sm:grid-cols-2">
              <div><label className={label} htmlFor="post-category">Category</label>
                <select id="post-category" value={form.category} onChange={(e) => update({ category: e.target.value })} className={field}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
              <div><label className={label} htmlFor="post-author">Author</label>
                <input id="post-author" value={form.author_name} onChange={(e) => update({ author_name: e.target.value })} placeholder="UmrahMarket Team" className={field} /></div>
            </div>
            <div><label className={label} htmlFor="post-tags">Tags, separated by commas</label>
              <input id="post-tags" value={form.tags} onChange={(e) => update({ tags: e.target.value })} placeholder="umrah, nairobi, budget" className={field} /></div>
            <AttachmentUploadField value={form.attachment} onChange={(v) => update({ attachment: v })} />
            <details className="rounded-xl border border-gray-200 p-4">
              <summary className="cursor-pointer text-sm font-semibold text-gray-900">Web address and Google</summary>
              <div className="mt-4 space-y-4">
                <div><label className={label} htmlFor="post-slug">Web address: /blog/{form.slug || '…'}</label>
                  <input id="post-slug" value={form.slug} onChange={(e) => { setSlugTouched(true); update({ slug: e.target.value }); }} className={field} />
                  {post?.status === 'published' && <p className="mt-1 text-xs text-gray-600">Changing this breaks links people have already shared.</p>}</div>
                <div><label className={label} htmlFor="post-mt">Title on Google ({form.meta_title.length}/60)</label>
                  <input id="post-mt" value={form.meta_title} onChange={(e) => update({ meta_title: e.target.value })} placeholder={form.title || 'Same as the title'} className={field} /></div>
                <div><label className={label} htmlFor="post-md">Description on Google ({form.meta_description.length}/160)</label>
                  <textarea id="post-md" rows={2} value={form.meta_description} onChange={(e) => update({ meta_description: e.target.value })} placeholder={form.excerpt || 'Same as the subtitle'} className={field} /></div>
              </div>
            </details>
          </div>

          <div className={`min-h-0 flex-col lg:flex ${view === 'preview' ? 'flex' : 'hidden'}`}>
            <div className="hidden items-center justify-between border-b border-gray-200 bg-white px-4 py-2 text-sm text-gray-600 lg:flex">
              <span>Preview: what readers will see</span>
              <span className="flex">
                {[[false, Monitor, 'Computer'], [true, Smartphone, 'Phone']].map(([v, Icon, name]) => (
                  <button key={name} type="button" title={name} aria-label={`${name} preview`} aria-pressed={phone === v} onClick={() => setPhone(v)} className={`rounded-lg p-2 ${phone === v ? 'bg-gray-200 text-gray-900' : 'text-gray-500 hover:bg-gray-100'}`}><Icon className="h-4 w-4" /></button>
                ))}
              </span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto" onClickCapture={(e) => { if (e.target.closest('a')) e.preventDefault(); }}>
              <div className={phone ? 'mx-auto my-4 max-w-[390px] overflow-hidden rounded-3xl shadow-lg' : ''}><BlogArticle post={preview} /></div>
            </div>
          </div>
        </div>
      )}

      {box?.files && <PhotoBox files={box.files} onClose={() => setBox(null)} onInsert={(md) => { setBox(null); replace(() => md, { block: true }); }} />}
      {box?.ask && <AskBox kind={box.ask} selected={box.selected} onClose={() => setBox(null)} onInsert={(md) => { setBox(null); replace(() => md, { block: box.ask !== 'link' }); }} />}
    </div>
  );
}

/** Whole-text change that Ctrl+Z can undo. */
function replaceAll(el, text, update) {
  el.focus();
  el.select();
  if (!document.execCommand?.('insertText', false, text)) update({ content: text });
}

// Text helpers for blog posts, shared by the public page and the editor.
// Posts are Markdown, plus a few extras the editor's buttons insert:
//   ![what it shows](url#wide "Caption")   photo; #wide #full #left #right
//   several photos on lines next to each other   a gallery
//   > [!TIP] text   (or NOTE, WARNING)       a coloured box
//   a YouTube address on its own line        a video
//   [Label](/address "button")               a button, on its own line

export const LAYOUTS = [
  { id: 'classic', name: 'Classic', about: 'Title first, then the photo. Good for news.' },
  { id: 'cover', name: 'Big cover', about: 'The title sits on a full-width photo. Good for big stories.' },
  { id: 'magazine', name: 'Magazine', about: 'Title beside the photo. Good for guides and portrait photos.' },
  { id: 'photo', name: 'Photo story', about: 'Every photo goes edge to edge. Good for journeys and events.' },
];
export const layoutOf = (post) => (LAYOUTS.some((l) => l.id === post?.layout) ? post.layout : 'classic');

const plain = (s) => String(s || '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*_`~#]/g, '').trim();
const same = (s) => plain(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export const wordCount = (md) => plain(md).split(/\s+/).filter(Boolean).length;
export const readingMinutes = (md) => Math.max(1, Math.round(wordCount(md) / 220));
export const headingId = (s) => same(s).replace(/ /g, '-') || 'section';

const LIST = /^\s*([-*+•]|\d+[.)])\s+/;
const BLOCK = /^\s*([-*+•>|#!`]|\d+[.)]\s|\[.*\]\(|https?:|www\.)/;
const looksLikeHeading = (line, next) => {
  const s = line.trim();
  if (s.length < 4 || s.length > 90 || BLOCK.test(s) || /[.,:;!"”]$/.test(s) || /www\.|https?:|@/.test(s)) return false;
  if (!/^[\p{Lu}\p{N}“"]/u.test(s) || next === undefined) return false;
  if (next.trim()) return !LIST.test(next); // straight above its paragraph
  const words = s.split(/\s+/).filter((w) => w.length > 3);
  return words.length > 1 && words.filter((w) => /^\p{Lu}/u.test(w)).length / words.length >= 0.75; // Title Case on its own
};

/**
 * Text pasted from Word, WhatsApp or ChatGPT loses its headings, and its
 * paragraphs run together. This finds them again. Text that already has
 * headings is left as written. A repeated title or subtitle at the top goes.
 */
export function tidy(markdown, { title, excerpt } = {}) {
  let lines = String(markdown || '').replace(/\r\n?/g, '\n').split('\n');
  const repeats = (line) => {
    const s = same(line);
    if (!s) return false;
    return s === same(title) || s === same(excerpt) || (/^#\s/.test(line) && same(title).startsWith(s.slice(0, 30)));
  };
  for (;;) {
    const i = lines.findIndex((l) => l.trim());
    if (i < 0 || !repeats(lines[i])) break;
    lines = lines.slice(i + 1);
  }
  if (lines.some((l) => /^#{1,4}\s/.test(l)) || lines.some((l) => /^```/.test(l))) return lines.join('\n').trim();

  const out = [];
  lines.forEach((line, i) => {
    const prev = out.length ? out[out.length - 1] : '';
    if (looksLikeHeading(line, lines[i + 1])) { out.push('', `## ${line.trim()}`, ''); return; }
    const l = line.replace(/^(\s*)•\s*/, '$1- ');
    // A new line starts a new paragraph, except inside lists, tables, quotes and galleries.
    const together = (LIST.test(l) && LIST.test(prev)) || (/^\s*\|/.test(l) && /^\s*\|/.test(prev)) || (/^\s*>/.test(l) && /^\s*>/.test(prev))
      || (/^\s*!\[/.test(l) && /^\s*!\[/.test(prev)) || (/^\s{2,}\S/.test(l) && LIST.test(prev));
    if (l.trim() && prev.trim() && !together) out.push('');
    out.push(l);
  });
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Main headings, for "In this article". */
export const headingsOf = (md) => [...String(md).matchAll(/^##?\s+(.+?)\s*#*$/gm)].map((m) => ({ text: plain(m[1]), id: headingId(m[1]) }));

export function youtubeId(url) {
  const m = String(url || '').match(/^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|embed\/|live\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : null;
}

/** Splits "photo.jpg#wide" into the address and how to show it. */
export function photoParts(src, layout) {
  const m = String(src || '').match(/^(.*)#(wide|full|left|right|normal)$/);
  return { url: m ? m[1] : src, size: m ? m[2] : layout === 'photo' ? 'full' : 'normal' };
}

export const postDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'Africa/Nairobi' }) : '');

/** "1 view", "1,234 views"; nothing while there are none. */
export const viewsText = (n) => (n > 0 ? `${Number(n).toLocaleString('en-US')} ${Number(n) === 1 ? 'view' : 'views'}` : '');

const SITE = 'https://www.umrahmarket.net';
export const postUrl = (post) => `${SITE}/blog/${post.slug}`;
export const shareWords = (post) => `${post.title}\n${postUrl(post)}`;
export const shareAbout = (post) => (post.excerpt || post.meta_description || '').replace(/\s+/g, ' ').trim();
/** The light 1200×630 photo made from the cover. The number changes with the cover, so apps fetch the new one. */
export const shareImage = (post) => {
  let v = 7;
  for (const c of post.cover_image_url || '') v = (v * 31 + c.charCodeAt(0)) >>> 0;
  return `/share/blog/${encodeURIComponent(post.slug)}.jpg?v=${v.toString(36)}`;
};
export const shareImageUrl = (post) => (post.cover_image_url ? SITE + shareImage(post) : `${SITE}/umramarket1.png`);

/** What would make this post easier to read, for the editor. */
export function writingTips(md, { cover } = {}) {
  const text = tidy(md);
  const tips = [];
  if (!cover) tips.push('Add a cover photo. It is the first thing readers see.');
  if (wordCount(text) > 150 && headingsOf(text).length < 2) tips.push('Add headings, so readers can find their way.');
  const longest = Math.max(0, ...text.split(/!\[[^\]]*\]\([^)]*\)/).map(wordCount));
  if (longest > 300) tips.push(`There are ${longest} words in a row without a photo. Add one about every 250 words.`);
  if (text.split(/\n\s*\n/).some((p) => !LIST.test(p) && wordCount(p) > 90)) tips.push('One paragraph is very long. Split it in two.');
  return tips;
}

// Draws a post's Markdown. The extra blocks are listed in blogFormat.js.
// Sizes follow the article's own width (@container), so the editor's phone
// preview looks like a phone.
import React, { useMemo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Link } from 'react-router-dom';
import { Info, Lightbulb, TriangleAlert } from 'lucide-react';
import { headingId, photoParts, youtubeId } from './blogFormat';

const CALLOUTS = {
  tip: ['Tip', Lightbulb, 'border-emerald-500 bg-emerald-50 text-emerald-950', 'text-emerald-700'],
  note: ['Good to know', Info, 'border-sky-500 bg-sky-50 text-sky-950', 'text-sky-700'],
  warning: ['Be careful', TriangleAlert, 'border-amber-500 bg-amber-50 text-amber-950', 'text-amber-700'],
};

/** Marks "> [!TIP] …" quotes, so they are drawn as coloured boxes. */
function remarkCallouts() {
  const walk = (node) => {
    if (node.type === 'blockquote') {
      const text = node.children[0]?.children?.[0];
      const m = text?.type === 'text' && text.value.match(/^\[!(TIP|NOTE|WARNING)\]\s*/i);
      if (m) {
        text.value = text.value.slice(m[0].length);
        node.data = { hProperties: { dataCallout: m[1].toLowerCase() } };
      }
    }
    node.children?.forEach(walk);
  };
  return walk;
}

const textOf = (node) => (node.type === 'text' ? node.value : (node.children || []).map(textOf).join(''));
const BREAKOUT = 'w-[100cqw] max-w-none ml-[calc(50%-50cqw)]';
const SIZES = {
  normal: '',
  wide: '@4xl:-mx-28',
  full: BREAKOUT,
  left: '@xl:float-left @xl:mr-7 @xl:mb-3 @xl:mt-2 @xl:w-1/2',
  right: '@xl:float-right @xl:ml-7 @xl:mb-3 @xl:mt-2 @xl:w-1/2',
};

function Photo({ img, layout }) {
  const { url, size } = photoParts(img.src, layout);
  return (
    <figure className={`my-9 ${SIZES[size]}`}>
      <img src={url} alt={img.alt || ''} loading="lazy" decoding="async" className={`w-full bg-gray-100 ${size === 'full' ? 'max-h-[85vh] object-cover' : 'rounded-xl'}`} />
      {img.title && <figcaption className="mt-3 px-4 text-center font-sans text-sm text-gray-500">{img.title}</figcaption>}
    </figure>
  );
}

function Gallery({ images }) {
  const odd = images.length % 2 === 1;
  return (
    <div className="my-9 grid grid-cols-2 gap-2 @4xl:-mx-28 @4xl:gap-3">
      {images.map((img, i) => (
        <figure key={i} className={odd && i === 0 ? 'col-span-2' : ''}>
          <img src={photoParts(img.src).url} alt={img.alt || ''} loading="lazy" decoding="async" className={`w-full rounded-xl bg-gray-100 object-cover ${odd && i === 0 ? 'aspect-[16/9]' : 'aspect-[4/3]'}`} />
          {img.title && <figcaption className="mt-2 text-center font-sans text-xs text-gray-500">{img.title}</figcaption>}
        </figure>
      ))}
    </div>
  );
}

function Anchor({ href = '', className, children }) {
  const own = href.replace(/^https?:\/\/(www\.)?umrahmarket\.net(?=\/|$)/, '') || '/';
  if (own.startsWith('/') && !own.startsWith('//')) return <Link to={own} className={className}>{children}</Link>;
  if (own.startsWith('#')) return <a href={own} className={className}>{children}</a>;
  return <a href={href} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>;
}

/** Paragraphs that hold only photos, a video link or a button become those. */
function Paragraph({ node, layout, children }) {
  const kids = node.children.filter((c) => !(c.type === 'text' && !c.value.trim()) && c.tagName !== 'br');
  if (kids.length && kids.every((c) => c.tagName === 'img')) {
    return kids.length === 1 ? <Photo img={kids[0].properties} layout={layout} /> : <Gallery images={kids.map((k) => k.properties)} />;
  }
  if (kids.length === 1 && kids[0].tagName === 'a') {
    const { href, title } = kids[0].properties;
    const video = youtubeId(href);
    if (video && textOf(kids[0]) === href) {
      return (
        <div className="my-9 aspect-video overflow-hidden rounded-xl bg-black @4xl:-mx-28">
          <iframe src={`https://www.youtube-nocookie.com/embed/${video}`} title="Video" loading="lazy" allowFullScreen className="h-full w-full" allow="encrypted-media; picture-in-picture; fullscreen" />
        </div>
      );
    }
    if (title === 'button') {
      return <p className="my-8 text-center font-sans"><Anchor href={href} className="inline-block rounded-full bg-emerald-700 px-7 py-3.5 text-base font-semibold text-white hover:bg-emerald-800">{textOf(kids[0])}</Anchor></p>;
    }
  }
  return <p className="my-6">{children}</p>;
}

const h2 = ({ node, children }) => <h2 id={headingId(textOf(node))} className="mt-12 mb-3 scroll-mt-24 clear-both font-sans text-[1.6rem] font-bold leading-tight tracking-tight text-gray-900 @2xl:text-3xl">{children}</h2>;
const h3 = ({ children }) => <h3 className="mt-9 mb-2 font-sans text-xl font-bold leading-snug text-gray-900">{children}</h3>;

export default function BlogContent({ markdown, layout }) {
  const components = useMemo(() => ({
    h1: h2, h2, h3, h4: h3,
    p: ({ node, children }) => <Paragraph node={node} layout={layout}>{children}</Paragraph>,
    a: ({ href, children }) => <Anchor href={href} className="text-emerald-700 underline decoration-emerald-300 underline-offset-4 hover:decoration-emerald-700">{children}</Anchor>,
    img: ({ src, alt }) => <img src={photoParts(src).url} alt={alt || ''} loading="lazy" className="my-4 rounded-xl" />,
    ul: ({ children }) => <ul className="my-6 list-disc space-y-2.5 pl-6 marker:text-emerald-600">{children}</ul>,
    ol: ({ children }) => <ol className="my-6 list-decimal space-y-2.5 pl-6 marker:font-sans marker:font-bold marker:text-emerald-700">{children}</ol>,
    blockquote: ({ node, children }) => {
      const callout = CALLOUTS[node.properties?.dataCallout];
      if (!callout) return <blockquote className="my-10 border-l-4 border-emerald-600 pl-6 text-2xl italic leading-snug text-gray-800 [&>p]:my-3">{children}</blockquote>;
      const [label, Icon, box, accent] = callout;
      return (
        <aside className={`my-8 rounded-r-xl border-l-4 px-5 py-4 font-sans text-base leading-relaxed [&>p]:my-1.5 ${box}`}>
          <p className={`flex items-center gap-2 font-bold ${accent}`}><Icon className="h-5 w-5" aria-hidden="true" /> {label}</p>
          {children}
        </aside>
      );
    },
    hr: () => <div role="separator" className="my-12 text-center text-2xl tracking-[1em] text-gray-400">···</div>,
    table: ({ children }) => <div className="my-8 overflow-x-auto rounded-xl border border-gray-200 font-sans text-base"><table className="w-full border-collapse text-left">{children}</table></div>,
    th: ({ children }) => <th className="bg-gray-50 px-4 py-3 font-semibold text-gray-900">{children}</th>,
    td: ({ children }) => <td className="border-t border-gray-200 px-4 py-3 align-top">{children}</td>,
    code: ({ children }) => <code className="rounded bg-gray-100 px-1.5 py-0.5 text-[0.85em]">{children}</code>,
  }), [layout]);
  return <ReactMarkdown remarkPlugins={[remarkGfm, remarkCallouts]} components={components}>{markdown}</ReactMarkdown>;
}

// /blog/:slug. The article itself is drawn by src/blog/BlogArticle.jsx.
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, FileText, Link2, RefreshCw } from 'lucide-react';
import { request } from '../api';
import Seo from './Seo';
import BlogArticle from '../blog/BlogArticle';
import BlogCard from '../blog/BlogCard';

const SITE_ORIGIN = 'https://www.umrahmarket.net';

const SEEN = 'um_blog_viewed';
/** Counts this reader once per post, after five seconds with the article on screen. */
function useCountView(slug, onCount) {
  useEffect(() => {
    if (!slug) return undefined;
    let seen = [];
    try {
      if (localStorage.getItem('superadmin_token')) return undefined; // our own team
      seen = JSON.parse(localStorage.getItem(SEEN)) || [];
    } catch { /* private browsing */ }
    if (seen.includes(slug)) return undefined;
    let seconds = 0;
    const timer = setInterval(async () => {
      if (document.visibilityState !== 'visible') return;
      seconds += 1;
      if (seconds < 5) return;
      clearInterval(timer);
      try {
        const res = await request({ method: 'post', url: `/blog/${encodeURIComponent(slug)}/view` });
        try { localStorage.setItem(SEEN, JSON.stringify([...seen, slug].slice(-200))); } catch { /* private browsing */ }
        onCount(slug, (res.data?.data || res.data)?.view_count);
      } catch { /* a missed count must never disturb the reader */ }
    }, 1000);
    return () => clearInterval(timer);
  }, [slug, onCount]);
}

/** Thin bar at the top that fills as they read. */
function ReadingProgress() {
  const [done, setDone] = useState(0);
  useEffect(() => {
    const measure = () => {
      const el = document.querySelector('article');
      if (!el) return;
      const { top, height } = el.getBoundingClientRect();
      setDone(Math.min(1, Math.max(0, -top / Math.max(1, height - window.innerHeight))));
    };
    measure();
    window.addEventListener('scroll', measure, { passive: true });
    window.addEventListener('resize', measure);
    return () => { window.removeEventListener('scroll', measure); window.removeEventListener('resize', measure); };
  }, []);
  return <div aria-hidden="true" className="fixed inset-x-0 top-0 z-[60] h-1 origin-left bg-emerald-600" style={{ transform: `scaleX(${done})` }} />;
}

function Share({ title, url }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* the address bar still works */ }
  };
  const link = 'inline-flex items-center gap-2 rounded-full border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:border-gray-500';
  const u = encodeURIComponent(url);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <a className="rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800" href={`https://wa.me/?text=${encodeURIComponent(`${title}\n${url}`)}`} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
      <a className={link} href={`https://www.facebook.com/sharer/sharer.php?u=${u}`} target="_blank" rel="noopener noreferrer">Facebook</a>
      <a className={link} href={`https://x.com/intent/post?text=${encodeURIComponent(title)}&url=${u}`} target="_blank" rel="noopener noreferrer">X</a>
      <button type="button" onClick={copy} className={link}>{copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />} {copied ? 'Copied' : 'Copy link'}</button>
    </div>
  );
}

// initialPost: the server-rendered post on a first visit (pages/+data.js).
const BlogPostPage = ({ initialPost = null }) => {
  const { slug } = useParams();
  const [post, setPost] = useState(initialPost);
  const [error, setError] = useState(null); // 'missing' | 'failed'

  const load = useCallback(async () => {
    setError(null);
    setPost(null);
    try {
      const res = await request({ method: 'get', url: `/blog/${encodeURIComponent(slug)}` });
      setPost(res.data?.data || res.data);
    } catch (err) {
      setError(err.status === 404 ? 'missing' : 'failed');
    }
  }, [slug]);

  useEffect(() => {
    if (initialPost?.slug === slug) { setPost(initialPost); return; }
    window.scrollTo({ top: 0, behavior: 'instant' });
    load();
  }, [slug, initialPost, load]);

  const showCount = useCallback((s, n) => { if (n) setPost((p) => (p?.slug === s ? { ...p, view_count: n } : p)); }, []);
  useCountView(post?.slug, showCount);

  if (error) {
    return (
      <main className="mx-auto max-w-xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-gray-900">{error === 'missing' ? 'This article is not here any more' : 'We could not load this article'}</h1>
        <div className="mt-6 flex justify-center gap-3">
          {error === 'failed' && <button type="button" onClick={load} className="inline-flex items-center gap-2 rounded-full bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white"><RefreshCw className="h-4 w-4" /> Try again</button>}
          <Link to="/blog" className="rounded-full border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-800">See all articles</Link>
        </div>
      </main>
    );
  }
  if (!post) {
    return (
      <div className="min-h-screen animate-pulse bg-white" aria-label="Loading">
        <div className="mx-auto max-w-[44rem] space-y-4 px-5 pt-14">
          <div className="h-10 rounded bg-gray-200" /><div className="h-10 w-2/3 rounded bg-gray-200" /><div className="h-5 w-1/2 rounded bg-gray-200" />
          <div className="h-72 rounded-2xl bg-gray-200" />
        </div>
      </div>
    );
  }

  const canonical = `${SITE_ORIGIN}/blog/${post.slug}`;
  const related = Array.isArray(post.related) ? post.related : [];
  return (
    <main className="bg-white">
      <Seo
        title={post.meta_title || `${post.title} | UmrahMarket Blog`}
        description={post.meta_description || post.excerpt}
        canonical={canonical}
        image={post.cover_image_url}
        type="article"
        jsonLd={{
          '@context': 'https://schema.org', '@type': 'BlogPosting',
          headline: post.title, description: post.meta_description || post.excerpt,
          image: post.cover_image_url ? [post.cover_image_url] : undefined,
          datePublished: post.published_at, dateModified: post.updated_at || post.published_at,
          author: { '@type': 'Person', name: post.author_name || 'UmrahMarket Team' },
        }}
      />
      <ReadingProgress />
      <div className="mx-auto max-w-6xl px-5 py-4">
        <Link to="/blog" className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-emerald-700"><ArrowLeft className="h-4 w-4" /> All articles</Link>
      </div>

      <BlogArticle post={post} />

      <div className="mx-auto max-w-[44rem] space-y-8 px-5 pb-14">
        {post.attachment_url && (
          <a href={post.attachment_url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-4 rounded-2xl border border-gray-200 p-4 hover:border-emerald-600">
            <FileText className="h-8 w-8 flex-shrink-0 text-red-600" />
            <span className="min-w-0"><span className="block truncate font-semibold text-gray-900">{post.attachment_name || 'Read the full document'}</span><span className="text-sm text-gray-600">Open the PDF</span></span>
          </a>
        )}
        {post.tags?.length > 0 && <p className="flex flex-wrap gap-2">{post.tags.map((t) => <span key={t} className="rounded-full bg-gray-100 px-3.5 py-1.5 text-sm text-gray-700">{t}</span>)}</p>}
        <div className="border-t border-gray-200 pt-6"><Share title={post.title} url={canonical} /></div>
        <aside className="rounded-2xl bg-emerald-800 p-6 text-white sm:p-8">
          <h2 className="text-2xl font-bold">Planning your Umrah?</h2>
          <p className="mt-2 text-white/90">Save your passport and budget for free. We will message you when Umrah reopens, with packages for your budget.</p>
          <div className="mt-5 flex flex-wrap gap-3">
            <Link to="/umrah-waitlist" className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-emerald-900 hover:bg-emerald-50">Join the waiting list</Link>
            <Link to="/" className="rounded-full border border-white/60 px-5 py-2.5 text-sm font-semibold hover:bg-white/10">Browse packages</Link>
          </div>
        </aside>
      </div>

      {related.length > 0 && (
        <section className="border-t border-gray-200 bg-gray-50 py-12">
          <div className="mx-auto max-w-6xl px-5">
            <h2 className="text-2xl font-bold text-gray-900">Read next</h2>
            <div className="mt-6 grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">{related.map((r) => <BlogCard key={r.id} post={r} />)}</div>
          </div>
        </section>
      )}
    </main>
  );
};

export default BlogPostPage;

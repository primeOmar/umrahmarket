// /blog: every article, newest first, three in a row on a computer.
import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { request } from '../api';
import Seo from './Seo';
import BlogCard from '../blog/BlogCard';

const URL = 'https://www.umrahmarket.net/blog';
const ABOUT = 'News, guides and tips for Umrah and Hajj pilgrims travelling from Kenya.';
const PAGE = 18; // full rows of three; pages/+data.js asks for the same number
const fetchPage = async (offset) => {
  const { data } = await request({ method: 'get', url: '/blog', params: { limit: PAGE, offset } });
  return Array.isArray(data) ? data : data?.data || [];
};

// initialPosts: server-rendered on a first visit (pages/+data.js).
const BlogListPage = ({ initialPosts = null }) => {
  const [posts, setPosts] = useState(initialPosts);
  const [more, setMore] = useState((initialPosts?.length || 0) >= PAGE);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [category, setCategory] = useState('All');

  const load = async (offset) => {
    setBusy(true);
    setFailed(false);
    try {
      const next = await fetchPage(offset);
      setPosts((old) => (offset ? [...old, ...next.filter((n) => !old.some((o) => o.id === n.id))] : next));
      setMore(next.length >= PAGE);
    } catch { setFailed(true); }
    setBusy(false);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/set-state-in-effect
  useEffect(() => { if (!initialPosts) load(0); }, []);

  const categories = ['All', ...new Set((posts || []).map((p) => p.category).filter(Boolean))];
  const shown = (posts || []).filter((p) => category === 'All' || p.category === category);

  return (
    <main className="min-h-screen bg-white">
      <Seo title="Umrah & Hajj News, Guides and Tips | UmrahMarket Blog" description={ABOUT} canonical={URL}
        jsonLd={{ '@context': 'https://schema.org', '@type': 'CollectionPage', name: 'UmrahMarket Blog', description: ABOUT, url: URL }} />
      <div className="mx-auto max-w-6xl px-5 pb-20 pt-10 sm:pt-14">
        <h1 className="text-4xl font-extrabold tracking-tight text-gray-900 sm:text-5xl">The UmrahMarket Blog</h1>
        <p className="mt-3 max-w-xl text-lg text-gray-600">{ABOUT}</p>

        {categories.length > 2 && (
          <div className="mt-7 flex gap-6 overflow-x-auto overflow-y-hidden border-b border-gray-200">
            {categories.map((c) => (
              <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)}
                className={`-mb-px flex-shrink-0 border-b-2 pb-3 text-sm font-semibold ${category === c ? 'border-emerald-700 text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-900'}`}>{c}</button>
            ))}
          </div>
        )}

        <div className="mt-9">
          {shown.length > 0 && <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3">{shown.map((p, i) => <BlogCard key={p.id} post={p} eager={i < 3} />)}</div>}
          {!posts && !failed && <div className="grid gap-4 sm:grid-cols-2 sm:gap-6 lg:grid-cols-3" aria-label="Loading">{[1, 2, 3].map((n) => <div key={n} className="h-32 animate-pulse rounded-2xl bg-gray-200 sm:h-96" />)}</div>}
          {posts && !shown.length && <p className="py-16 text-center text-gray-600">No articles yet. Please check back soon.</p>}
          {failed && (
            <p role="alert" className="py-10 text-center text-gray-700">We could not load the articles.{' '}
              <button type="button" onClick={() => load(posts?.length || 0)} className="inline-flex items-center gap-1.5 font-semibold text-emerald-700 underline"><RefreshCw className="h-4 w-4" /> Try again</button></p>
          )}
          {more && !failed && <p className="mt-12 text-center"><button type="button" disabled={busy} onClick={() => load(posts.length)} className="rounded-full border border-gray-300 px-6 py-3 text-sm font-semibold text-gray-800 hover:border-gray-500 disabled:opacity-60">{busy ? 'Loading…' : 'Show more articles'}</button></p>}
        </div>
      </div>
    </main>
  );
};

export default BlogListPage;

// A post in a list: a row with a small photo on phones, a block from tablets up.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye } from 'lucide-react';
import { postDate, viewsText } from './blogFormat';

export default function BlogCard({ post, eager = false }) {
  const [broken, setBroken] = useState(false);
  const image = !broken && post.cover_image_url;
  const views = viewsText(post.view_count);
  return (
    <Link to={`/blog/${post.slug}`} className="group flex h-full gap-4 rounded-2xl border border-gray-200 bg-white p-3 transition-shadow hover:shadow-lg sm:flex-col sm:gap-0 sm:overflow-hidden sm:p-0">
      <div className="h-28 w-28 flex-shrink-0 overflow-hidden rounded-xl bg-emerald-800 sm:aspect-[16/10] sm:h-auto sm:w-full sm:rounded-none">
        {image
          ? <img src={image} alt="" onError={() => setBroken(true)} loading={eager ? 'eager' : 'lazy'} className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none" />
          : <span className="flex h-full items-end p-3 font-bold leading-tight text-white sm:p-5 sm:text-xl">{post.category || 'UmrahMarket'}</span>}
      </div>
      <div className="flex min-w-0 flex-1 flex-col sm:p-5">
        {post.category && <p className="text-xs font-semibold text-emerald-700 sm:text-sm">{post.category}</p>}
        <h2 className="mt-1 line-clamp-3 font-bold leading-snug tracking-tight text-gray-900 group-hover:text-emerald-800 sm:text-xl">{post.title}</h2>
        {post.excerpt && <p className="mt-2 hidden text-gray-600 sm:line-clamp-2">{post.excerpt}</p>}
        <p className="mt-auto flex flex-wrap gap-x-3 pt-2 text-xs text-gray-600 sm:pt-4 sm:text-sm">
          <span>{postDate(post.published_at)}</span>
          {post.reading_minutes && <span className="hidden sm:inline">{post.reading_minutes} min read</span>}
          {views && <span className="inline-flex items-center gap-1"><Eye className="h-3.5 w-3.5" aria-hidden="true" /> {views}</span>}
        </p>
      </div>
    </Link>
  );
}

// A post in a list. `big` is the first story on /blog.
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { postDate } from './blogFormat';

export default function BlogCard({ post, big = false }) {
  const [broken, setBroken] = useState(false);
  const image = !broken && post.cover_image_url;
  const meta = [postDate(post.published_at), post.reading_minutes && `${post.reading_minutes} min read`].filter(Boolean).join(' · ');
  return (
    <Link to={`/blog/${post.slug}`} className={`group block ${big ? 'grid items-center gap-6 lg:grid-cols-[3fr_2fr] lg:gap-10' : ''}`}>
      <div className={`overflow-hidden rounded-2xl bg-emerald-800 aspect-[16/10]`}>
        {image
          ? <img src={image} alt="" onError={() => setBroken(true)} loading={big ? 'eager' : 'lazy'} className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03] motion-reduce:transition-none" />
          : <span className="flex h-full items-end p-5 text-xl font-bold leading-tight text-white">{post.category || 'UmrahMarket'}</span>}
      </div>
      <div className={big ? '' : 'mt-4'}>
        {post.category && <p className="text-sm font-semibold text-emerald-700">{post.category}</p>}
        <h2 className={`mt-1.5 text-balance font-bold leading-tight tracking-tight text-gray-900 group-hover:text-emerald-800 ${big ? 'text-2xl sm:text-3xl lg:text-4xl' : 'text-xl'}`}>{post.title}</h2>
        {post.excerpt && <p className={`mt-2.5 text-gray-600 ${big ? 'line-clamp-4 text-lg leading-snug' : 'line-clamp-2'}`}>{post.excerpt}</p>}
        <p className="mt-3 text-sm text-gray-500">{big && post.author_name ? `${post.author_name} · ` : ''}{meta}</p>
      </div>
    </Link>
  );
}

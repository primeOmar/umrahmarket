// One blog post: the top of the article in the chosen layout, then the text.
// The public page and the editor's preview both draw this, so they always match.
import React, { useMemo } from 'react';
import BlogContent from './BlogContent';
import { headingsOf, layoutOf, postDate, readingMinutes, tidy, viewsText } from './blogFormat';

function Byline({ post, minutes, light }) {
  const name = post.author_name || 'UmrahMarket Team';
  return (
    <div className="flex items-center gap-3 font-sans text-sm">
      {post.author_avatar_url
        ? <img src={post.author_avatar_url} alt="" className="h-11 w-11 rounded-full object-cover" />
        : <span aria-hidden="true" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-emerald-700 font-bold text-white">{name.charAt(0).toUpperCase()}</span>}
      <div>
        <p className={`font-semibold ${light ? 'text-white' : 'text-gray-900'}`}>{name}</p>
        <p className={light ? 'text-white/85' : 'text-gray-500'}>{[postDate(post.published_at), `${minutes} min read`, viewsText(post.view_count)].filter(Boolean).join(' · ')}</p>
      </div>
    </div>
  );
}

function Cover({ post, className }) {
  if (post.cover_video_url) return <video src={post.cover_video_url} poster={post.cover_image_url || undefined} controls playsInline className={`bg-black ${className}`} />;
  if (post.cover_image_url) return <img src={post.cover_image_url} alt="" fetchPriority="high" className={`bg-gray-100 ${className}`} />;
  return null;
}

const Category = ({ post, light }) => <p className={`font-sans text-sm font-semibold ${light ? 'text-white' : 'text-emerald-700'}`}>{post.category}</p>;
const Title = ({ post, className }) => <h1 className={`mt-3 text-balance font-sans font-extrabold leading-[1.1] tracking-tight ${className}`}>{post.title || 'Your title'}</h1>;
const Subtitle = ({ post, className }) => (post.excerpt?.trim() ? <p className={`mt-4 text-pretty font-sans text-lg leading-snug @2xl:text-xl ${className}`}>{post.excerpt}</p> : null);

function Top({ post, layout, minutes }) {
  const media = post.cover_video_url || post.cover_image_url;
  // Words on a video would hide its controls, so those posts use the classic top.
  if (layout === 'cover' && post.cover_image_url && !post.cover_video_url) {
    return (
      <header className="relative flex min-h-[30rem] items-end overflow-hidden bg-gray-900 @3xl:min-h-[38rem]">
        <Cover post={post} className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/55 to-black/10" />
        <div className="relative mx-auto w-full max-w-4xl px-5 pb-10 pt-40 @3xl:pb-14">
          <Category post={post} light />
          <Title post={post} className="text-3xl text-white @2xl:text-5xl" />
          <Subtitle post={post} className="max-w-2xl text-white/90" />
          <div className="mt-7"><Byline post={post} minutes={minutes} light /></div>
        </div>
      </header>
    );
  }
  if (layout === 'magazine' && media) {
    return (
      <header className="bg-emerald-50">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-8 @3xl:grid-cols-2 @3xl:gap-12 @3xl:py-14">
          <Cover post={post} className="mx-auto max-h-[34rem] w-auto max-w-full rounded-2xl @3xl:order-2" />
          <div>
            <Category post={post} />
            <Title post={post} className="text-3xl text-gray-900 @2xl:text-[2.75rem]" />
            <Subtitle post={post} className="text-gray-700" />
            <div className="mt-7"><Byline post={post} minutes={minutes} /></div>
          </div>
        </div>
      </header>
    );
  }
  return (
    <header>
      <div className="mx-auto max-w-[44rem] px-5 pt-8 @3xl:pt-12">
        <Category post={post} />
        <Title post={post} className="text-3xl text-gray-900 @2xl:text-[2.75rem]" />
        <Subtitle post={post} className="text-gray-600" />
        <div className="mt-6 border-t border-gray-200 pt-5"><Byline post={post} minutes={minutes} /></div>
      </div>
      {media && (
        <div className={`mt-8 ${layout === 'photo' ? '' : 'mx-auto max-w-5xl @5xl:px-5'}`}>
          {/* Classic shows the whole picture, so posters are never cut. */}
          <Cover post={post} className={layout === 'photo' ? 'max-h-[85vh] w-full object-cover' : 'mx-auto max-h-[44rem] w-auto max-w-full @3xl:rounded-2xl'} />
        </div>
      )}
    </header>
  );
}

export default function BlogArticle({ post }) {
  const layout = layoutOf(post);
  const markdown = useMemo(() => tidy(post.content, post), [post]);
  const headings = headingsOf(markdown);
  return (
    <div className="@container overflow-x-clip bg-white">
      <article>
        <Top post={post} layout={layout} minutes={readingMinutes(markdown)} />
        <div className={`mx-auto max-w-[44rem] px-5 pb-6 pt-6 font-[Charter,'Bitstream_Charter',Georgia,serif] text-[1.15rem] leading-[1.75] text-gray-800 @2xl:text-[1.25rem] ${layout === 'magazine' ? '[&>p:first-of-type]:first-letter:float-left [&>p:first-of-type]:first-letter:mr-3 [&>p:first-of-type]:first-letter:mt-1 [&>p:first-of-type]:first-letter:text-7xl [&>p:first-of-type]:first-letter:font-bold [&>p:first-of-type]:first-letter:leading-[0.8] [&>p:first-of-type]:first-letter:text-emerald-700' : ''}`}>
          {headings.length > 2 && (
            <details className="group my-4 rounded-xl border border-gray-200 bg-gray-50 px-5 py-3.5 font-sans text-base leading-normal">
              <summary className="cursor-pointer font-semibold text-gray-900">In this article</summary>
              <ol className="mt-3 list-decimal space-y-2 pl-5 marker:text-gray-500">
                {headings.map((h, i) => <li key={i}><a href={`#${h.id}`} className="text-emerald-800 hover:underline">{h.text}</a></li>)}
              </ol>
            </details>
          )}
          <BlogContent markdown={markdown} layout={layout} />
          <div className="clear-both" />
        </div>
      </article>
    </div>
  );
}

// /privacy-policy, /terms and /cookie-policy. Text: legalText.js
import React from 'react';
import { Link } from 'react-router-dom';
import ReactMarkdown from 'react-markdown';
import Seo from '../components/Seo';
import { LEGAL_PAGES, LEGAL_UPDATED } from './legalText';

const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const components = {
  h2: ({ children }) => <h2 id={slug(children)} className="mt-9 mb-2 scroll-mt-24 text-lg font-bold text-gray-900 sm:text-xl">{children}</h2>,
  p: ({ children }) => <p className="my-3">{children}</p>,
  ul: ({ children }) => <ul className="my-3 list-disc space-y-2 pl-5 marker:text-emerald-600">{children}</ul>,
  a: ({ href, children }) => (href.startsWith('/')
    ? <Link to={href} className="font-medium text-emerald-700 underline">{children}</Link>
    : <a href={href} className="break-words font-medium text-emerald-700 underline">{children}</a>),
};

export default function LegalPage({ page }) {
  const headings = [...page.text.matchAll(/^## (.+)$/gm)].map((m) => m[1]);
  return (
    <main className="bg-white">
      <Seo title={`${page.title} | UmrahMarket`} description={page.description} canonical={`https://www.umrahmarket.net${page.path}`} />
      <article className="mx-auto max-w-3xl px-4 py-10 text-[15px] leading-relaxed text-gray-700 sm:py-14">
        <h1 className="text-2xl font-bold text-gray-900 sm:text-3xl">{page.title}</h1>
        <p className="mt-1 text-sm text-gray-500">Last updated {LEGAL_UPDATED}</p>
        <nav aria-label="On this page" className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-4">
          <ul className="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            {headings.map((h) => <li key={h}><a href={`#${slug(h)}`} className="text-emerald-700 hover:underline">{h}</a></li>)}
          </ul>
        </nav>
        <ReactMarkdown components={components}>{page.text}</ReactMarkdown>
        <p className="mt-10 flex flex-wrap gap-x-5 gap-y-2 border-t border-gray-200 pt-5 text-sm">
          {LEGAL_PAGES.filter((p) => p !== page).map((p) => <Link key={p.path} to={p.path} className="font-medium text-emerald-700 hover:underline">{p.title}</Link>)}
        </p>
      </article>
    </main>
  );
}

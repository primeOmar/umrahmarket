// FaqPage.jsx — route: /faq
// Every active FAQ from Superadmin → FAQs, searchable, one expandable
// answer per question. Server-rendered (pages/+data.js loads the list and
// pages/+Head.jsx adds the FAQPage structured data), so search engines and
// AI assistants read the real answers in the first HTML response.
//
// Each question has a stable anchor (/faq#how-much-does-...) so an answer
// can be linked directly; opening such a link expands that answer.
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown, Search, X, MessageCircle, Mail, BookOpen, HelpCircle, Link2, Check,
} from 'lucide-react';
import Seo from './Seo';
import { usePublicFaqs, faqAnchor, FAQ_PAGE_TITLE, FAQ_PAGE_DESCRIPTION } from '../faq/publicFaqs';
import { scoreFaq, MIN_SCORE } from '../publicchat/faqMatch';

const SITE_ORIGIN = 'https://www.umrahmarket.net';
const SUPPORT_EMAIL = 'support@umrahmarket.net';

const norm = (t) => String(t || '').toLowerCase().replace(/[’']/g, '').replace(/\s+/g, ' ').trim();

// Keyword matches from the dashboard (phrases / strong keywords) rank first,
// then any FAQ whose question or answer contains every word typed.
function searchFaqs(faqs, query) {
  const q = norm(query);
  if (q.length < 2) return faqs;
  const words = q.split(' ').filter((w) => w.length > 1);
  return faqs
    .map((faq, i) => {
      const hay = norm(`${faq.question} ${faq.answer}`);
      const textHit = words.length > 0 && words.every((w) => hay.includes(w));
      const kw = scoreFaq(faq, query);
      const inQuestion = words.length > 0 && words.every((w) => norm(faq.question).includes(w));
      const score = (kw >= MIN_SCORE ? kw * 10 : 0) + (inQuestion ? 5 : 0) + (textHit ? 1 : 0);
      return { faq, i, score };
    })
    .filter((m) => m.score > 0)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .map((m) => m.faq);
}

function openChat() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent('umrahmarket:open-chat'));
}

function FaqItem({ faq, anchor, defaultOpen }) {
  const [copied, setCopied] = useState(false);
  const copyLink = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const url = `${window.location.origin}/faq#${anchor}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      window.location.hash = anchor;
    }
  };
  return (
    <details id={anchor} open={defaultOpen || undefined}
      className="group scroll-mt-28 rounded-2xl border border-gray-100 bg-white shadow-sm transition-shadow open:shadow-md">
      <summary className="flex cursor-pointer list-none items-start justify-between gap-3 p-4 sm:p-5 [&::-webkit-details-marker]:hidden">
        <h2 className="min-w-0 break-words text-sm font-semibold leading-snug text-gray-900 sm:text-base">{faq.question}</h2>
        <ChevronDown className="mt-0.5 h-5 w-5 flex-shrink-0 text-emerald-600 transition-transform duration-200 group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="border-t border-gray-100 px-4 pb-4 pt-3 sm:px-5 sm:pb-5">
        <p className="whitespace-pre-line break-words text-sm leading-relaxed text-gray-600 sm:text-[15px]">{faq.answer}</p>
        <button type="button" onClick={copyLink}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-gray-400 transition hover:bg-gray-50 hover:text-emerald-700">
          {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Link2 className="h-3.5 w-3.5" />}
          {copied ? 'Link copied' : 'Copy link to this answer'}
        </button>
      </div>
    </details>
  );
}

export default function FaqPage({ initialFaqs = null }) {
  const { faqs, loading } = usePublicFaqs(initialFaqs);
  const [query, setQuery] = useState('');
  const [hash, setHash] = useState('');

  // Open (and scroll to) the answer named in the URL hash.
  useEffect(() => {
    const read = () => setHash(decodeURIComponent(window.location.hash.replace(/^#/, '')));
    read();
    window.addEventListener('hashchange', read);
    return () => window.removeEventListener('hashchange', read);
  }, []);
  useEffect(() => {
    if (!hash || !faqs) return;
    const el = document.getElementById(hash);
    if (el) {
      el.open = true;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [hash, faqs]);

  const list = useMemo(() => faqs || [], [faqs]);
  const withAnchors = useMemo(() => {
    const seen = new Map();
    return list.map((f) => {
      const base = faqAnchor(f.question);
      const n = (seen.get(base) || 0) + 1;
      seen.set(base, n);
      return { faq: f, anchor: n > 1 ? `${base}-${n}` : base };
    });
  }, [list]);

  const searching = norm(query).length >= 2;
  const results = useMemo(() => {
    if (!searching) return withAnchors;
    const byFaq = new Map(withAnchors.map((w) => [w.faq, w]));
    return searchFaqs(list, query).map((f) => byFaq.get(f)).filter(Boolean);
  }, [searching, list, query, withAnchors]);

  return (
    <div className="min-h-screen bg-gray-50">
      <Seo title={FAQ_PAGE_TITLE} description={FAQ_PAGE_DESCRIPTION} canonical={`${SITE_ORIGIN}/faq`} />

      {/* ── Hero + search ── */}
      <section className="relative overflow-hidden bg-gradient-to-br from-emerald-700 via-emerald-700 to-teal-800">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-amber-300/10" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-20 -left-16 h-64 w-64 rounded-full bg-white/5" aria-hidden="true" />
        <div className="container relative mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
          <nav aria-label="Breadcrumb" className="mb-4 text-xs text-emerald-100/80">
            <Link to="/" className="hover:text-white">Home</Link>
            <span className="mx-1.5">/</span>
            <span className="text-white">FAQs</span>
          </nav>
          <p className="mb-2 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-amber-200">
            <HelpCircle className="h-3.5 w-3.5" /> Help centre
          </p>
          <h1 className="text-2xl font-bold leading-tight text-white sm:text-4xl">Frequently asked questions</h1>
          <p className="mt-2 max-w-2xl text-sm text-emerald-50/90 sm:text-base">
            Umrah and Hajj from Kenya: prices, paying by M-Pesa or bit by bit, choosing a licensed agent and travel requirements.
          </p>

          <div className="relative mt-6">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={200}
              placeholder="Search, e.g. “pay with M-Pesa” or “how much”"
              aria-label="Search the FAQs"
              className="w-full rounded-2xl border-0 bg-white py-3.5 pl-12 pr-12 text-sm text-gray-900 shadow-lg placeholder:text-gray-400 focus:outline-none focus:ring-4 focus:ring-amber-300/60 sm:text-base"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600">
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* ── Questions ── */}
      <section className="container mx-auto max-w-3xl px-4 py-8 sm:px-6 sm:py-12">
        {loading && !faqs ? (
          <div className="space-y-3" aria-busy="true" aria-label="Loading questions">
            {[0, 1, 2, 3, 4].map((i) => <div key={i} className="h-16 animate-pulse rounded-2xl bg-white shadow-sm" />)}
          </div>
        ) : (
          <>
            <p className="mb-4 text-sm text-gray-500" aria-live="polite">
              {searching
                ? (results.length ? `${results.length} answer${results.length === 1 ? '' : 's'} for “${query.trim()}”` : '')
                : `${list.length} questions`}
            </p>

            {results.length > 0 ? (
              <div className="space-y-3">
                {results.map(({ faq, anchor }, idx) => (
                  // Re-mount on a new search so the best match opens.
                  <FaqItem key={`${anchor}-${searching ? query : ''}`} faq={faq} anchor={anchor}
                    defaultOpen={searching && idx === 0} />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-10 text-center">
                <p className="font-semibold text-gray-900">No answer matches “{query.trim()}”</p>
                <p className="mt-1 text-sm text-gray-500">Try other words, or ask our team. We usually reply within minutes.</p>
                <button type="button" onClick={openChat}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">
                  <MessageCircle className="h-4 w-4" /> Ask in chat
                </button>
              </div>
            )}
          </>
        )}

        {/* ── Still need help ── */}
        <div className="mt-10 rounded-3xl bg-gradient-to-br from-emerald-50 to-teal-50 p-6 ring-1 ring-emerald-100 sm:p-8">
          <h2 className="text-lg font-bold text-gray-900 sm:text-xl">Still have a question?</h2>
          <p className="mt-1 text-sm text-gray-600">Our team is happy to help you plan your Umrah or Hajj.</p>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
            <button type="button" onClick={openChat}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-emerald-700">
              <MessageCircle className="h-4 w-4" /> Chat with us
            </button>
            <a href={`mailto:${SUPPORT_EMAIL}`}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50">
              <Mail className="h-4 w-4" /> Email us
            </a>
            <Link to="/guidance"
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50">
              <BookOpen className="h-4 w-4" /> Umrah guide
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}

// "Quick answers" at the top of the chat widget: the active FAQs from
// Superadmin → FAQs. Visitors can tap a common question or type their own;
// the best-matching answers show instantly, without waiting for a person.
// If the FAQs can't load, nothing is shown and the chat works as before.
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, Search, Sparkles } from 'lucide-react';
import { resolveApiOrigin } from '../utils/apiBase';
import { matchFaqs } from './faqMatch';

const FAQ_URL = `${resolveApiOrigin('http://localhost:5000')}/api/faqs`;
const TOP_COUNT = 4;

let cache = null; // per page load: { at, faqs }
const CACHE_MS = 5 * 60_000;

async function loadFaqs() {
  if (cache && Date.now() - cache.at < CACHE_MS) return cache.faqs;
  const res = await fetch(FAQ_URL, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const body = await res.json();
  const faqs = Array.isArray(body?.data) ? body.data.filter((f) => f?.question && f?.answer) : [];
  cache = { at: Date.now(), faqs };
  return faqs;
}

function FaqItem({ faq, open, onToggle }) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white">
      <button type="button" onClick={onToggle} aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-gray-800 hover:bg-gray-50">
        <span>{faq.question}</span>
        <ChevronDown className={`h-3.5 w-3.5 flex-shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && <p className="whitespace-pre-line border-t border-gray-100 px-3 py-2 text-xs leading-relaxed text-gray-600">{faq.answer}</p>}
    </div>
  );
}

export default function FaqQuickAnswers() {
  const [faqs, setFaqs] = useState([]);
  const [query, setQuery] = useState('');
  const [openId, setOpenId] = useState(null);

  useEffect(() => {
    let live = true;
    loadFaqs().then((f) => { if (live) setFaqs(f); }).catch(() => { /* chat still works */ });
    return () => { live = false; };
  }, []);

  const searching = query.trim().length >= 2;
  const matches = useMemo(() => (searching ? matchFaqs(faqs, query) : []), [faqs, query, searching]);
  const shown = searching ? matches : faqs.slice(0, TOP_COUNT);

  // Open the best match automatically so the answer is visible at once.
  useEffect(() => { if (searching) setOpenId(matches[0]?.id ?? null); }, [searching, matches]);

  if (!faqs.length) return null;

  return (
    <section aria-label="Quick answers" className="border-b border-gray-100 bg-green-50/40 px-4 py-4">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-green-800">
        <Sparkles className="h-3.5 w-3.5" /> Quick answers
      </p>
      <div className="relative mb-2">
        <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} maxLength={200}
          placeholder="Type your question…" aria-label="Search quick answers"
          className="w-full rounded-lg border border-gray-300 py-2 pl-8 pr-3 text-xs text-black focus:border-green-500 focus:outline-none focus:ring-2 focus:ring-green-500" />
      </div>
      <div className="space-y-1.5">
        {shown.map((f) => (
          <FaqItem key={f.id} faq={f} open={openId === f.id} onToggle={() => setOpenId(openId === f.id ? null : f.id)} />
        ))}
        {searching && matches.length === 0 && (
          <p className="text-xs text-gray-500">No instant answer for that. Start a chat below and our team will reply.</p>
        )}
      </div>
    </section>
  );
}

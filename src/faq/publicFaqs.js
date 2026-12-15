// Public FAQs: the active answers from Superadmin → FAQs (GET /api/faqs).
// One loader, shared by the /faq page, the Guidance page's FAQ section and
// the chat widget's Quick answers, so a page load fetches them at most once.
//
// If the list can't be loaded, or the dashboard has no active FAQs, pages
// fall back to the built-in questions in FaqSection.jsx, so a visitor (or a
// search engine) never sees an empty FAQ page.
import { useEffect, useState } from 'react';
import { resolveApiOrigin } from '../utils/apiBase';
import { FAQS as STATIC_FAQS } from '../components/FaqSection';

const FAQ_URL = () => `${resolveApiOrigin('http://localhost:5000')}/api/faqs`;
const CACHE_MS = 5 * 60_000;

// /faq page meta (also used server-side by pages/+Head.jsx).
export const FAQ_PAGE_TITLE = 'Umrah & Hajj FAQs: Prices, Payments and Agents | UmrahMarket';
export const FAQ_PAGE_DESCRIPTION = 'Answers to the questions pilgrims in Kenya ask most about Umrah and Hajj: package prices, paying by M-Pesa or in instalments, choosing a licensed agent, and travel requirements.';

let cache = null;    // { at, faqs }
let inflight = null; // one request at a time

export const FALLBACK_FAQS = STATIC_FAQS.map((f, i) => ({ id: `static-${i + 1}`, question: f.q, answer: f.a }));

/** Keep only well-formed entries; the API shape is { id, question, answer, ... }. */
export const cleanFaqList = (list) => (Array.isArray(list)
  ? list.filter((f) => f && typeof f.question === 'string' && typeof f.answer === 'string' && f.question.trim() && f.answer.trim())
    .map((f) => ({ id: String(f.id ?? f.question), question: f.question.trim(), answer: f.answer.trim(), ...pickTerms(f) }))
  : []);

const pickTerms = (f) => ({
  strongKeywords: Array.isArray(f.strongKeywords) ? f.strongKeywords : [],
  keywords: Array.isArray(f.keywords) ? f.keywords : [],
  phrases: Array.isArray(f.phrases) ? f.phrases : [],
});

/** Fetch the active FAQs (cached 5 min). Resolves to [] when there are none. */
export function loadPublicFaqs() {
  if (cache && Date.now() - cache.at < CACHE_MS) return Promise.resolve(cache.faqs);
  if (inflight) return inflight;
  inflight = fetch(FAQ_URL(), { headers: { Accept: 'application/json' } })
    .then((res) => {
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    })
    .then((body) => {
      const faqs = cleanFaqList(body?.data);
      cache = { at: Date.now(), faqs };
      return faqs;
    })
    .finally(() => { inflight = null; });
  return inflight;
}

/** Seed the cache with server-rendered FAQs so the client doesn't refetch. */
export function primeFaqCache(faqs) {
  if (Array.isArray(faqs) && faqs.length && !cache) cache = { at: Date.now(), faqs };
}

/**
 * For pages. `initial` is the server-rendered list (pages/+data.js), already
 * falling back to the built-in FAQs if the API failed.
 * Returns { faqs, loading, fromFallback }.
 */
export function usePublicFaqs(initial = null) {
  const seeded = Array.isArray(initial) && initial.length ? initial : null;
  const [state, setState] = useState(() => ({
    faqs: seeded,
    loading: !seeded,
    fromFallback: !!seeded && seeded.every((f) => String(f.id).startsWith('static-')),
  }));

  useEffect(() => {
    if (seeded && !state.fromFallback) { primeFaqCache(seeded); return undefined; }
    let live = true;
    loadPublicFaqs()
      .then((faqs) => {
        if (!live) return;
        setState(faqs.length
          ? { faqs, loading: false, fromFallback: false }
          : { faqs: FALLBACK_FAQS, loading: false, fromFallback: true });
      })
      .catch(() => { if (live) setState((s) => ({ faqs: s.faqs || FALLBACK_FAQS, loading: false, fromFallback: !s.faqs || s.fromFallback })); });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return state;
}

/** Anchor id for a question, e.g. "how-much-does-umrah-cost". */
export const faqAnchor = (question = '') => String(question)
  .toLowerCase()
  .normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '')
  .slice(0, 80) || 'faq';

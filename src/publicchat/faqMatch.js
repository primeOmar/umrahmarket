// Scores a visitor's question against the chat FAQs (Superadmin → FAQs).
// Points, as described in the FAQs editor:
//   phrase found        3 each   (most specific)
//   strong keyword      2 each   (one alone is enough to show the answer)
//   keyword             1 each   (needs another hit)
// An FAQ is shown when it scores at least MIN_SCORE.
export const MIN_SCORE = 2;

const normalise = (text) => ` ${String(text || '')
  .toLowerCase()
  .replace(/[’']/g, '')
  .replace(/[^a-z0-9؀-ۿ-]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()} `;

// Whole-word / whole-phrase containment on the padded, normalised text.
const has = (haystack, term) => {
  const t = normalise(term).trim();
  return t ? haystack.includes(` ${t} `) : false;
};

export function scoreFaq(faq, query) {
  const text = normalise(query);
  let score = 0;
  for (const p of faq.phrases || []) if (has(text, p)) score += 3;
  for (const k of faq.strongKeywords || []) if (has(text, k)) score += 2;
  for (const k of faq.keywords || []) if (has(text, k)) score += 1;
  return score;
}

/** Best matches first (ties keep the admin's order), at most `limit`. */
export function matchFaqs(faqs, query, limit = 3) {
  if (normalise(query).trim().length < 2) return [];
  return (faqs || [])
    .map((faq, i) => ({ faq, i, score: scoreFaq(faq, query) }))
    .filter((m) => m.score >= MIN_SCORE)
    .sort((a, b) => b.score - a.score || a.i - b.i)
    .slice(0, limit)
    .map((m) => m.faq);
}

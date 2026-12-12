// Standard deduction on every booking, whatever way the pilgrim pays
// (M-Pesa, card, Paystack, PesaPal, pay in bits, Lipa Mdogo Mdogo).
// Agent receives exactly price − 6%; provider and transfer costs come out of
// the 6%. Mirrors secure-auth-backend services/payments/agentCutPolicy.js:
// change both together.
export const AGENT_CUT_PCT = 6;
export const INTL_CARD_SURCHARGE_PCT = 1.3;
export const AGENT_CUT_BREAKDOWN = Object.freeze([
  { key: 'processing', label: 'Payment processing', why: 'M-Pesa, card and transfer costs', pct: 2.9 },
  { key: 'marketing', label: 'Marketing', why: 'promoting your packages to pilgrims', pct: 1.6 },
  { key: 'platform', label: 'Platform & system maintenance', why: 'hosting, security, support and updates', pct: 1.5 },
]);

const round2 = (n) => Math.round(Number(n) * 100) / 100;

/** { amount, cut, share, lines } for a price in any currency. */
export function agentCutFor(price) {
  const amount = round2(Number(price) || 0);
  const cut = round2((amount * AGENT_CUT_PCT) / 100);
  const lines = AGENT_CUT_BREAKDOWN.map((l) => ({ ...l, amount: round2((amount * l.pct) / 100) }));
  const drift = round2(cut - lines.reduce((s, l) => s + l.amount, 0));
  if (drift) lines[lines.length - 1].amount = round2(lines[lines.length - 1].amount + drift);
  return { amount, cut, share: round2(amount - cut), lines };
}

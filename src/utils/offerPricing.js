// What a custom package offer costs for everyone in the client's request.
// Used by the agent's offer form, the client's offer card and the superadmin.
const TIERS = [
  ['adults', 'adult_price', 'Adult', 'Adults'],
  ['children', 'child_price', 'Child (2-11)', 'Children (2-11)'],
  ['infants', 'infant_price', 'Infant (under 2)', 'Infants (under 2)'],
];

const num = (v) => (v === '' || v == null || !Number.isFinite(Number(v)) ? null : Number(v));

export const usd = (n) => `$${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;

/**
 * details: the client's request ({ adults, children, infants });
 * offer: { adult_price, child_price, infant_price }; a blank price is null.
 * Returns one row per traveller type that is travelling or has a price, and
 * the total for the group, or null when someone travelling has no price.
 */
export function offerPricing(details = {}, offer = {}) {
  const rows = TIERS.map(([countKey, priceKey, one, many]) => {
    const count = num(details?.[countKey]) || 0;
    const price = num(offer?.[priceKey]);
    return { key: priceKey, count, price, label: count === 1 ? one : many, one, amount: price == null ? null : count * price };
  }).filter((r) => r.count > 0 || r.price != null);
  const going = rows.filter((r) => r.count > 0);
  const travellers = going.reduce((s, r) => s + r.count, 0);
  const total = travellers && going.every((r) => r.price != null) ? going.reduce((s, r) => s + r.amount, 0) : null;
  return { rows, travellers, total };
}

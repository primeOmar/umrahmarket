// Prices by age. Hajj packages usually charge everyone the same.
const KEYS = ['child', 'minor_child', 'infant'];

/** "5,650", "5,367.50" */
export const priceText = (n) => {
  const v = Number(n) || 0;
  return v.toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(v) ? 0 : 2, maximumFractionDigits: 2 });
};

/** True when children and infants pay the adult price. A missing price counts as the adult price, as on the server. */
export const samePriceForAll = (tiers, price) => {
  const adult = Number(tiers?.adult ?? price ?? 0);
  return KEYS.every((k) => tiers?.[k] == null || Number(tiers[k]) === adult);
};

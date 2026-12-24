// "Request a quote": a client whose passport has no price on a package asks its
// agent for one, through their custom request.

// Passports the server knows, most common on this site first.
export const PASSPORT_COUNTRIES = [
  'KE', 'TZ', 'SO', 'UG', 'RW', 'BI', 'ET', 'DJ', 'SS', 'SD', 'CD', 'ZM', 'MW', 'MZ', 'ZA', 'GB', 'AE', 'SA', 'QA', 'OM', 'YE', 'IN', 'PK',
];

const DIAL = { 254: 'KE', 255: 'TZ', 252: 'SO', 256: 'UG', 250: 'RW', 257: 'BI', 251: 'ET', 253: 'DJ', 211: 'SS' };

/** Likely passport from an East African phone number, '' for anything else. */
export function passportFromPhone(phone) {
  const digits = String(phone ?? '').replace(/\D/g, '').replace(/^00/, '');
  return digits.length >= 10 ? DIAL[digits.slice(0, 3)] ?? '' : '';
}

const query = (packageId, passport) => {
  const p = new URLSearchParams({ quote: String(packageId) });
  if (PASSPORT_COUNTRIES.includes(passport)) p.set('passport', passport);
  return p.toString();
};
/** For signed-in clients. */
export const quoteDashboardPath = (packageId, passport) => `/client/dashboard?tab=custom&${query(packageId, passport)}`;
/** For anyone: guests are asked to sign in first. */
export const quotePublicPath = (packageId, passport) => `/custom-package?${query(packageId, passport)}`;

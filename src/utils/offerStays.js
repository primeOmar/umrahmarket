// Hotel stays of a custom offer, in the package form's field names
// (makkah_hotel_name, makkah_check_in_date, …).
export const STAY_LABEL = { makkah: 'Makkah', madinah: 'Madinah', jeddah: 'Jeddah' };
export const MAX_STARS = 5;
// The server stops bookings this many days before departure (utils/packageExpiry.js).
export const BOOKING_CLOSES_DAYS = 3;
const FIELDS = { hotel: 'hotel_name', stars: 'hotel_rating', distance: 'hotel_distance', address: 'hotel_address', check_in: 'check_in_date', check_out: 'check_out_date' };

export const offerCities = (route) => String(route || 'makkah').split('_').filter((c) => STAY_LABEL[c]);
export const isNeeded = (city) => city !== 'jeddah'; // usually only a stop on the way
export const isSkipped = (f, city) => isNeeded(city) && f.unconfirmed_hotels.includes(city);
export const nightsBetween = (a, b) => (a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 86400000) : 0);

/** Saved offer (and what the client asked for) → form fields. */
export function staysToForm(o = {}, asked = {}) {
  const f = { unconfirmed_hotels: o.unconfirmed_hotels ?? [], hotel_note: o.hotel_note ?? '' };
  for (const city of Object.keys(STAY_LABEL)) {
    for (const [k, name] of Object.entries(FIELDS)) f[`${city}_${name}`] = o[`${city}_${k}`] ?? '';
    f[`${city}_hotel_rating`] ||= asked[`${city}_stars`] ?? '';
  }
  // Offers sent before stays existed only have trip dates.
  const cities = offerCities(o.route ?? asked.route ?? 'makkah_madinah');
  const last = cities.includes('madinah') ? 'madinah' : 'makkah';
  if (!cities.some((c) => f[`${c}_check_in_date`])) {
    f.makkah_check_in_date = o.departure_date ?? '';
    f[`${last}_check_out_date`] = o.return_date ?? '';
  }
  return f;
}

/** Form fields → what the server stores. Cities off the route are left out. */
export function staysToOffer(f) {
  const out = {};
  const skipped = offerCities(f.route).filter((c) => isSkipped(f, c));
  for (const city of offerCities(f.route)) {
    for (const [k, name] of Object.entries(FIELDS)) {
      if (skipped.includes(city) && ['hotel', 'distance', 'address'].includes(k)) continue;
      out[`${city}_${k}`] = f[`${city}_${name}`] || undefined;
    }
  }
  if (skipped.length) Object.assign(out, { unconfirmed_hotels: skipped, hotel_note: f.hotel_note.trim() });
  return out;
}

const stays = (f) => offerCities(f.route)
  .map((c) => ({ city: c, from: f[`${c}_check_in_date`], to: f[`${c}_check_out_date`] }))
  .filter((s) => nightsBetween(s.from, s.to) > 0).sort((a, b) => (a.from < b.from ? -1 : 1));

export function tripDates(f) {
  const s = stays(f);
  const from = s[0]?.from ?? '';
  const to = s.map((x) => x.to).sort().at(-1) ?? '';
  return { from, to, nights: nightsBetween(from, to) };
}

/**
 * hotels: cities with neither a hotel (name and stars) nor "not confirmed";
 * dates: needed cities without a full stay; clash / gap: problems in the dates.
 */
export function stayIssues(f) {
  const needed = offerCities(f.route).filter(isNeeded);
  const s = stays(f);
  let clash = null;
  let gap = 0;
  s.forEach((x, i) => {
    if (!i) return;
    const n = nightsBetween(s[i - 1].to, x.from);
    if (n < 0) clash = `The ${STAY_LABEL[s[i - 1].city]} and ${STAY_LABEL[x.city]} stays overlap. Check the dates.`;
    else gap += n;
  });
  const skipped = needed.filter((c) => isSkipped(f, c));
  return {
    hotels: needed.filter((c) => !skipped.includes(c) && !(f[`${c}_hotel_name`].trim() && Number(f[`${c}_hotel_rating`]) > 0)).map((c) => STAY_LABEL[c]),
    dates: needed.filter((c) => !s.some((x) => x.city === c)).map((c) => STAY_LABEL[c]),
    skipped: skipped.length > 0,
    noReason: skipped.length > 0 && f.hotel_note.trim().length < 5,
    clash, gap,
    soon: s.length > 0 && Date.parse(s[0].from) <= Date.now() + BOOKING_CLOSES_DAYS * 86400000,
  };
}

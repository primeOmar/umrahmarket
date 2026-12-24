// Hotels and stays for a custom offer: the same hotel blocks and date picker as
// the package form, plus "not confirmed yet", which asks for a reason that the
// client will read.
import React from 'react';
import { AlertTriangle, Building2, MapPin } from 'lucide-react';
import { DateRangePicker, Field, HotelBlock, Stars, TextareaEl } from '../creation/Packageformcomponents';
import { BOOKING_CLOSES_DAYS, MAX_STARS, STAY_LABEL, isNeeded, isSkipped, nightsBetween, offerCities, stayIssues, tripDates } from '../../../../utils/offerStays';

const REASONS = [
  "Hotel rates for these dates are not out yet.",
  "I'm choosing between hotels of the same standard and will confirm soon.",
  "The hotel is confirmed once the group size is final.",
];

export default function OfferStays({ f, change }) {
  const cities = offerCities(f.route);
  const { from, to, nights } = tripDates(f);
  const issues = stayIssues(f);
  const skipped = cities.filter((c) => isSkipped(f, c));

  const set = (key, value) => {
    const patch = { [key]: key.endsWith('_hotel_rating') && value !== '' ? Math.min(MAX_STARS, Number(value)) : value };
    // The next city's stay starts the day this one ends, until the agent changes it.
    const city = cities.find((c) => key === `${c}_check_out_date`);
    const next = city && cities[cities.indexOf(city) + 1];
    if (next && value) {
      const start = f[`${next}_check_in_date`];
      if (!start || start === f[key]) {
        patch[`${next}_check_in_date`] = value;
        if (f[`${next}_check_out_date`] && f[`${next}_check_out_date`] <= value) patch[`${next}_check_out_date`] = '';
      }
    }
    change(patch);
  };
  const skip = (city, on) => change({
    unconfirmed_hotels: on ? [...f.unconfirmed_hotels, city] : f.unconfirmed_hotels.filter((c) => c !== city),
  });

  return (
    <div className="space-y-3">
      <p className="text-xs text-gray-500">Pick the check-in and check-out for each city. The trip dates and nights are worked out from them.</p>
      {cities.map((city) => {
        const label = STAY_LABEL[city];
        const icon = city === 'makkah' ? <MapPin className="h-4 w-4" style={{ color: '#C9A84C' }} /> : <Building2 className="h-4 w-4" style={{ color: '#C9A84C' }} />;
        const off = isSkipped(f, city);
        const n = nightsBetween(f[`${city}_check_in_date`], f[`${city}_check_out_date`]);
        return (
          <div key={city} className="space-y-2">
            {off ? (
              <div className="rounded-2xl p-5 space-y-4" style={{ background: '#FFFBEB', border: '1px solid #FDE68A' }}>
                <div className="flex items-center gap-2">{icon}
                  <h3 className="font-bold text-sm" style={{ color: '#0D3D2B' }}>{label} hotel: to be confirmed</h3></div>
                <Field label="Star level you will provide" hint="optional">
                  <Stars value={f[`${city}_hotel_rating`]} onChange={(v) => set(`${city}_hotel_rating`, v)} />
                </Field>
                <DateRangePicker checkIn={f[`${city}_check_in_date`]} checkOut={f[`${city}_check_out_date`]}
                  onChangeCheckIn={(v) => set(`${city}_check_in_date`, v)} onChangeCheckOut={(v) => set(`${city}_check_out_date`, v)} />
                {n > 0 && <p className="text-xs font-semibold" style={{ color: '#C9A84C' }}>🌙 {n} nights in {label}</p>}
              </div>
            ) : <HotelBlock city={city} label={label} icon={icon} formData={f} set={set} required={isNeeded(city)} />}
            {isNeeded(city) && (
              <label className="flex items-center gap-2 text-xs text-gray-700 cursor-pointer">
                <input type="checkbox" className="h-4 w-4" checked={off} onChange={(e) => skip(city, e.target.checked)} />
                I can't name the {label} hotel yet
              </label>
            )}
          </div>
        );
      })}

      {skipped.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 space-y-2">
          <p className="text-sm font-semibold text-amber-900">Tell the client why the hotel is not confirmed</p>
          <p className="text-xs text-amber-800">They see this before booking. Naming the hotel gives them more confidence to book, so add it whenever you can.</p>
          <div className="flex flex-wrap gap-2">
            {REASONS.map((r) => (
              <button key={r} type="button" onClick={() => change({ hotel_note: r })}
                className={`rounded-full border px-3 py-1 text-left text-xs ${f.hotel_note === r ? 'border-amber-600 bg-amber-600 text-white' : 'border-amber-300 bg-white text-amber-900 hover:bg-amber-100'}`}>{r}</button>
            ))}
          </div>
          <TextareaEl rows={2} maxLen={300} aria-label="Reason" value={f.hotel_note} onChange={(e) => change({ hotel_note: e.target.value })} placeholder="Or write your own reason…" />
        </div>
      )}

      {from && to && nights > 0 && (
        <div className="flex items-center gap-3 rounded-2xl px-4 py-3" style={{ background: 'rgba(201,168,76,0.08)', border: '1px solid rgba(201,168,76,0.3)' }}>
          <span className="text-lg">🌙</span>
          <div>
            <p className="text-sm font-bold" style={{ color: '#0D3D2B' }}>Total trip: {nights} nights</p>
            <p className="text-xs" style={{ color: '#4a7c5f' }}>
              {cities.map((c) => [c, nightsBetween(f[`${c}_check_in_date`], f[`${c}_check_out_date`])]).filter(([, k]) => k > 0).map(([c, k]) => `${k} in ${STAY_LABEL[c]}`).join(' + ')} · {from} to {to}
            </p>
          </div>
        </div>
      )}
      {issues.clash && <p role="alert" className="flex items-start gap-1.5 text-xs text-red-600"><AlertTriangle className="h-3.5 w-3.5 flex-shrink-0" />{issues.clash}</p>}
      {issues.soon && <p role="alert" className="text-xs text-red-600">The first check-in must be more than {BOOKING_CLOSES_DAYS} days from now, or the client can't book.</p>}
      {issues.gap > 0 && <p className="text-xs text-amber-800">{issues.gap} night{issues.gap === 1 ? ' is' : 's are'} not covered by any hotel. Check the dates.</p>}
    </div>
  );
}

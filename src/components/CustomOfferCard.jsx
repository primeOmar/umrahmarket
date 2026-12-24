// An agent's offer on the client's custom request, shown as a package to book.
// Only the agent's name is shown, never a contact. Every selling point comes
// from the offer itself (a real discount, the client's own budget…).
import React, { useState } from 'react';
import {
  BadgeCheck, Building2, CalendarDays, Check, ChevronRight, CreditCard, FileCheck2, Loader2, MapPin, MessageSquare, Moon, ShieldCheck, Star, Tag, X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { STAY_LABEL, nightsBetween } from '../utils/offerStays';
import { offerPricing, usd } from '../utils/offerPricing';

const DEFAULT_IMAGE = 'https://images.unsplash.com/photo-1523151164408-6540213bd2c8?auto=format&fit=crop&w=800&q=80';
const ROUTE_LABEL = { makkah: 'Makkah', makkah_madinah: 'Makkah & Madinah', makkah_madinah_jeddah: 'Makkah, Madinah & Jeddah' };
const day = (v) => new Date(`${v}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const isOpen = (r, o) => r.status === 'open' && !o.client_decision;
const priceOf = (r, o) => offerPricing(r.details, { ...o.offer, adult_price: o.offer?.adult_price ?? o.price });

/** True when this is the cheapest of several offers the client can still choose from. */
function isLowest(r, o) {
  const totals = r.responses.filter((x) => isOpen(r, x)).map((x) => priceOf(r, x).total);
  const mine = priceOf(r, o).total;
  return mine != null && totals.length > 1 && totals.every((t) => t != null) && totals.filter((t) => t <= mine).length === 1;
}

function withinBudget(d = {}, adultPrice, total) {
  if (!(d.budget > 0) || (d.budget_currency ?? 'USD') !== 'USD') return false;
  return d.budget_per_person ? adultPrice != null && adultPrice <= d.budget : total != null && total <= d.budget;
}

const Stars = ({ n }) => (n ? <span className="inline-flex text-amber-400" aria-label={`${n} star`}>{Array.from({ length: n }, (_, i) => <Star key={i} className="h-3 w-3 fill-current" />)}</span> : null);

export default function CustomOfferCard({ r, o, darkMode = false, booked = false, onBook, onDecline }) {
  const [busy, setBusy] = useState(null); // 'book' | 'decline'
  const of = o.offer || {};
  const pricing = priceOf(r, o);
  const adult = of.adult_price ?? o.price;
  const full = of.package_price?.adult > adult ? of.package_price : null;
  const fullTotal = full ? offerPricing(r.details, { adult_price: full.adult, child_price: full.child, infant_price: full.infant }).total : null;
  const saving = fullTotal != null && pricing.total != null ? fullTotal - pricing.total : 0;
  const decided = o.client_decision;
  const open = isOpen(r, o);
  const accepted = decided === 'accepted';
  const title = String(of.package_name || `${of.nights ? `${of.nights}-night ` : ''}Umrah package made for you`).replace(/ · Offer #\w+$/, '');
  const outdated = open && r.edited_at && Date.parse(o.responded_at) < Date.parse(r.edited_at);
  const canBook = !!o.package_id && o.bookable !== false;
  const unavailable = !!o.package_id && o.bookable === false;

  const muted = darkMode ? 'text-gray-400' : 'text-gray-500';
  const line = darkMode ? 'border-gray-700' : 'border-gray-100';
  const panel = darkMode ? 'bg-gray-900' : 'bg-gray-50';
  const points = [
    saving > 0 && `You save ${usd(saving)}`,
    isLowest(r, o) && 'Lowest price of your offers',
    withinBudget(r.details, adult, pricing.total) && 'Within your budget',
  ].filter(Boolean);
  const tbc = of.hotel_note ? of.unconfirmed_hotels || [] : [];
  const hotels = Object.entries(STAY_LABEL).map(([c, city]) => ({
    city, name: of[`${c}_hotel`], tbc: tbc.includes(c), stars: of[`${c}_stars`], distance: of[`${c}_distance`],
    from: of[`${c}_check_in`], to: of[`${c}_check_out`],
  })).filter((h) => h.name || h.tbc || h.from);
  const highlights = o.package?.highlights?.length ? o.package.highlights : of.highlights || [];

  const run = async (what, fn) => { setBusy(what); try { await fn(); } finally { setBusy(null); } };

  return (
    <article className={`overflow-hidden rounded-2xl border text-sm shadow-sm ${darkMode ? 'border-gray-700 bg-gray-800' : 'border-gray-200 bg-white'} ${decided === 'declined' ? 'opacity-60' : ''}`}>
      <div className="relative h-44 bg-gradient-to-br from-emerald-600 to-teal-700 sm:h-52">
        <img src={o.package?.image || DEFAULT_IMAGE} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover"
          onError={(e) => { e.currentTarget.style.display = 'none'; }} />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/25 to-transparent" />
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-bold text-emerald-700">Made for your request</span>
        {full && <span className="absolute right-3 top-3 rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-bold text-white">{Math.max(1, Math.round((1 - adult / full.adult) * 100))}% off</span>}
        <div className="absolute inset-x-4 bottom-3 text-white">
          <h4 className="text-lg font-bold leading-snug sm:text-xl">{title}</h4>
          <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs">
            <span>By <b>{o.agent_name}</b></span>
            {o.agent_approved && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 font-semibold"><BadgeCheck className="h-3.5 w-3.5" />Approved agent</span>}
          </p>
        </div>
      </div>

      <div className="space-y-4 p-4">
        {points.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {points.map((p) => <span key={p} className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-800"><Tag className="h-3 w-3" />{p}</span>)}
          </div>
        )}

        <div className={`flex flex-wrap gap-x-5 gap-y-2 text-xs ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>
          {of.route && <span className="inline-flex items-center gap-1.5"><MapPin className="h-4 w-4 text-emerald-600" />{ROUTE_LABEL[of.route]}</span>}
          {of.nights && <span className="inline-flex items-center gap-1.5"><Moon className="h-4 w-4 text-emerald-600" />{of.nights} nights</span>}
          {of.departure_date && <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-4 w-4 text-emerald-600" />{day(of.departure_date)}{of.return_date ? ` to ${day(of.return_date)}` : ''}</span>}
        </div>

        {hotels.length > 0 && (
          <div className="grid gap-2 sm:grid-cols-2">
            {hotels.map((h) => (
              <div key={h.city} className={`flex items-start gap-2.5 rounded-xl p-3 ${panel}`}>
                <Building2 className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
                <div className="min-w-0">
                  <p className={`text-[11px] ${muted}`}>{h.city}{h.from ? ` · ${nightsBetween(h.from, h.to)} nights` : ' hotel'}</p>
                  <p className="break-words font-semibold">{h.name || (h.tbc ? 'Hotel to be confirmed' : 'Hotel not given')}</p>
                  <Stars n={h.stars} />
                  {h.distance && <p className={`text-[11px] ${muted}`}>Distance: {h.distance}</p>}
                  {h.from && <p className={`mt-0.5 text-[11px] ${muted}`}>Check-in {day(h.from)}, check-out {day(h.to)}</p>}
                </div>
              </div>
            ))}
          </div>
        )}

        {tbc.length > 0 && (
          <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900"><b>The {tbc.map((c) => STAY_LABEL[c]).join(' and ')} hotel is not confirmed yet.</b> {o.agent_name} says: {of.hotel_note}</p>
        )}
        {highlights.length > 0 && <p className="text-xs"><b>Highlights:</b> {highlights.join(', ')}</p>}
        {of.inclusions?.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-bold">What's included</p>
            <ul className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
              {of.inclusions.map((x) => <li key={x} className="flex items-start gap-1.5"><Check className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-emerald-600" />{x}</li>)}
            </ul>
          </div>
        )}
        {of.exclusions?.length > 0 && (
          <ul className={`grid gap-x-4 gap-y-1 text-xs sm:grid-cols-2 ${muted}`} aria-label="Not included">
            {of.exclusions.map((x) => <li key={x} className="flex items-start gap-1.5"><X className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />{x} (not included)</li>)}
          </ul>
        )}
        {o.message && (
          <blockquote className={`rounded-xl border-l-4 border-emerald-500 p-3 ${panel}`}>
            <p className={`mb-1 flex items-center gap-1 text-[11px] ${muted}`}><MessageSquare className="h-3 w-3" />Message from {o.agent_name}</p>
            <p className="whitespace-pre-wrap">{o.message}</p>
          </blockquote>
        )}
        {o.package_id && !unavailable && <Link to={`/package/${o.package_id}`} className="inline-flex items-center text-xs font-semibold text-emerald-600 hover:underline">View full package details<ChevronRight className="h-3.5 w-3.5" /></Link>}

        <div className={`border-t pt-4 ${line}`}>
          {adult != null && (
            <div className="flex flex-wrap items-end justify-between gap-2">
              <p>
                {full && <s className={`mr-2 ${muted}`}>{usd(full.adult)}</s>}
                <span className="text-2xl font-extrabold text-emerald-600">{usd(adult)}</span> <span className={`text-xs ${muted}`}>per adult</span>
              </p>
              {pricing.total != null && <p className="text-right"><span className={`block text-xs ${muted}`}>Total for {pricing.travellers} traveller{pricing.travellers === 1 ? '' : 's'}</span><b className="text-lg">{usd(pricing.total)}</b></p>}
            </div>
          )}
          {pricing.rows.length > 1 && (
            <div className={`mt-2 space-y-1 text-xs ${muted}`}>
              {pricing.rows.map((p) => (
                <div key={p.key} className="flex justify-between gap-3">
                  <span>{p.count > 0 ? `${p.count} ${p.label}${p.price != null ? ` × ${usd(p.price)}` : ''}` : p.one}</span>
                  <span>{p.price == null ? 'Price not given' : p.count > 0 ? usd(p.amount) : `${usd(p.price)} each`}</span>
                </div>
              ))}
            </div>
          )}
          {open && adult != null && <p className={`mt-2 text-xs ${muted}`}>Travelling with more people? Use Edit request to add them, and this total updates.</p>}
        </div>

        {outdated && <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">Sent before you edited your request. The agent may update it.</p>}

        {booked ? (
          <p className="flex items-center gap-1.5 font-semibold text-emerald-600"><BadgeCheck className="h-4 w-4" />You have booked this package</p>
        ) : decided === 'declined' ? (
          <p className={`text-xs ${muted}`}>You declined this offer</p>
        ) : (open || accepted) && (
          <div className="space-y-3">
            {accepted && <p className="text-xs font-semibold text-emerald-600">You accepted this offer.{canBook ? ' Finish your booking to confirm your place.' : ''}</p>}
            {unavailable && <p className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">This package can't be booked right now.{open ? ' The agent may send an updated offer.' : ''}</p>}
            {!unavailable && (canBook || open) && (
              <button type="button" disabled={!!busy} onClick={() => run('book', () => onBook(r, o))}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 px-5 py-3.5 text-base font-bold text-white shadow-md hover:from-emerald-700 hover:to-teal-700 disabled:opacity-60">
                {busy === 'book' && <Loader2 className="h-4 w-4 animate-spin" />}
                {!canBook ? 'Accept this offer' : accepted ? 'Continue booking' : 'Book this package'}
              </button>
            )}
            {accepted && !o.package_id && <p className={`text-xs ${muted}`}>The agent will send your booking link shortly.</p>}
            {canBook && (
              <ul className={`flex flex-wrap justify-center gap-x-4 gap-y-1 text-[11px] ${muted}`}>
                <li className="inline-flex items-center gap-1"><FileCheck2 className="h-3.5 w-3.5" />1. Add passports</li>
                <li className="inline-flex items-center gap-1"><CreditCard className="h-3.5 w-3.5" />2. Choose how to pay</li>
                <li className="inline-flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5" />Pay only through UmrahMarket</li>
              </ul>
            )}
            {open && (
              <div className="flex flex-wrap items-center justify-between gap-2">
                {!unavailable && <p className={`text-[11px] ${muted}`}>{canBook ? 'Booking' : 'Accepting'} chooses this offer and closes your request to other agents.</p>}
                <button type="button" disabled={!!busy} onClick={() => run('decline', () => onDecline(r, o))} className={`text-xs hover:text-red-600 hover:underline ${muted}`}>No thanks, decline</button>
              </div>
            )}
          </div>
        )}
      </div>
    </article>
  );
}

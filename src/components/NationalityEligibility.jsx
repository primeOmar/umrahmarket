import React from 'react';
import { Globe } from 'lucide-react';
import { Link } from 'react-router-dom';
import { quotePublicPath } from '../utils/quoteRequest';
import {
  getPackageEligibility, countryFlag, countryName, passportName, eligibilityLabel,
} from '../utils/packageNationality';

export const NationalityBadge = ({ pkg, className = '' }) => {
  if (!pkg) return null;
  const elig = getPackageEligibility(pkg);
  return (
    <p
      className={`flex items-center gap-1 text-[10px] sm:text-[11px] text-gray-500 ${className}`}
      title={eligibilityLabel(pkg)}
    >
      <span className="inline-flex items-center gap-0.5" aria-hidden="true">
        {elig.allowed.map((c) => <span key={c}>{countryFlag(c)}</span>)}
      </span>
      <span className="truncate">
        {elig.kenyaOnly ? 'Kenyan passport only' : elig.allowed.map(countryName).join(' · ')}
      </span>
    </p>
  );
};

export const NationalityNotice = ({ pkg, className = '' }) => {
  if (!pkg) return null;
  const elig = getPackageEligibility(pkg);
  const cp = pkg.countryPricing ?? pkg.country_pricing ?? {};
  return (
    <div className={`rounded-xl border border-amber-200 bg-amber-50/70 p-4 ${className}`}>
      <div className="flex items-start gap-3">
        <Globe className="h-5 w-5 text-amber-600 mt-0.5 flex-shrink-0" />
        <div className="min-w-0">
          <p className="text-sm font-semibold text-amber-900">
            {elig.kenyaOnly ? 'Kenyan passport holders only' : 'Passport eligibility'}
          </p>
          <p className="text-xs text-amber-800 mt-0.5">
            {elig.kenyaOnly
              ? 'This package can only be booked with a Kenyan passport. Holders of other passports cannot book it.'
              : 'You pay the price for the passport you upload when booking. Only the passports below can book this package.'}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            {elig.allowed.map((c) => (
              <span
                key={c}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border bg-white border-emerald-200 text-emerald-700"
              >
                {countryFlag(c)} {passportName(c)}
                {c !== 'KE' && cp?.[c]?.adult ? ` · $${Number(cp[c].adult).toLocaleString('en-US')}` : ''}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};

/** Tanzanian and Somali passports this package has no price for: ask its agent for one. */
export const QuoteOption = ({ pkg, className = '' }) => {
  if (!pkg) return null;
  const elig = getPackageEligibility(pkg);
  const missing = ['TZ', 'SO'].filter((c) => !elig[c]);
  if (!missing.length) return null;
  return (
    <div className={`rounded-xl border border-amber-200 bg-amber-50 p-3 ${className}`}>
      <p className="text-sm font-semibold text-amber-900">{missing.map(passportName).join(' or ')} passport?</p>
      <p className="mt-0.5 text-xs text-amber-800">This package has no price for you yet. Ask the agent for your own quote.</p>
      <div className="mt-2 flex flex-wrap gap-2">
        {missing.map((c) => (
          <Link key={c} to={quotePublicPath(pkg.id, c)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-amber-900 hover:bg-amber-100">
            <span aria-hidden="true">{countryFlag(c)}</span> Get a quote for {countryName(c)}
          </Link>
        ))}
      </div>
    </div>
  );
};

export default NationalityBadge;

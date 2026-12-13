import React from 'react';
import { Sparkles, RefreshCw, AlertTriangle } from 'lucide-react';

// "New Umrah packages coming soon" notice for the homepage hero.
//
//   variant="full"    — shown in place of the package grid when there are no
//                       packages at all.
//   variant="cell"    — a tile placed AFTER the package cards inside the grid
//                       when packages exist: two cards wide beside them on
//                       tablets/desktops, full width below them on phones,
//                       so it never pushes a package out of view.
//
// Animations live in index.css (cs-*) and are switched off for
// prefers-reduced-motion.

const TITLE = 'New Umrah Packages Coming Soon!';
const ALERT = 'Travel from Kenya to Saudi Arabia is currently suspended.';

// Red on white (not red on the green card) so it stays easy to read.
const Alert = ({ className = '', style }) => (
  <p role="note" style={style} className={`inline-flex items-start gap-2 rounded-xl bg-white px-3 py-2 text-left font-bold text-red-700 shadow-sm ring-1 ring-red-200 ${className}`}>
    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
    <span>{ALERT}</span>
  </p>
);
const BODY = 'Our travel agents are currently preparing new Umrah packages in anticipation of the lifting of the Saudi travel restrictions. More packages will become available as soon as travel resumes, InshaAllah.';
const FOOT = 'Stay connected with UmrahMarket for the latest updates and upcoming offers.';

const Badge = () => (
  <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-white ring-1 ring-white/30">
    <span className="relative flex h-2 w-2">
      <span className="cs-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-75" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-300" />
    </span>
    Coming soon
  </span>
);

// Small twinkling stars scattered over the card (position %, size px, delay s).
const STARS = [[12, 18, 6, 0], [82, 14, 8, 0.8], [68, 70, 5, 1.6], [24, 78, 7, 2.4], [90, 52, 5, 3.1], [45, 10, 4, 1.2]];
const Stars = () => (
  <span aria-hidden className="pointer-events-none absolute inset-0">
    {STARS.map(([x, y, size, delay]) => (
      <span key={`${x}-${y}`} className="cs-twinkle absolute rounded-full bg-white"
        style={{ left: `${x}%`, top: `${y}%`, width: size, height: size, animationDelay: `${delay}s`, boxShadow: '0 0 8px 2px rgba(255,255,255,.6)' }} />
    ))}
  </span>
);
// Diagonal light sweep that crosses the card every few seconds.
const Sweep = () => <span aria-hidden className="cs-sweep pointer-events-none absolute inset-y-0 -left-1/2 w-1/2" />;

const ComingSoonNotice = ({ variant = 'full', onRetry }) => {
  if (variant === 'cell') {
    return (
      <div role="status" className="cs-cell cs-hover cs-rise cs-gradient relative overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-700 via-teal-600 to-emerald-800 p-4 text-white shadow-md sm:p-5">
        <span aria-hidden className="cs-glow pointer-events-none absolute -right-12 -top-12 h-36 w-36 rounded-full bg-amber-300/20 blur-2xl" />
        <Stars />
        <Sweep />
        <div className="relative flex h-full flex-col">
          <Alert className="cs-step mb-3 self-start text-sm" style={{ animationDelay: '.1s' }} />
          <div className="cs-step flex items-center gap-3" style={{ animationDelay: '.15s' }}>
            <span className="cs-float flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/30">
              <Sparkles className="h-5 w-5 text-amber-200" />
            </span>
            <Badge />
          </div>
          <h3 className="cs-step mt-3 text-base font-extrabold leading-snug sm:text-lg" style={{ animationDelay: '.3s' }}><span className="cs-shine">{TITLE}</span></h3>
          <p className="cs-step mt-3 text-xs leading-relaxed text-emerald-50 sm:text-sm" style={{ animationDelay: '.45s' }}>{BODY}</p>
          <p className="cs-step mt-auto pt-3 text-xs font-medium text-amber-100 sm:text-sm" style={{ animationDelay: '.6s' }}>{FOOT}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="px-2 py-10 sm:py-16">
      <div role="status" className="cs-rise cs-gradient relative mx-auto max-w-2xl overflow-hidden rounded-3xl cs-hover bg-gradient-to-br from-emerald-700 via-teal-600 to-emerald-800 px-6 py-10 text-center text-white shadow-xl sm:px-10 sm:py-12">
        {/* soft decorative glows */}
        <span aria-hidden className="cs-glow pointer-events-none absolute -left-16 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <span aria-hidden className="cs-glow pointer-events-none absolute -bottom-20 -right-10 h-56 w-56 rounded-full bg-amber-300/20 blur-3xl" style={{ animationDelay: '1.5s' }} />
        <Stars />
        <Sweep />

        <div className="relative">
          <Alert className="mb-6 text-sm sm:text-base" />
          <div className="cs-float mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/30 backdrop-blur-sm sm:h-20 sm:w-20">
            <Sparkles className="h-8 w-8 text-amber-200 sm:h-10 sm:w-10" />
          </div>
          <Badge />
          <h2 className="mt-4 text-2xl font-extrabold leading-tight sm:text-3xl"><span className="cs-shine">{TITLE}</span></h2>
          <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-emerald-50 sm:text-base">{BODY}</p>
          <p className="mx-auto mt-3 max-w-xl text-sm font-medium text-amber-100 sm:text-base">{FOOT}</p>
          {onRetry && (
            <button onClick={onRetry}
              className="mt-7 inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-emerald-800 shadow transition hover:bg-emerald-50 active:scale-95">
              <RefreshCw className="h-4 w-4" />Check for new packages
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ComingSoonNotice;

import React from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck, Wallet, MessageCircle, FileCheck2, Bell, Smartphone,
  Star, MapPin, Search, Home, Heart, User, Instagram, Sparkles,
} from 'lucide-react';

// Homepage poster: "The UmrahMarket app is coming soon".
//
// A dark emerald poster with a phone mock-up of the app on the right. The
// store buttons are our own drawings, not Apple's or Google's badges: those
// may only be used once the app is actually listed in the store.
//
// Animations are the ac-* classes in index.css and are switched off for
// prefers-reduced-motion.

const FEATURES = [
  { icon: ShieldCheck, title: 'Verified agents only', text: 'Every agent is checked by our team before they can list a package.' },
  { icon: Wallet, title: 'Pay deposit or Lipa Mdogo Mdogo', text: 'Pay in M-Pesa or card, at your own pace, with a receipt for every payment.' },
  { icon: MessageCircle, title: 'Talk to your agent', text: 'Ask questions and request a custom package straight from your phone.' },
  { icon: FileCheck2, title: 'Your trip in one place', text: 'Passport upload, bookings and payment history, always with you.' },
];

const STARS = [[6, 12, 3, 0], [18, 70, 2, 1.1], [32, 22, 2, 2.2], [48, 86, 3, 0.6], [58, 8, 2, 1.8], [74, 30, 3, 2.9], [88, 64, 2, 0.3], [94, 16, 3, 1.4], [40, 48, 2, 3.3], [10, 40, 2, 2.6]];

// Generic store button (not the official badge artwork).
const StoreButton = ({ store }) => (
  <div className="flex items-center gap-3 rounded-xl bg-black/40 px-4 py-2.5 ring-1 ring-white/20 backdrop-blur">
    {store === 'apple' ? (
      <svg viewBox="0 0 24 24" aria-hidden className="h-7 w-7 fill-white">
        <path d="M16.37 12.6c-.02-2.2 1.8-3.27 1.88-3.32-1.03-1.5-2.62-1.7-3.18-1.73-1.35-.14-2.64.8-3.33.8-.69 0-1.74-.78-2.87-.76-1.47.02-2.83.86-3.6 2.18-1.54 2.66-.39 6.6 1.1 8.76.73 1.06 1.6 2.24 2.73 2.2 1.1-.05 1.51-.71 2.84-.71 1.32 0 1.7.71 2.86.69 1.18-.02 1.93-1.07 2.65-2.13.84-1.22 1.18-2.41 1.2-2.47-.03-.01-2.3-.88-2.32-3.5zM14.2 6.13c.6-.73 1-1.74.9-2.75-.87.04-1.92.58-2.54 1.3-.55.64-1.04 1.67-.91 2.66.97.07 1.95-.49 2.55-1.21z" />
      </svg>
    ) : (
      <svg viewBox="0 0 24 24" aria-hidden className="h-7 w-7">
        <path fill="#34d399" d="M3.6 2.3 13.4 12l-9.8 9.7c-.35-.2-.6-.6-.6-1.1V3.4c0-.5.25-.9.6-1.1z" />
        <path fill="#fbbf24" d="m16.8 8.6-3.4 3.4 3.4 3.4 3.9-2.2c.8-.5.8-1.7 0-2.2z" />
        <path fill="#f87171" d="M13.4 12 3.6 21.7c.3.2.8.2 1.2 0l12-6.3z" />
        <path fill="#60a5fa" d="M3.6 2.3c.4-.2.9-.2 1.2 0l12 6.3-3.4 3.4z" />
      </svg>
    )}
    <div className="leading-tight">
      <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-200">Coming soon on</p>
      <p className="text-base font-bold text-white">{store === 'apple' ? 'App Store' : 'Google Play'}</p>
    </div>
  </div>
);

// A small package card inside the phone.
const MiniPackage = ({ tone, title, agent, nights, delay }) => (
  <div className="ac-pop rounded-xl bg-white p-2 shadow-sm ring-1 ring-gray-100" style={{ animationDelay: delay }}>
    <div className={`relative h-14 overflow-hidden rounded-lg bg-gradient-to-br ${tone}`}>
      <span aria-hidden className="absolute bottom-0 left-1/2 h-7 w-7 -translate-x-1/2 rounded-sm bg-gray-900 shadow-[0_-2px_0_0_#fbbf24_inset]" />
      <span aria-hidden className="absolute right-2 top-2 h-3 w-3 rounded-full bg-amber-200/90 shadow-[0_0_10px_2px_rgba(253,230,138,.7)]" />
      <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-0.5 rounded-full bg-white/90 px-1.5 py-0.5 text-[7px] font-bold text-emerald-700">
        <ShieldCheck className="h-2 w-2" /> Verified
      </span>
    </div>
    <p className="mt-1.5 truncate text-[9px] font-bold text-gray-900">{title}</p>
    <div className="mt-0.5 flex items-center justify-between">
      <span className="truncate text-[8px] text-gray-500">{agent}</span>
      <span className="inline-flex items-center gap-0.5 text-[8px] font-semibold text-amber-500">
        <Star className="h-2 w-2 fill-amber-400 text-amber-400" />{nights}
      </span>
    </div>
  </div>
);

const PhoneMockup = () => (
  <div className="ac-phone relative mx-auto w-[230px] sm:w-[260px]">
    {/* frame */}
    <div className="relative rounded-[2.6rem] bg-gradient-to-b from-gray-700 to-gray-900 p-[9px] shadow-[0_40px_80px_-20px_rgba(0,0,0,.7)] ring-1 ring-white/10">
      <div className="relative overflow-hidden rounded-[2.1rem] bg-gray-50" style={{ aspectRatio: '9 / 19' }}>
        {/* status bar + notch */}
        <div className="relative flex items-center justify-between bg-gradient-to-br from-emerald-700 to-teal-600 px-5 pb-1 pt-2 text-[8px] font-semibold text-white">
          <span>9:41</span>
          <span aria-hidden className="absolute left-1/2 top-1.5 h-4 w-16 -translate-x-1/2 rounded-full bg-black" />
          <span className="flex items-center gap-1">
            <span className="h-1.5 w-3 rounded-sm bg-white/90" />
          </span>
        </div>
        {/* app header */}
        <div className="bg-gradient-to-br from-emerald-700 to-teal-600 px-3 pb-4 pt-2 text-white">
          <div className="flex items-center gap-1.5">
            <img src="/umramarket1.png" alt="" className="h-5 w-5 rounded-md bg-white object-contain p-0.5" />
            <span className="text-[11px] font-extrabold tracking-tight">UmrahMarket</span>
            <Bell className="ml-auto h-3 w-3 text-amber-200" />
          </div>
          <p className="mt-2 text-[10px] font-semibold leading-snug">Assalamu alaikum 👋<br /><span className="text-emerald-100">Where will your journey begin?</span></p>
          <div className="mt-2 flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1.5 text-[8px] text-gray-400">
            <Search className="h-2.5 w-2.5" /> Search Umrah packages
          </div>
        </div>
        {/* chips */}
        <div className="-mt-2 flex gap-1 px-3">
          {['Umrah', 'Hajj', 'Ramadan'].map((c, i) => (
            <span key={c} className={`rounded-full px-2 py-0.5 text-[7px] font-bold shadow-sm ${i === 0 ? 'bg-amber-400 text-gray-900' : 'bg-white text-gray-600'}`}>{c}</span>
          ))}
        </div>
        {/* packages */}
        <div className="grid grid-cols-2 gap-1.5 px-3 pt-2.5">
          <MiniPackage tone="from-emerald-500 to-teal-700" title="Ramadan Umrah" agent="Verified agent" nights="14n" delay="0.2s" />
          <MiniPackage tone="from-amber-400 to-orange-600" title="Family Umrah" agent="Verified agent" nights="10n" delay="0.4s" />
        </div>
        {/* deposit card */}
        <div className="ac-pop mx-3 mt-2 rounded-xl bg-gradient-to-r from-gray-900 to-emerald-900 p-2.5 text-white" style={{ animationDelay: '0.6s' }}>
          <div className="flex items-center justify-between">
            <span className="text-[8px] font-semibold text-emerald-200">Lipa Mdogo Mdogo</span>
            <Wallet className="h-2.5 w-2.5 text-amber-300" />
          </div>
          <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
            <span className="ac-progress block h-full rounded-full bg-gradient-to-r from-amber-300 to-amber-500" />
          </div>
          <p className="mt-1 text-[7px] text-emerald-100">Saving for your Umrah, one step at a time</p>
        </div>
        {/* agent message */}
        <div className="ac-pop mx-3 mt-2 rounded-xl bg-white p-2 shadow-sm ring-1 ring-gray-100" style={{ animationDelay: '0.8s' }}>
          <div className="flex items-center gap-1.5">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-100 text-[7px] font-bold text-emerald-700">AG</span>
            <span className="text-[8px] font-bold text-gray-900">Your agent</span>
            <span className="ml-auto text-[7px] text-gray-400">now</span>
          </div>
          <p className="mt-1 rounded-lg rounded-tl-none bg-emerald-50 px-2 py-1 text-[8px] leading-snug text-gray-700">Your package is ready. Hotel 300m from the Haram ✨</p>
        </div>
        <div className="ac-pop mx-3 mt-2 flex items-center gap-2 rounded-xl bg-amber-50 p-2 ring-1 ring-amber-100" style={{ animationDelay: '1s' }}>
          <FileCheck2 className="h-3 w-3 text-amber-600" />
          <span className="text-[8px] font-semibold text-amber-800">Passport approved</span>
          <span className="ml-auto rounded-full bg-emerald-500 px-1.5 py-0.5 text-[6px] font-bold text-white">DONE</span>
        </div>
        {/* bottom nav */}
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-around border-t border-gray-100 bg-white px-3 pb-3 pt-2">
          {[Home, Search, Heart, User].map((Icon, i) => (
            <Icon key={i} className={`h-3.5 w-3.5 ${i === 0 ? 'text-emerald-600' : 'text-gray-300'}`} />
          ))}
        </div>
      </div>
    </div>

    {/* floating chips around the phone */}
    <div className="ac-chip absolute -left-28 top-28 hidden items-center gap-2 rounded-2xl bg-white px-3 py-2 shadow-xl sm:flex" style={{ animationDelay: '0s' }}>
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100"><ShieldCheck className="h-4 w-4 text-emerald-600" /></span>
      <div className="leading-tight"><p className="text-[11px] font-bold text-gray-900">Verified agents</p><p className="text-[10px] text-gray-500">Checked by our team</p></div>
    </div>
    <div className="ac-chip absolute -right-28 top-60 hidden items-center gap-2 rounded-2xl bg-white px-3 py-2 shadow-xl sm:flex" style={{ animationDelay: '1.5s' }}>
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-amber-100"><Wallet className="h-4 w-4 text-amber-600" /></span>
      <div className="leading-tight"><p className="text-[11px] font-bold text-gray-900">M-Pesa &amp; card</p><p className="text-[10px] text-gray-500">Pay deposit</p></div>
    </div>
    <div className="ac-chip absolute -left-28 bottom-16 hidden items-center gap-2 rounded-2xl bg-white px-3 py-2 shadow-xl sm:flex" style={{ animationDelay: '3s' }}>
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sky-100"><MapPin className="h-4 w-4 text-sky-600" /></span>
      <div className="leading-tight"><p className="text-[11px] font-bold text-gray-900">Makkah &amp; Madinah</p><p className="text-[10px] text-gray-500">Hotels compared</p></div>
    </div>
  </div>
);

const AppComingSoon = () => (
  <section aria-labelledby="app-coming-soon-title" className="relative overflow-hidden bg-[#04241c] text-white">
    {/* backdrop: gradient, glows, geometric pattern, stars */}
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(16,185,129,.35),transparent_55%),radial-gradient(ellipse_at_bottom_left,rgba(245,158,11,.18),transparent_50%)]" />
      <div className="absolute inset-0 opacity-[0.07]" style={{
        backgroundImage: 'url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'60\' height=\'60\' viewBox=\'0 0 60 60\'%3E%3Cpath d=\'M30 0l8.8 21.2L60 30l-21.2 8.8L30 60l-8.8-21.2L0 30l21.2-8.8z\' fill=\'none\' stroke=\'%23fff\' stroke-width=\'1\'/%3E%3C/svg%3E")',
      }} />
      <span className="cs-glow absolute -right-24 top-10 h-80 w-80 rounded-full bg-emerald-400/20 blur-3xl" />
      <span className="cs-glow absolute -left-24 bottom-0 h-72 w-72 rounded-full bg-amber-400/15 blur-3xl" style={{ animationDelay: '2s' }} />
      {/* crescent */}
      <span className="ac-moon absolute right-[8%] top-8 h-16 w-16 rounded-full shadow-[inset_-12px_6px_0_0_#fde68a] sm:h-20 sm:w-20" />
      {STARS.map(([x, y, s, d]) => (
        <span key={`${x}-${y}`} className="cs-twinkle absolute rounded-full bg-white"
          style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, animationDelay: `${d}s`, boxShadow: '0 0 6px 1px rgba(255,255,255,.7)' }} />
      ))}
    </div>

    <div className="relative container mx-auto grid items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-2 lg:gap-8 lg:py-24">
      {/* text */}
      <div className="text-center lg:text-left">
        <span className="cs-rise inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.2em] text-amber-200 ring-1 ring-white/20">
          <span className="relative flex h-2 w-2">
            <span className="cs-ping absolute inline-flex h-full w-full rounded-full bg-amber-300 opacity-75" />
            <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-300" />
          </span>
          Coming soon
        </span>

        <h2 id="app-coming-soon-title" className="cs-rise mt-5 text-4xl font-black leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl" style={{ animationDelay: '.1s' }}>
          Your Umrah,<br />
          <span className="ac-gold">in your pocket.</span>
        </h2>
        <p className="cs-rise mx-auto mt-5 max-w-xl text-base leading-relaxed text-emerald-100/90 sm:text-lg lg:mx-0" style={{ animationDelay: '.2s' }}>
          The UmrahMarket app is on its way to Android and iPhone. Find verified agents, compare packages,
          pay at your own pace and keep your whole journey in one place, InshaAllah.
        </p>

        <ul className="mx-auto mt-8 grid max-w-xl gap-3 text-left sm:grid-cols-2 lg:mx-0">
          {FEATURES.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="cs-rise flex gap-3 rounded-2xl bg-white/[0.06] p-3.5 ring-1 ring-white/10 transition hover:bg-white/10" style={{ animationDelay: `${0.3 + i * 0.08}s` }}>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-300 to-amber-500 text-gray-900">
                <Icon className="h-4.5 w-4.5" />
              </span>
              <span>
                <span className="block text-sm font-bold text-white">{title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-emerald-100/80">{text}</span>
              </span>
            </li>
          ))}
        </ul>

        <div className="cs-rise mt-8 flex flex-wrap items-center justify-center gap-3 lg:justify-start" style={{ animationDelay: '.65s' }}>
          <StoreButton store="google" />
          <StoreButton store="apple" />
        </div>

        <p className="cs-rise mt-6 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-emerald-100/80 lg:justify-start" style={{ animationDelay: '.75s' }}>
          <Sparkles className="h-4 w-4 text-amber-300" />
          Be the first to know when it launches:
          <a href="https://www.instagram.com/umrahmarket360" target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-amber-200 underline-offset-4 hover:underline">
            <Instagram className="h-4 w-4" /> Instagram
          </a>
          <span aria-hidden className="text-emerald-100/40">·</span>
          <a href="https://www.tiktok.com/@umrahmarket360" target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-amber-200 underline-offset-4 hover:underline">
            <svg viewBox="0 0 24 24" aria-hidden className="h-4 w-4 fill-current">
              <path d="M19.6 6.7a4.8 4.8 0 0 1-3.8-4.2V2h-3.4v13.4a2.9 2.9 0 0 1-5.2 1.7 2.9 2.9 0 0 1 3.2-4.5V9.1a6.3 6.3 0 0 0-5.4 10.7 6.3 6.3 0 0 0 10.8-4.4V8.6a8.2 8.2 0 0 0 4.8 1.5V6.7z" />
            </svg>
            TikTok
          </a>
          <span className="text-emerald-100/60">@umrahmarket360</span>
        </p>
        <p className="cs-rise mt-2 text-xs text-emerald-200/60 lg:text-left" style={{ animationDelay: '.8s' }}>
          <Smartphone className="mr-1 inline h-3.5 w-3.5" />
          Until then, everything works right here on the website. <Link to="/agents" className="font-semibold text-emerald-100 underline-offset-4 hover:underline">Browse verified agents</Link>
        </p>
      </div>

      {/* phone */}
      <div className="relative flex justify-center lg:justify-end lg:pr-16">
        <span aria-hidden className="ac-ring absolute left-1/2 top-1/2 h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-dashed border-amber-200/25 lg:left-auto lg:right-0 lg:translate-x-0" />
        <span aria-hidden className="absolute left-1/2 top-1/2 h-[300px] w-[300px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-emerald-400/20 blur-3xl lg:left-auto lg:right-16 lg:translate-x-0" />
        <PhoneMockup />
      </div>
    </div>
  </section>
);

export default AppComingSoon;

// ClientDashboard.jsx - Complete Production Ready Version
import FlippingPrice from './FlippingPrice';
import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { 
  LayoutDashboard, Calendar, Heart, Clock, Star, MapPin, 
  Hotel, Users, ChevronRight, Bell, Search, Menu, X, 
  LogOut, Settings, MessageCircle, CreditCard, Shield,
  CheckCircle, AlertCircle, Download, Share2, Filter,
  ArrowUpRight, Wallet, Award, Gift, Sparkles, BookOpen,
  Phone, Mail, Globe, ThumbsUp, Camera, Video, FileText,
  Moon, Sun, RefreshCw, ChevronLeft, ChevronDown, User,
  MoreVertical, Edit, Trash2, Copy, Eye, DownloadCloud,
  Printer, Bookmark, Flag, HelpCircle, PieChart, TrendingUp,
  Home, Grid, List, SlidersHorizontal, Wifi, Coffee, Car,
  Dumbbell, Utensils, Tv, Wind, Droplets, Bed, Bath,
  Maximize2, Minus, Plus, Headphones, Loader2, Info
} from 'lucide-react';
import KshIcon from '../savings/KshIcon';
import { consumePostAuthRedirect } from '../utils/postAuthRedirect';
import { useNavigate, useLocation } from 'react-router-dom';
import { userStore, tokenStore, request } from '../api';
import { getFavourites, toggleFavourite, getAllActivePackages } from './agent/packages/services/packagesApi';
import BookingFlow from './BookingFlow';
import { readPendingBookingFlow } from '../utils/bookingResume';
import PostBookingModal from './PostBookingModal';
import WhatsAppNumberModal from './WhatsAppNumberModal';
import WaitlistTab from '../waitlist/WaitlistTab';
import WaitlistOverviewCard from '../waitlist/WaitlistOverviewCard';
import MessagesPanel from './MessagesPanel';
import { supabase } from '../config/supabaseClient';
import { useFxRate } from '../hooks/useFxRate';
import EmailVerificationBanner from './EmailVerificationBanner';
import { isEmailVerified } from '../utils/emailVerification';
import { createPackagePath } from '../utils/packageSeo';
import CustomPackageRequest from './CustomPackageRequest';
import { getPackageById } from './agent/packages/services/packagesApi';
import PaymentPlansTab from '../paymentPlans/PaymentPlansTab';
import MyPassportsPanel from '../passport/MyPassportsPanel';
import NotificationsBell from '../notifications/NotificationsBell';
import useCustomRequestAlerts, { isCustomRequestNote } from '../notifications/useCustomRequestAlerts';

// A package's `location` is one of three coverage tiers set by the agent in
// CreatePackageModal ("Primary Location"), not a single free-text city —
// this turns the raw value into the label clients should see.
const LOCATION_LABELS = {
  makkah:                 'Makkah Only',
  makkah_madinah:         'Makkah & Madinah',
  makkah_madinah_jeddah:  'Makkah, Madinah & Jeddah',
};
const formatLocation = (loc) => LOCATION_LABELS[(loc || '').toLowerCase()] || 'Makkah Only';

// ==================== TOAST NOTIFICATION SYSTEM ====================
const Toast = ({ message, type, onClose }) => {
  useEffect(() => {
    const timer = setTimeout(onClose, 3000);
    return () => clearTimeout(timer);
  }, [onClose]);

  const bgColor = type === 'error' ? 'bg-red-500' : type === 'success' ? 'bg-emerald-500' : 'bg-blue-500';
  const Icon = type === 'error' ? AlertCircle : type === 'success' ? CheckCircle : Info;

  return (
    <div className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg text-white ${bgColor} animate-slide-up`}>
      <Icon className="h-5 w-5" />
      <span className="text-sm font-medium">{message}</span>
    </div>
  );
};

const useToast = () => {
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
  }, []);

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(toast => toast.id !== id));
  }, []);

  return { toasts, showToast, removeToast };
};

// ==================== CONSTANTS ====================
const CACHE_TTL = 5 * 60 * 1000;
const CACHE_VERSION = 'v5'; // bumped: normalise() now includes available_from and countryPricing

// Reward points: 2 USD spent = 1 point, earned per successfully booked package.
const USD_PER_REWARD_POINT = 2;
// Used only when a booking has neither payment.amount_usd nor fx_rate_used
// (older/legacy rows). Keep in sync with the backend's fallback FX rate in
// currency.service.js if that changes.
const FALLBACK_KES_PER_USD = 129;

// ==================== UTILITIES ====================

/**
 * computeRewardPoints — derives reward points from real spend instead of a
 * static number. Counts only successfully booked packages (confirmed or
 * completed), converts each booking's amount to its USD equivalent using
 * the same priority order as the booking card's usdEquivalent display,
 * then applies the 2-USD-spent = 1-point rule.
 */
const computeRewardPoints = (bookings = []) => {
  const eligible = bookings.filter(b =>
    ['confirmed', 'completed'].includes(b.status?.toLowerCase())
  );

  const totalUsdSpent = eligible.reduce((sum, b) => {
    const usd = b.payment?.amount_usd != null
      ? Number(b.payment.amount_usd)
      : (b.payment?.fx_rate_used && b.amount_paid)
        ? Number(b.amount_paid) / Number(b.payment.fx_rate_used)
        : (b.amount_paid ? Number(b.amount_paid) / FALLBACK_KES_PER_USD : 0);
    return sum + (Number.isFinite(usd) ? usd : 0);
  }, 0);

  return Math.floor(totalUsdSpent / USD_PER_REWARD_POINT);
};

const parseDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
};

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

const daysUntil = (date) => {
  if (!date) return null;
  const today = startOfDay(new Date());
  const target = startOfDay(date);
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
};

const getAgeFromDateOfBirth = (value) => {
  const dob = parseDate(value);
  if (!dob) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const monthDiff = now.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age >= 0 ? age : null;
};

const getBookingDepartureDate = (booking = {}) => {
  const pkg = booking.package ?? {};
  const candidates = [
    booking.departure_date,
    booking.departureDate,
    booking.available_from,
    pkg.available_from,
    pkg.start_date,
    pkg.startDate,
  ];
  for (const candidate of candidates) {
    const parsed = parseDate(candidate);
    if (parsed) return parsed;
  }
  return null;
};

const getTravelerCount = (booking = {}) => {
  const directCount = Number(
    booking.total_travelers ??
    booking.totalTravelers ??
    booking.traveler_count ??
    booking.travelerCount ??
    booking.passenger_count ??
    booking.passengerCount
  );
  if (Number.isFinite(directCount) && directCount > 0) return directCount;

  const byTier = booking.travelers ?? booking.traveler_counts ?? booking.traveller_counts;
  if (byTier && !Array.isArray(byTier) && typeof byTier === 'object') {
    const tierCount = ['adult', 'child', 'minor_child', 'infant']
      .map((k) => Number(byTier[k] ?? 0))
      .filter((n) => Number.isFinite(n) && n > 0)
      .reduce((sum, n) => sum + n, 0);
    if (tierCount > 0) return tierCount;
  }

  const list = [
    booking.travelers,
    booking.travellers,
    booking.passengers,
    booking.clients,
    booking.people,
  ].find((v) => Array.isArray(v));
  if (Array.isArray(list) && list.length > 0) return list.length;

  return 1;
};

const getTravelerDetails = (booking = {}) => {
  const passportRows = [
    booking.passport_verifications,
    booking.passportVerifications,
    booking.passport_details,
    booking.passportDetails,
  ].find((v) => Array.isArray(v)) ?? [];

  const list = [
    booking.traveler_details,
    booking.travelerDetails,
    booking.travelers,
    booking.travellers,
    booking.passengers,
    booking.clients,
    booking.people,
  ].find((v) => Array.isArray(v));

  if (!Array.isArray(list)) return [];

  const normalizePassportRow = (row, idx) => {
    const firstName = row?.given_names ?? row?.givenNames ?? row?.first_name ?? row?.firstName ?? '';
    const lastName = row?.surname ?? row?.last_name ?? row?.lastName ?? '';
    const fullName = row?.full_name ?? row?.fullName ?? row?.name ?? `${firstName} ${lastName}`.trim();
    const dob = row?.date_of_birth ?? row?.dateOfBirth ?? row?.dob ?? null;
    const status = String(row?.status ?? row?.verification_status ?? '').toLowerCase();

    return {
      id: row?.id ?? row?.traveler_id ?? idx,
      name: fullName || `Traveler ${idx + 1}`,
      passportNumber: row?.passport_number ?? row?.passportNumber ?? null,
      passportExpiry: row?.passport_expiry ?? row?.passportExpiry ?? null,
      dateOfBirth: dob,
      age: getAgeFromDateOfBirth(dob),
      passportVerified: ['verified', 'approved', 'manual_review'].includes(status),
    };
  };

  const travelers = list.slice(0, 6).map((traveler, idx) => {
    const firstName = traveler?.first_name ?? traveler?.firstName ?? '';
    const lastName = traveler?.last_name ?? traveler?.lastName ?? '';
    const fullName = traveler?.full_name ?? traveler?.fullName ?? traveler?.name ?? `${firstName} ${lastName}`.trim();
    const dob = traveler?.date_of_birth ?? traveler?.dateOfBirth ?? traveler?.dob ?? null;

    const passportStatus = String(
      traveler?.passport_status ?? traveler?.passportStatus ?? traveler?.verification_status ?? ''
    ).toLowerCase();

    const verifiedFromFlag = traveler?.passport_verified ?? traveler?.passportVerified;
    const passportVerified = typeof verifiedFromFlag === 'boolean'
      ? verifiedFromFlag
      : ['verified', 'approved', 'manual_review'].includes(passportStatus);

    return {
      id: traveler?.id ?? traveler?.traveler_id ?? idx,
      name: fullName || `Traveler ${idx + 1}`,
      passportNumber: traveler?.passport_number ?? traveler?.passportNumber ?? null,
      passportExpiry: traveler?.passport_expiry ?? traveler?.passportExpiry ?? null,
      dateOfBirth: dob,
      age: getAgeFromDateOfBirth(dob),
      passportVerified,
    };
  });

  if (!travelers.length && passportRows.length) {
    return passportRows.slice(0, 6).map((row, idx) => normalizePassportRow(row, idx));
  }

  if (passportRows.length) {
    const byIndex = new Map(
      passportRows.map((row, idx) => [Number(row?.traveler_index ?? row?.travelerIndex ?? idx), normalizePassportRow(row, idx)])
    );
    return travelers.map((traveler, idx) => {
      const fromPassport = byIndex.get(idx);
      if (!fromPassport) return traveler;
      return {
        ...traveler,
        name: traveler.name || fromPassport.name,
        passportNumber: traveler.passportNumber || fromPassport.passportNumber,
        passportExpiry: traveler.passportExpiry || fromPassport.passportExpiry,
        dateOfBirth: traveler.dateOfBirth || fromPassport.dateOfBirth,
        age: traveler.age ?? fromPassport.age,
        passportVerified: traveler.passportVerified || fromPassport.passportVerified,
      };
    });
  }

  return travelers;
};

const getPassportProgress = (booking = {}) => {
  const details = getTravelerDetails(booking);
  if (details.length > 0) {
    const verified = details.filter((d) => d.passportVerified).length;
    return { verified, total: details.length, state: verified === details.length ? 'complete' : 'pending' };
  }

  const status = String(booking.passport_status ?? booking.passportStatus ?? '').toLowerCase();
  if (status) {
    const complete = ['verified', 'approved', 'manual_review'].includes(status);
    return { verified: complete ? 1 : 0, total: 1, state: complete ? 'complete' : 'pending' };
  }

  if (typeof booking.passport_verified === 'boolean') {
    return {
      verified: booking.passport_verified ? 1 : 0,
      total: 1,
      state: booking.passport_verified ? 'complete' : 'pending',
    };
  }

  return { verified: 0, total: Math.max(1, getTravelerCount(booking)), state: 'unknown' };
};

const getHotelSummary = (pkg = {}) => {
  const hotels = [];
  if (pkg.makkah_hotel_name || pkg.makkah_hotel_rating || pkg.makkah_hotel_distance) {
    hotels.push({
      city: 'Makkah',
      name: pkg.makkah_hotel_name ?? 'Hotel details pending',
      rating: pkg.makkah_hotel_rating ? `${pkg.makkah_hotel_rating}★` : null,
      distance: pkg.makkah_hotel_distance ?? null,
    });
  }
  if (pkg.madinah_hotel_name || pkg.madinah_hotel_rating || pkg.madinah_hotel_distance) {
    hotels.push({
      city: 'Madinah',
      name: pkg.madinah_hotel_name ?? 'Hotel details pending',
      rating: pkg.madinah_hotel_rating ? `${pkg.madinah_hotel_rating}★` : null,
      distance: pkg.madinah_hotel_distance ?? null,
    });
  }
  return hotels;
};

/**
 * normalise — maps raw backend package fields to a consistent frontend shape.
 * Handles every known backend response variant so components always get
 * the same field names regardless of API version.
 */
const normalise = (pkg) => {
  // image_urls may be plain strings OR objects like { url, path, secure_url }
  const rawImageUrls = pkg.image_urls ?? pkg.imageUrls ?? pkg.images ?? [];
  const imageUrls = rawImageUrls
    .map(img => (typeof img === 'string' ? img : img?.url ?? img?.secure_url ?? img?.path ?? ''))
    .filter(Boolean);
  const firstImage =
    imageUrls[0] ||
    pkg.image ||
    pkg.thumbnail ||
     'https://images.unsplash.com/photo-1523151164408-6540213bd2c8?auto=format&fit=crop&w=800&q=80';

  const rawPrice = pkg.price_per_person ?? pkg.pricePerPerson ?? pkg.price ?? 0;
  const rawOriginal = pkg.original_price ?? pkg.originalPrice ?? rawPrice;

  const discount =
    rawOriginal > rawPrice
      ? Math.round(((rawOriginal - rawPrice) / rawOriginal) * 100)
      : 0;

  return {
    // identity — prefer Supabase UUID (pkg.id); fall back to Mongo _id only if id absent
    id:            String(pkg.id ?? pkg._id ?? ''),

    // status — preserved so backend can validate package availability
    status:        pkg.status ?? 'active',

    // display
    title:         pkg.name ?? pkg.title ?? pkg.packageName ?? 'Umrah Package',
    description:   pkg.description ?? '',
    image:         firstImage,
    images:        imageUrls.length ? imageUrls : [firstImage],

    // pricing
    price:         Number(rawPrice),
    originalPrice: Number(rawOriginal),
    discount,
    // Age-tier pricing (adult/child/minor_child/infant) for the traveler
    // picker in BookingFlow — any tier the agent left blank on the package
    // falls back to the adult/base price, so every tier always resolves to
    // a real number and BookingFlow never has to special-case a missing tier.
    priceTiers: {
      adult:       Number(pkg.price_tiers?.adult       ?? rawPrice),
      child:       Number(pkg.price_tiers?.child       ?? rawPrice),
      minor_child: Number(pkg.price_tiers?.minor_child ?? rawPrice),
      infant:      Number(pkg.price_tiers?.infant      ?? rawPrice),
    },

    // Which passports can book, and their prices (utils/packageNationality).
    countryPricing: pkg.country_pricing ?? pkg.countryPricing ?? {},

    // trip info
    // Departure: the 6-month passport rule counts from it (utils/passport).
    available_from: pkg.available_from ?? null,
    available_to:   pkg.available_to ?? null,
    duration:      Number(pkg.duration_days ?? pkg.durationDays ?? pkg.duration ?? 0),
    type:          (pkg.package_type ?? pkg.packageType ?? pkg.type ?? 'umrah').toLowerCase(),
    location:      (pkg.location ?? pkg.city ?? 'makkah').toLowerCase(),
    distance:      pkg.makkah_hotel_distance ?? pkg.distance ?? '',
    // schema uses makkah_hotel_rating (string "1"–"6"), not hotel_stars —
    // same field HeroSection's getHotelStarValue() falls back to.
    hotelRating:   pkg.makkah_hotel_rating ? `${pkg.makkah_hotel_rating}★ Hotel` : (pkg.hotel_stars ? `${pkg.hotel_stars}★ Hotel` : (pkg.hotelRating ?? '')),
    hotelStars:    Number(pkg.makkah_hotel_rating ?? pkg.hotel_stars ?? pkg.hotelStars ?? 0),

    // meta
    rating:        Number(pkg.average_rating ?? pkg.rating ?? 0),
    reviews:       Number(pkg.review_count ?? pkg.reviews ?? 0),
    availableSeats:Number(pkg.available_seats ?? pkg.availableSeats ?? pkg.seats ?? 0),
    featured:      Boolean(pkg.is_featured ?? pkg.featured ?? false),
    verified:      Boolean(pkg.is_verified ?? pkg.verified ?? false),

    // agency
    agencyName:    pkg.agency?.name ?? pkg.agencyName ?? pkg.company_name ?? '',
    agencyId:      String(pkg.agency?._id ?? pkg.agency?.id ?? pkg.agencyId ?? ''),

    // extras
    includes:      pkg.includes ?? pkg.amenities ?? [],
    startDate:     pkg.start_date ?? pkg.startDate ?? pkg.dates ?? null,
    _tags:         pkg.tags ?? [],
    _islamicMonth: pkg.islamic_month ?? pkg.islamicMonth ?? null,
  };
};

// ==================== CUSTOM HOOKS ====================
const usePackages = (showToast) => {
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchPackages = useCallback(async (force = false) => {
    try {
      setLoading(true);
      setError(null);

      const cacheKey     = `packages_cache_${CACHE_VERSION}`;
      const cacheTimeKey = `packages_cache_time_${CACHE_VERSION}`;
      const cached       = localStorage.getItem(cacheKey);
      const cacheTime    = localStorage.getItem(cacheTimeKey);

      if (!force && cached && cacheTime && (Date.now() - parseInt(cacheTime)) < CACHE_TTL) {
        setPackages(JSON.parse(cached));
        setLoading(false);
        return;
      }

      const data = await getAllActivePackages();
      const raw = Array.isArray(data)
        ? data
        : (data.packages ?? data.data?.packages ?? data.data ?? []);

      // Debug: log the first raw package so you can confirm the image field name
      if (raw.length > 0) {
        const sample = raw[0];
        
        if (sample.image_urls?.length) {
          
        }
      }

      const packagesList = raw.map(normalise);

      localStorage.setItem(cacheKey,     JSON.stringify(packagesList));
      localStorage.setItem(cacheTimeKey, Date.now().toString());

      setPackages(packagesList);
    } catch (err) {
      
      setError(err.message || 'Failed to load packages');

      // Fall back to cache if available
      const cached = localStorage.getItem(`packages_cache_${CACHE_VERSION}`);
      if (cached) {
        try {
          // Cache already normalised — do NOT re-normalise
          setPackages(JSON.parse(cached));
          if (showToast) showToast('Using cached packages — refresh to update', 'info');
        } catch {
          setPackages([]);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchPackages();
  }, [fetchPackages]);

  return { packages, loading, error, refetch: () => fetchPackages(true) };
};

// ==================== STAT CARD COMPONENT ====================
const StatCard = ({ icon: Icon, label, value, change, color, darkMode, loading }) => (
  <div className={`rounded-2xl p-6 shadow-lg border transition-all duration-300 hover:shadow-xl ${
    darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'
  }`}>
    <div className="flex items-start justify-between mb-4">
      <div className={`p-3 rounded-xl bg-gradient-to-br ${color}`}>
        <Icon className="h-6 w-6 text-white" />
      </div>
      {change && (
        <span className="flex items-center text-sm font-medium text-emerald-600">
          <ArrowUpRight className="h-4 w-4 mr-1" />
          {change}
        </span>
      )}
    </div>
    {loading ? (
      <div className="h-8 w-20 bg-gray-200 rounded animate-pulse mb-1"></div>
    ) : (
      <h3 className={`text-2xl font-bold mb-1 ${darkMode ? 'text-white' : 'text-gray-900'}`}>{value}</h3>
    )}
    <p className={`text-sm ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>{label}</p>
  </div>
);

// ==================== BOOKING CARD COMPONENT ====================
const BookingCard = ({ booking, darkMode, onView, onCompleteDetails, onAddTraveler }) => {
  const getStatusColor = (status) => {
    switch(status?.toLowerCase()) {
      case 'confirmed': return 'bg-emerald-100 text-emerald-700';
      case 'pending':   return 'bg-amber-100 text-amber-700';
      case 'completed': return 'bg-blue-100 text-blue-700';
      case 'cancelled': return 'bg-red-100 text-red-700';
      default:          return 'bg-gray-100 text-gray-700';
    }
  };

  // Supabase join returns booking.package as an object
  const pkg = booking.package ?? {};

  const rawImgs = pkg.image_urls ?? pkg.imageUrls ?? pkg.images ?? [];
  const firstImg = (typeof rawImgs[0] === 'string' ? rawImgs[0] : rawImgs[0]?.url ?? rawImgs[0]?.secure_url ?? null)
    || 'https://images.unsplash.com/photo-1523151164408-6540213bd2c8?auto=format&fit=crop&w=800&q=80';

  // agent_name lives directly on the package row (no agencies join table)
  const agencyName = pkg.agent_name ?? booking.agency_name ?? 'Travel Agency';
  const packageName = pkg.name ?? booking.title ?? 'Umrah Package';
  // schema uses `duration` (integer days), not duration_days
  const duration = pkg.duration ? `${pkg.duration} Days` : '—';
  // schema uses makkah_hotel_rating (string "1"–"6"), not hotel_stars
  const hotelRating = pkg.makkah_hotel_rating ? `${pkg.makkah_hotel_rating}★ Hotel` : '—';
  const distance = pkg.makkah_hotel_distance ?? 'Makkah & Madinah';

  // amount_paid is KES — source of truth for what was actually charged.
  // payment.amount_usd / fx_rate_used (when present) give the USD equivalent
  // the client saw at checkout.
  const currency = booking.currency ?? 'KES';
  const totalDisplay = booking.amount_paid
    ? `${currency} ${Number(booking.amount_paid).toLocaleString()}`
    : '—';
  const usdEquivalent = booking.payment?.amount_usd != null
    ? Number(booking.payment.amount_usd)
    : (booking.payment?.fx_rate_used && booking.amount_paid)
      ? Number(booking.amount_paid) / Number(booking.payment.fx_rate_used)
      : null;

  const dateDisplay = booking.confirmed_at
    ? new Date(booking.confirmed_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
    : booking.created_at
      ? new Date(booking.created_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
      : 'TBD';

  const departureDate = getBookingDepartureDate(booking);
  const departureCountdown = daysUntil(departureDate);
  const travelerCount = getTravelerCount(booking);
  const travelerDetails = getTravelerDetails(booking);
  const passportProgress = getPassportProgress(booking);
  const hotels = getHotelSummary(pkg);

  const countdownTone = departureCountdown == null
    ? 'bg-gray-100 text-gray-600'
    : departureCountdown < 0
      ? 'bg-slate-100 text-slate-700'
      : departureCountdown <= 14
        ? 'bg-red-100 text-red-700'
        : departureCountdown <= 30
          ? 'bg-amber-100 text-amber-700'
          : 'bg-emerald-100 text-emerald-700';

  const countdownText = departureCountdown == null
    ? 'Departure date not set'
    : departureCountdown < 0
      ? `Departed ${Math.abs(departureCountdown)} day${Math.abs(departureCountdown) === 1 ? '' : 's'} ago`
      : departureCountdown === 0
        ? 'Departs today'
        : `${departureCountdown} day${departureCountdown === 1 ? '' : 's'} to departure`;

  return (
    <div className={`rounded-2xl overflow-hidden border transition-all duration-300 hover:shadow-xl ${
      darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'
    }`}>
      <div className="relative h-40 overflow-hidden">
        <img src={firstImg} alt={packageName} className="w-full h-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
        <div className="absolute top-3 left-3">
          <span className={`px-2 py-1 rounded-full text-xs font-bold ${getStatusColor(booking.status)}`}>
            {booking.status?.toUpperCase() || 'PENDING'}
          </span>
        </div>
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between">
          <div className="flex items-center">
            <div className="w-6 h-6 rounded-full bg-white/20 backdrop-blur-sm border border-white flex items-center justify-center text-white text-xs font-bold">
              {agencyName.charAt(0)}
            </div>
            <span className="ml-2 text-white text-xs font-medium">{agencyName}</span>
          </div>
          <div className="flex items-center bg-black/40 backdrop-blur-sm px-2 py-1 rounded-full">
            <span className="text-xs text-white">{booking.payment_method ?? 'CARD'}</span>
          </div>
        </div>
      </div>

      <div className="p-4">
        <h3 className={`font-semibold mb-2 line-clamp-1 ${darkMode ? 'text-white' : 'text-gray-900'}`}>
          {packageName}
        </h3>

        <div className="grid grid-cols-2 gap-2 mb-4">
          <div className="flex items-center text-xs text-gray-500">
            <Calendar className="h-3 w-3 mr-1" />
            {duration}
          </div>
          <div className="flex items-center text-xs text-gray-500">
            <MapPin className="h-3 w-3 mr-1" />
            {distance}
          </div>
          <div className="flex items-center text-xs text-gray-500">
            <Hotel className="h-3 w-3 mr-1" />
            {hotelRating}
          </div>
          <div className="flex items-center text-xs text-gray-500">
            <Clock className="h-3 w-3 mr-1" />
            {dateDisplay}
          </div>
        </div>

        <div className="mb-3 flex flex-wrap items-center gap-2">
          <span className={`px-2 py-1 rounded-full text-xs font-semibold ${countdownTone}`}>
            {countdownText}
          </span>
          {departureDate && (
            <span className="text-xs text-gray-500">
              Departure: {departureDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
            </span>
          )}
        </div>

        <div className={`mb-3 rounded-xl border p-2.5 ${
          passportProgress.state === 'complete'
            ? 'border-emerald-200 bg-emerald-50'
            : passportProgress.state === 'pending'
              ? 'border-amber-200 bg-amber-50'
              : 'border-gray-200 bg-gray-50'
        }`}>
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-gray-700">Passport Status</span>
            <span className={`font-bold ${passportProgress.state === 'complete' ? 'text-emerald-700' : passportProgress.state === 'pending' ? 'text-amber-700' : 'text-gray-600'}`}>
              {passportProgress.verified}/{passportProgress.total} verified
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between mb-4">
          <div>
            <p className="text-xs text-gray-500 mb-1">Total Paid</p>
            <p className="text-lg font-bold text-emerald-600">{totalDisplay}</p>
            {usdEquivalent != null && (
              <p className="text-[11px] text-gray-400">
                ≈ ${usdEquivalent.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USD
              </p>
            )}
          </div>
          {booking.payment?.result_code && (
            <p className="text-xs text-gray-400 font-mono">#{booking.payment.result_code}</p>
          )}
        </div>

        <div className="mb-3 rounded-xl border border-gray-200 p-2.5">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-semibold text-gray-700">Booked Travelers</span>
            <span className="font-bold text-gray-900">{travelerCount}</span>
          </div>
          {travelerDetails.length > 0 ? (
            <div className="space-y-1.5">
              {travelerDetails.map((traveler) => (
                <div key={traveler.id} className="text-xs text-gray-600 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gray-700">{traveler.name}</p>
                    <p className="truncate text-[11px] text-gray-500">
                      {traveler.age != null ? `Age ${traveler.age}` : 'Age —'}
                      {traveler.dateOfBirth ? ` · DOB ${new Date(traveler.dateOfBirth).toLocaleDateString('en-GB')}` : ''}
                      {traveler.passportNumber ? ` · ${traveler.passportNumber}` : ''}
                    </p>
                  </div>
                  <span className={`px-1.5 py-0.5 rounded-full ${traveler.passportVerified ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                    {traveler.passportVerified ? 'Passport OK' : 'Passport Pending'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-500">Traveler details will appear once submitted.</p>
          )}
        </div>

        <div className="mb-4 rounded-xl border border-gray-200 p-2.5">
          <p className="text-xs font-semibold text-gray-700 mb-1.5">Hotels</p>
          {hotels.length > 0 ? (
            <div className="space-y-1">
              {hotels.map((hotel) => (
                <p key={hotel.city} className="text-xs text-gray-600">
                  <span className="font-semibold">{hotel.city}:</span> {hotel.name}
                  {hotel.rating ? ` · ${hotel.rating}` : ''}
                  {hotel.distance ? ` · ${hotel.distance}` : ''}
                </p>
              ))}
            </div>
          ) : (
            <p className="text-xs text-gray-500">Hotel assignment will be shared by your agent.</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onView(booking)}
            className="py-2.5 bg-emerald-600 text-white text-sm font-medium rounded-lg hover:bg-emerald-700 transition-colors"
          >
            View Details
          </button>
          <button
            onClick={() => onAddTraveler?.(booking)}
            className="py-2.5 border border-emerald-300 text-emerald-700 text-sm font-semibold rounded-lg hover:bg-emerald-50 transition-colors"
          >
            Add Person
          </button>
        </div>

        {/* Required-details nudge — contact info / next of kin / passport photo
             still missing for this booking. Takes priority over the face-photo
             nudge since it gates travel readiness more broadly. */}
        {onCompleteDetails && (
          <button
            onClick={() => onCompleteDetails(booking)}
            className="w-full mt-2 py-2.5 flex items-center justify-center gap-2 rounded-lg border-2 border-red-400 bg-red-50 text-red-700 text-sm font-semibold hover:bg-red-100 transition-colors"
          >
            <Shield className="h-4 w-4" />
            Complete Required Details
          </button>
        )}

      </div>
    </div>
  );
};

// ==================== MESSAGE CARD COMPONENT ====================
const MessageCard = ({ message, darkMode }) => (
  <div className={`p-4 hover:bg-opacity-50 transition-colors cursor-pointer ${
    darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-50'
  } ${!message.read && (darkMode ? 'bg-gray-700/30' : 'bg-emerald-50/30')}`}>
    <div className="flex items-start space-x-3">
      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 flex-shrink-0 flex items-center justify-center text-white font-bold">
        {message.sender?.charAt(0) || 'A'}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between mb-1">
          <h4 className={`text-sm font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>
            {message.sender || 'Agency'}
          </h4>
          <span className={`text-xs ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
            {message.created_at ? new Date(message.created_at).toLocaleTimeString() : message.time}
          </span>
        </div>
        <p className={`text-xs mb-1 line-clamp-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
          {message.preview || message.content || 'No message preview'}
        </p>
        <p className={`text-xs ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
          {message.booking_ref || message.subject || 'Booking reference'}
        </p>
      </div>
      {!message.read && <div className="w-2 h-2 bg-emerald-500 rounded-full flex-shrink-0 mt-2"></div>}
    </div>
  </div>
);

// ==================== PACKAGE CARD COMPONENT (HeroSection-style) ====================
const PackageCard = ({ pkg, darkMode, onView, onBook, isFav = false, onToggleFav, isBooked = false }) => {
  const imageUrl = pkg.image || (pkg.image_urls?.[0]) ||
    'https://images.unsplash.com/photo-1523151164408-6540213bd2c8?auto=format&fit=crop&w=800&q=80';

  // Package prices are stored in USD; show live KES conversion as the
  // headline figure since that's what clients in Kenya actually pay. The
  // rate the hook returns (`usdKes`) is the SELLING rate — i.e. the actual
  // rate a KES-paying client is charged, not the raw mid-market rate — so
  // this number matches what they'll see at checkout.
  //
  // Fixed two pre-existing bugs here:
  //  1. the hook returns `fxLoading`, not `loading` — destructuring
  //     `loading: fxLoading` from it always produced `undefined`, so the
  //     loading branch below never fired.
  //  2. `pkg.price` is a USD figure — it must be converted with
  //     `usdToKes()` before being handed to `fmtKes()`, which only
  //     formats a number that's already in KES. Passing it straight
  //     through was rendering the raw USD number with a "KES" label.
  const { fmtKes, usdToKes, fxLoading } = useFxRate();

  return (
    <div className="group cursor-pointer" onClick={() => onView(pkg)}>
      {/* Image block */}
      <div className="relative aspect-[4/3] rounded-xl overflow-hidden mb-2.5 bg-gray-100">
        <img
          src={imageUrl}
          alt={pkg.name || pkg.title}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
          loading="lazy"
         onError={e => { e.currentTarget.src = 'https://images.unsplash.com/photo-1523151164408-6540213bd2c8?auto=format&fit=crop&w=800&q=80'; }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-black/10 to-transparent" />

        {/* Price */}
        <FlippingPrice pkg={pkg} className="absolute bottom-2 left-2">
          {({ usd, code, color }) => (
            <>
              <div className="flex items-baseline gap-1">
                <span className="text-sm sm:text-base font-bold leading-none" style={{ color: code === 'KE' ? '#fff' : color.soft }}>
                  {fxLoading ? `$${(usd || 0).toLocaleString()}` : fmtKes(usdToKes(usd || 0))}
                </span>
                <span className="text-[10px] text-white/75">/ person</span>
              </div>
              <span className="text-[10px] text-white/65">${(usd || 0).toLocaleString()} USD</span>
              {code === 'KE' && pkg.originalPrice > pkg.price && (
                <span className="text-[10px] text-white/55 line-through block">
                  ${(pkg.originalPrice || 0).toLocaleString()}
                </span>
              )}
            </>
          )}
        </FlippingPrice>


        {/* Duration badge */}
        {pkg.duration > 0 && (
          <div className="absolute top-2 left-2">
            <span className="px-1.5 py-0.5 bg-white/90 backdrop-blur-sm rounded-full text-[10px] sm:text-xs font-medium text-gray-900">
              {pkg.duration}d
            </span>
          </div>
        )}

        {/* Discount badge */}
        {pkg.discount > 0 && (
          <div className="absolute top-2 right-8 sm:right-10">
            <span className="px-1.5 py-0.5 bg-emerald-600 text-white rounded-full text-[10px] sm:text-xs font-semibold">
              -{pkg.discount}%
            </span>
          </div>
        )}

        {/* Heart button */}
        {onToggleFav && (
          <button
            onClick={e => { e.stopPropagation(); onToggleFav(pkg); }}
            className="absolute top-2 right-2 p-1.5 bg-white/90 backdrop-blur-sm rounded-full hover:scale-110 transition-transform"
          >
            <Heart className={`h-3 w-3 ${isFav ? 'fill-red-500 text-red-500' : 'text-gray-600'}`} />
          </button>
        )}

        {/* Rating */}
        {pkg.rating > 0 && (
          <div className="absolute bottom-2 right-2">
            <div className="flex items-center px-1.5 py-0.5 bg-black/60 backdrop-blur-sm rounded-full">
              <Star className="h-2.5 w-2.5 text-amber-400 fill-current" />
              <span className="ml-0.5 text-[10px] font-medium text-white">{pkg.rating}★</span>
            </div>
          </div>
        )}
      </div>

      {/* Text below image */}
      <div className="space-y-1">
        <h3 className={`font-medium line-clamp-1 text-xs sm:text-sm group-hover:text-emerald-700 transition-colors ${darkMode ? 'text-white' : 'text-gray-900'}`}>
          {pkg.title || pkg.name}
        </h3>
        <p className={`text-[10px] sm:text-xs line-clamp-1 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
          {[pkg.distance, pkg.hotelRating, pkg.type && (pkg.type.charAt(0).toUpperCase() + pkg.type.slice(1))].filter(Boolean).join(' · ')}
        </p>
        {pkg.description && (
          <p className={`text-[10px] sm:text-xs line-clamp-2 ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>
            {pkg.description}
          </p>
        )}
        <div className="grid grid-cols-2 gap-1.5 mt-2">
          <button
            onClick={e => { e.stopPropagation(); onView(pkg); }}
            className="px-2 py-1.5 bg-emerald-600 text-white text-xs font-medium rounded-lg hover:bg-emerald-700 active:scale-[0.98] transition-all"
          >
            View Details
          </button>
          {isBooked ? (
            <button
              disabled
              className={`px-2 py-1.5 text-xs font-medium rounded-lg border cursor-not-allowed ${
                darkMode
                  ? 'border-gray-600 text-gray-500 bg-gray-700'
                  : 'border-gray-300 text-gray-400 bg-gray-100'
              }`}
            >
              Already Booked
            </button>
          ) : (
            <button
              onClick={e => { e.stopPropagation(); onBook(pkg); }}
              className={`px-2 py-1.5 text-xs font-medium rounded-lg border active:scale-[0.98] transition-all ${
                darkMode
                  ? 'border-gray-600 text-gray-300 hover:border-emerald-500 hover:text-emerald-400'
                  : 'border-gray-300 text-gray-700 hover:border-emerald-500 hover:text-emerald-600'
              }`}
            >
              Book Now
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

// ==================== FILTER DROPDOWN (popover pill) ====================
const FilterDropdown = ({ label, icon, active, isOpen, onToggle, onClose, darkMode, width = 'w-64', children }) => {
  const ref = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e) => {
      if (ref.current && !ref.current.contains(e.target)) onClose();
    };
    const handleKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('mousedown', handleClick);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClick);
      document.removeEventListener('keydown', handleKey);
    };
  }, [isOpen, onClose]);

  return (
    <div className="relative flex-shrink-0" ref={ref}>
      <button
        onClick={onToggle}
        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-sm font-semibold border transition-colors ${
          active
            ? 'bg-emerald-600 text-white border-emerald-600'
            : darkMode
              ? 'bg-gray-800 text-gray-300 border-gray-700 hover:border-gray-600'
              : 'bg-white text-gray-700 border-gray-300 hover:border-gray-400'
        }`}
      >
        {icon}
        {label}
        <ChevronDown className={`h-3 w-3 transition-transform ${isOpen ? 'rotate-180' : ''}`} />
      </button>

      {isOpen && (
        <div
          className={`absolute left-0 top-full mt-2 ${width} max-w-[85vw] z-30 rounded-2xl border shadow-xl p-3 ${
            darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'
          }`}
        >
          {children}
        </div>
      )}
    </div>
  );
};

const FilterOption = ({ label, selected, onClick, darkMode }) => (
  <button
    onClick={onClick}
    className={`w-full text-left px-3 py-2 rounded-lg text-sm font-medium flex items-center justify-between transition-colors ${
      selected
        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400'
        : darkMode ? 'text-gray-300 hover:bg-gray-700' : 'text-gray-700 hover:bg-gray-50'
    }`}
  >
    <span>{label}</span>
    {selected && <CheckCircle className="h-4 w-4 flex-shrink-0" />}
  </button>
);

// ==================== PACKAGE DISCOVERY SECTION ====================
const PackageDiscovery = ({ darkMode, onPackageSelect, onBook, packages = [], loading = false, error = null, onRetry, favorites = [], onToggleFav, bookings = [], onRequestCustom }) => {
  // Shared with PackageCard's grid view — module-level cache in the hook
  // means this doesn't trigger a second network fetch. Used so the list
  // view shows the same selling-rate KES price as the grid view, instead of
  // the raw USD figure it was showing before.
  const { fmtKes, usdToKes, fxLoading } = useFxRate();
  const navigate = useNavigate();
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState({
    type: 'all',
    location: 'all',
    stars: 'all',
    duration: 'all',
    priceRange: { min: 0, max: 10000 }
  });
  const [sortBy, setSortBy] = useState('newest');
  const [viewMode, setViewMode] = useState('grid');
  const [showMobileFilters, setShowMobileFilters] = useState(false);
  const [priceCeil, setPriceCeil] = useState(10000);
  const [openDropdown, setOpenDropdown] = useState(null); // 'location' | 'rating' | 'duration' | 'price' | null
  const toggleDropdown = (name) => setOpenDropdown(prev => (prev === name ? null : name));

  // Get bookings from context or parent component
  // const { bookings } = useContext(DashboardContext) || { bookings: [] };

  // Helper function to check if package is already booked
  const isPackageBooked = (pkgId) => {
    return bookings.some(b => 
      String(b.package_id) === String(pkgId) && 
      ['confirmed', 'pending'].includes(b.status?.toLowerCase())
    );
  };

  useEffect(() => {
    if (packages.length) {
      const maxPrice = Math.max(...packages.map(p => p.price || 0), 1000);
      const ceil = Math.ceil(maxPrice / 500) * 500;
      setPriceCeil(ceil);
      setFilters(prev => ({ ...prev, priceRange: { ...prev.priceRange, max: ceil } }));
    }
  }, [packages]);

  const filteredAndSorted = useMemo(() => {
    let result = [...packages];

    if (search.trim()) {
      const query = search.toLowerCase();
      result = result.filter(p => 
        (p.name || '').toLowerCase().includes(query) ||
        (p.description || '').toLowerCase().includes(query) ||
        (p.location || '').toLowerCase().includes(query) ||
        (p.agency_name || '').toLowerCase().includes(query)
      );
    }

    if (filters.type !== 'all') {
      result = result.filter(p => p.type === filters.type);
    }

    // Exact-tier match: a package's `location` is one of three coverage
    // combos ("makkah" / "makkah_madinah" / "makkah_madinah_jeddah"), so
    // selecting "Madinah" shows only Makkah+Madinah packages — not
    // Makkah-only ones — and selecting "Jeddah" shows only the full
    // 3-city packages, not every package.
    if (filters.location !== 'all') {
      result = result.filter(p => (p.location || '').toLowerCase() === filters.location);
    }

    if (filters.stars !== 'all') {
      const minStars = parseInt(filters.stars);
      result = result.filter(p => (p.hotelStars || 0) >= minStars);
    }

    if (filters.duration !== 'all') {
      const [min, max] = filters.duration.split('-').map(Number);
      result = result.filter(p => {
        const duration = p.duration || 0;
        return duration >= min && (max ? duration <= max : true);
      });
    }

    result = result.filter(p => {
      const price = p.price || 0;
      return price >= filters.priceRange.min && price <= filters.priceRange.max;
    });

    result.sort((a, b) => {
      switch(sortBy) {
        case 'price-asc': return (a.price || 0) - (b.price || 0);
        case 'price-desc': return (b.price || 0) - (a.price || 0);
        case 'rating': return (b.rating || 0) - (a.rating || 0);
        case 'duration': return (a.duration || 0) - (b.duration || 0);
        default: return new Date(b.created_at || 0) - new Date(a.created_at || 0);
      }
    });

    return result;
  }, [packages, search, filters, sortBy]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.type !== 'all') count++;
    if (filters.location !== 'all') count++;
    if (filters.stars !== 'all') count++;
    if (filters.duration !== 'all') count++;
    if (filters.priceRange.min > 0 || filters.priceRange.max < priceCeil) count++;
    return count;
  }, [filters, priceCeil]);

  const clearFilters = () => {
    setFilters({
      type: 'all',
      location: 'all',
      stars: 'all',
      duration: 'all',
      priceRange: { min: 0, max: priceCeil }
    });
    setSearch('');
    setSortBy('newest');
  };

  const LOCATION_OPTIONS = [
    { id: 'makkah',                label: '📍 Makkah Only' },
    { id: 'makkah_madinah',        label: '📍 Makkah & Madinah' },
    { id: 'makkah_madinah_jeddah', label: '📍 Makkah, Madinah & Jeddah' },
  ];
  const RATING_OPTIONS = [3, 4, 5].map(s => ({ id: s.toString(), label: `${s}+ Stars` }));
  const DURATION_OPTIONS = [
    { id: '1-7',    label: '1–7 Days' },
    { id: '8-14',   label: '8–14 Days' },
    { id: '15-999', label: '15+ Days' },
  ];

  // Chips describing every currently-active filter, each with its own
  // one-click remove — lets people see and undo their filters without
  // opening a dropdown.
  const activeChips = useMemo(() => {
    const chips = [];
    if (filters.type !== 'all') {
      chips.push({
        key: 'type',
        label: filters.type === 'umrah' ? '🕌 Umrah' : '🏕 Hajj',
        onRemove: () => setFilters(prev => ({ ...prev, type: 'all' })),
      });
    }
    if (filters.location !== 'all') {
      chips.push({
        key: 'location',
        label: LOCATION_OPTIONS.find(o => o.id === filters.location)?.label,
        onRemove: () => setFilters(prev => ({ ...prev, location: 'all' })),
      });
    }
    if (filters.stars !== 'all') {
      chips.push({
        key: 'stars',
        label: `★ ${filters.stars}+`,
        onRemove: () => setFilters(prev => ({ ...prev, stars: 'all' })),
      });
    }
    if (filters.duration !== 'all') {
      chips.push({
        key: 'duration',
        label: `⏱ ${DURATION_OPTIONS.find(o => o.id === filters.duration)?.label}`,
        onRemove: () => setFilters(prev => ({ ...prev, duration: 'all' })),
      });
    }
    if (filters.priceRange.min > 0 || filters.priceRange.max < priceCeil) {
      chips.push({
        key: 'price',
        label: `$${filters.priceRange.min.toLocaleString()} – $${filters.priceRange.max.toLocaleString()}`,
        onRemove: () => setFilters(prev => ({ ...prev, priceRange: { min: 0, max: priceCeil } })),
      });
    }
    return chips;
  }, [filters, priceCeil]);

  if (loading) {
    return (
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="animate-pulse">
            <div className={`aspect-[4/3] rounded-xl mb-3 ${darkMode ? 'bg-gray-700' : 'bg-gray-200'}`} />
            <div className={`h-4 rounded w-3/4 mb-2 ${darkMode ? 'bg-gray-700' : 'bg-gray-200'}`} />
            <div className={`h-3 rounded w-1/2 ${darkMode ? 'bg-gray-700' : 'bg-gray-200'}`} />
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className={`text-center py-16 rounded-2xl border ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'}`}>
        <AlertCircle className="h-12 w-12 mx-auto mb-3 text-red-500" />
        <p className={`font-semibold mb-2 ${darkMode ? 'text-white' : 'text-gray-800'}`}>Failed to load packages</p>
        <p className={`text-sm mb-4 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{error}</p>
        <button 
          onClick={onRetry}
          className="px-5 py-2 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700 flex items-center gap-2 mx-auto"
        >
          <RefreshCw className="h-4 w-4" /> Retry
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className={`sticky top-0 z-10 -mx-1 px-1 pb-3 pt-1 ${darkMode ? 'bg-gray-900' : 'bg-gray-50'}`}>
        <div className="flex items-center gap-2 mb-3">
          <div className="relative flex-1">
            <Search className={`absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 ${darkMode ? 'text-gray-500' : 'text-gray-400'}`} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search packages by name, destination, or agency..."
              className={`w-full pl-9 pr-8 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                darkMode 
                  ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-500' 
                  : 'bg-white border-gray-200 text-gray-900 placeholder-gray-400'
              }`}
            />
            {search && (
              <button onClick={() => setSearch('')} className="absolute right-3 top-1/2 -translate-y-1/2">
                <X className="h-4 w-4 text-gray-400 hover:text-gray-600" />
              </button>
            )}
          </div>
          
          <div className={`flex rounded-xl border overflow-hidden flex-shrink-0 ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
            <button onClick={() => setViewMode('grid')} className={`p-2.5 transition-colors ${viewMode === 'grid' ? 'bg-emerald-600 text-white' : darkMode ? 'bg-gray-800 text-gray-400' : 'bg-white text-gray-500'}`}>
              <Grid className="h-4 w-4" />
            </button>
            <button onClick={() => setViewMode('list')} className={`p-2.5 transition-colors ${viewMode === 'list' ? 'bg-emerald-600 text-white' : darkMode ? 'bg-gray-800 text-gray-400' : 'bg-white text-gray-500'}`}>
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Desktop / tablet filter bar — grouped dropdowns instead of a wall
            of pills. Wraps onto a second line at narrower widths rather
            than clipping, since popovers need visible overflow. */}
        <div className="hidden lg:flex flex-wrap items-center gap-2">
          {/* Trip type — segmented control, one visual unit instead of two loose pills */}
          <div className={`inline-flex rounded-xl border p-0.5 flex-shrink-0 ${darkMode ? 'border-gray-700 bg-gray-800' : 'border-gray-200 bg-white'}`}>
            {[
              { id: 'all', label: 'All trips' },
              { id: 'umrah', label: '🕌 Umrah' },
              { id: 'hajj', label: '🏕 Hajj' },
            ].map(opt => (
              <button
                key={opt.id}
                onClick={() => setFilters(prev => ({ ...prev, type: opt.id }))}
                className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${
                  filters.type === opt.id
                    ? 'bg-emerald-600 text-white'
                    : darkMode ? 'text-gray-300 hover:bg-gray-700' : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <FilterDropdown
            label="Location" icon={<MapPin className="h-3.5 w-3.5" />}
            active={filters.location !== 'all'}
            isOpen={openDropdown === 'location'}
            onToggle={() => toggleDropdown('location')}
            onClose={() => setOpenDropdown(null)}
            darkMode={darkMode} width="w-72"
          >
            {/* Exact-tier match: selecting Madinah shows only Makkah+Madinah
                packages, selecting Jeddah shows only full 3-city packages. */}
            <FilterOption label="All locations" selected={filters.location === 'all'} darkMode={darkMode}
              onClick={() => { setFilters(prev => ({ ...prev, location: 'all' })); setOpenDropdown(null); }} />
            {LOCATION_OPTIONS.map(opt => (
              <FilterOption key={opt.id} label={opt.label} selected={filters.location === opt.id} darkMode={darkMode}
                onClick={() => { setFilters(prev => ({ ...prev, location: opt.id })); setOpenDropdown(null); }} />
            ))}
          </FilterDropdown>

          <FilterDropdown
            label="Rating" icon={<Star className="h-3.5 w-3.5" />}
            active={filters.stars !== 'all'}
            isOpen={openDropdown === 'rating'}
            onToggle={() => toggleDropdown('rating')}
            onClose={() => setOpenDropdown(null)}
            darkMode={darkMode} width="w-48"
          >
            <FilterOption label="Any rating" selected={filters.stars === 'all'} darkMode={darkMode}
              onClick={() => { setFilters(prev => ({ ...prev, stars: 'all' })); setOpenDropdown(null); }} />
            {RATING_OPTIONS.map(opt => (
              <FilterOption key={opt.id} label={opt.label} selected={filters.stars === opt.id} darkMode={darkMode}
                onClick={() => { setFilters(prev => ({ ...prev, stars: opt.id })); setOpenDropdown(null); }} />
            ))}
          </FilterDropdown>

          <FilterDropdown
            label="Duration" icon={<Clock className="h-3.5 w-3.5" />}
            active={filters.duration !== 'all'}
            isOpen={openDropdown === 'duration'}
            onToggle={() => toggleDropdown('duration')}
            onClose={() => setOpenDropdown(null)}
            darkMode={darkMode} width="w-48"
          >
            <FilterOption label="Any length" selected={filters.duration === 'all'} darkMode={darkMode}
              onClick={() => { setFilters(prev => ({ ...prev, duration: 'all' })); setOpenDropdown(null); }} />
            {DURATION_OPTIONS.map(opt => (
              <FilterOption key={opt.id} label={opt.label} selected={filters.duration === opt.id} darkMode={darkMode}
                onClick={() => { setFilters(prev => ({ ...prev, duration: opt.id })); setOpenDropdown(null); }} />
            ))}
          </FilterDropdown>

          <FilterDropdown
            label="Price" icon={<span className="text-xs font-bold">$</span>}
            active={filters.priceRange.min > 0 || filters.priceRange.max < priceCeil}
            isOpen={openDropdown === 'price'}
            onToggle={() => toggleDropdown('price')}
            onClose={() => setOpenDropdown(null)}
            darkMode={darkMode} width="w-72"
          >
            <div className="space-y-3 px-1 py-1">
              <div className="flex justify-between text-sm font-semibold">
                <span>${filters.priceRange.min.toLocaleString()}</span>
                <span>${filters.priceRange.max.toLocaleString()}</span>
              </div>
              <div className="space-y-2">
                <input type="range" min={0} max={priceCeil} value={filters.priceRange.min}
                  onChange={(e) => setFilters(prev => ({ ...prev, priceRange: { ...prev.priceRange, min: Math.min(parseInt(e.target.value), prev.priceRange.max) } }))}
                  className="w-full accent-emerald-600" />
                <input type="range" min={0} max={priceCeil} value={filters.priceRange.max}
                  onChange={(e) => setFilters(prev => ({ ...prev, priceRange: { ...prev.priceRange, max: Math.max(parseInt(e.target.value), prev.priceRange.min) } }))}
                  className="w-full accent-emerald-600" />
              </div>
            </div>
          </FilterDropdown>

          {activeFilterCount > 0 && (
            <button onClick={clearFilters} className="flex-shrink-0 flex items-center gap-1 px-3 py-2 rounded-xl text-sm font-semibold text-red-500 border border-red-200 hover:bg-red-50">
              <X className="h-3.5 w-3.5" /> Clear all
            </button>
          )}

          <div className="flex-1" />

          <div className="relative flex-shrink-0">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className={`appearance-none pl-3 pr-7 py-2 rounded-xl border text-sm font-semibold cursor-pointer ${
              sortBy !== 'newest' ? 'bg-emerald-600 text-white border-emerald-600' : darkMode ? 'bg-gray-800 text-gray-300 border-gray-700' : 'bg-white text-gray-700 border-gray-300'
            }`}>
              <option value="newest">Latest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
              <option value="duration">Shortest Duration</option>
            </select>
            <ChevronDown className={`absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 pointer-events-none ${sortBy !== 'newest' ? 'text-white' : ''}`} />
          </div>
        </div>

        {/* Mobile filter trigger — a single button opens the full sheet
            below, instead of a horizontally-scrolling wall of pills. */}
        <div className="flex lg:hidden items-center gap-2">
          <button onClick={() => setShowMobileFilters(true)} className={`flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-sm font-semibold ${darkMode ? 'bg-gray-800 border-gray-700 text-gray-200' : 'bg-white border-gray-200 text-gray-700'} shadow-sm`}>
            <SlidersHorizontal className="h-4 w-4" />
            Filters
            {activeFilterCount > 0 && <span className="w-4 h-4 bg-emerald-600 text-white text-[10px] rounded-full flex items-center justify-center">{activeFilterCount}</span>}
          </button>

          <div className="relative flex-shrink-0">
            <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className={`appearance-none pl-3 pr-7 py-2.5 rounded-xl border text-sm font-semibold cursor-pointer ${
              sortBy !== 'newest' ? 'bg-emerald-600 text-white border-emerald-600' : darkMode ? 'bg-gray-800 text-gray-300 border-gray-700' : 'bg-white text-gray-700 border-gray-300'
            }`}>
              <option value="newest">Latest</option>
              <option value="price-asc">Price: Low to High</option>
              <option value="price-desc">Price: High to Low</option>
              <option value="rating">Top Rated</option>
              <option value="duration">Shortest Duration</option>
            </select>
            <ChevronDown className={`absolute right-2 top-1/2 -translate-y-1/2 h-3 w-3 pointer-events-none ${sortBy !== 'newest' ? 'text-white' : ''}`} />
          </div>
        </div>

        {/* Active-filter chips — only appear once something is actually
            selected, keeping the bar itself calm by default. */}
        {activeChips.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 mt-2.5">
            {activeChips.map(chip => (
              <span key={chip.key} className={`inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 rounded-full text-xs font-semibold ${darkMode ? 'bg-emerald-900/40 text-emerald-300' : 'bg-emerald-50 text-emerald-700'}`}>
                {chip.label}
                <button onClick={chip.onRemove} className="p-0.5 rounded-full hover:bg-black/10">
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
            <button onClick={clearFilters} className={`text-xs font-semibold underline ${darkMode ? 'text-gray-400 hover:text-gray-200' : 'text-gray-500 hover:text-gray-700'}`}>
              Clear all
            </button>
          </div>
        )}

        <p className={`text-xs mt-2 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
          <span className="font-semibold text-emerald-600">{filteredAndSorted.length}</span> packages found
        </p>
      </div>

      {showMobileFilters && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-black/40" onClick={() => setShowMobileFilters(false)} />
          <div className={`fixed right-0 top-0 bottom-0 w-80 max-w-[90vw] overflow-y-auto shadow-2xl ${darkMode ? 'bg-gray-900 text-white' : 'bg-white'}`}>
            <div className={`sticky top-0 p-4 border-b flex items-center justify-between bg-inherit ${darkMode ? 'border-gray-800' : 'border-gray-100'}`}>
              <h3 className="font-bold text-lg">Filters</h3>
              <button onClick={() => setShowMobileFilters(false)} className={`p-2 rounded-lg ${darkMode ? 'hover:bg-gray-800' : 'hover:bg-gray-100'}`}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="p-4 space-y-6">
              <div>
                <label className="block text-sm font-medium mb-2">Trip type</label>
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'all', label: 'All trips' },
                    { id: 'umrah', label: '🕌 Umrah' },
                    { id: 'hajj', label: '🏕 Hajj' },
                  ].map(opt => (
                    <button key={opt.id} onClick={() => setFilters(prev => ({ ...prev, type: opt.id }))}
                      className={`px-3 py-2 rounded-xl text-sm font-semibold border ${
                        filters.type === opt.id ? 'bg-emerald-600 text-white border-emerald-600' : darkMode ? 'bg-gray-800 text-gray-300 border-gray-700' : 'bg-white text-gray-700 border-gray-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Locations</label>
                <div className="flex flex-wrap gap-2">
                  {LOCATION_OPTIONS.map(opt => (
                    <button
                      key={opt.id}
                      onClick={() => setFilters(prev => ({ ...prev, location: prev.location === opt.id ? 'all' : opt.id }))}
                      className={`px-3 py-2 rounded-xl text-sm font-semibold border ${
                        filters.location === opt.id ? 'bg-emerald-600 text-white border-emerald-600' : darkMode ? 'bg-gray-800 text-gray-300 border-gray-700' : 'bg-white text-gray-700 border-gray-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Rating</label>
                <div className="flex flex-wrap gap-2">
                  {RATING_OPTIONS.map(opt => (
                    <button key={opt.id} onClick={() => setFilters(prev => ({ ...prev, stars: prev.stars === opt.id ? 'all' : opt.id }))}
                      className={`px-3 py-2 rounded-xl text-sm font-semibold border flex items-center gap-1 ${
                        filters.stars === opt.id ? 'bg-emerald-600 text-white border-emerald-600' : darkMode ? 'bg-gray-800 text-gray-300 border-gray-700' : 'bg-white text-gray-700 border-gray-300'
                      }`}
                    >
                      <Star className="h-3 w-3 fill-current" /> {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Duration</label>
                <div className="flex flex-wrap gap-2">
                  {DURATION_OPTIONS.map(opt => (
                    <button key={opt.id} onClick={() => setFilters(prev => ({ ...prev, duration: prev.duration === opt.id ? 'all' : opt.id }))}
                      className={`px-3 py-2 rounded-xl text-sm font-semibold border ${
                        filters.duration === opt.id ? 'bg-emerald-600 text-white border-emerald-600' : darkMode ? 'bg-gray-800 text-gray-300 border-gray-700' : 'bg-white text-gray-700 border-gray-300'
                      }`}
                    >
                      ⏱ {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium mb-2">Price range</label>
                <div className="space-y-2">
                  <div className="flex justify-between text-sm">
                    <span>${filters.priceRange.min.toLocaleString()}</span>
                    <span>${filters.priceRange.max.toLocaleString()}</span>
                  </div>
                  <input type="range" min={0} max={priceCeil} value={filters.priceRange.min} onChange={(e) => setFilters(prev => ({ ...prev, priceRange: { ...prev.priceRange, min: Math.min(parseInt(e.target.value), prev.priceRange.max) } }))} className="w-full accent-emerald-600" />
                  <input type="range" min={0} max={priceCeil} value={filters.priceRange.max} onChange={(e) => setFilters(prev => ({ ...prev, priceRange: { ...prev.priceRange, max: Math.max(parseInt(e.target.value), prev.priceRange.min) } }))} className="w-full accent-emerald-600" />
                </div>
              </div>

              <div className="flex gap-2">
                {activeFilterCount > 0 && (
                  <button onClick={clearFilters} className={`flex-1 py-3 font-semibold rounded-xl border ${darkMode ? 'border-gray-700 text-gray-300' : 'border-gray-300 text-gray-700'}`}>
                    Clear all
                  </button>
                )}
                <button onClick={() => setShowMobileFilters(false)} className="flex-1 py-3 bg-emerald-600 text-white font-semibold rounded-xl hover:bg-emerald-700">
                  Show {filteredAndSorted.length} results
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {filteredAndSorted.length === 0 ? (
        <div className={`text-center py-16 rounded-2xl border ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'}`}>
          <Search className="h-12 w-12 mx-auto mb-3 text-gray-300" />
          <p className={`font-semibold mb-1 ${darkMode ? 'text-white' : 'text-gray-800'}`}>No packages found</p>
          <p className={`text-sm mb-4 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Try adjusting your filters</p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button onClick={clearFilters} className="px-5 py-2 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700">Clear Filters</button>
            <button onClick={onRequestCustom} className="px-5 py-2 bg-amber-500 text-white text-sm rounded-lg hover:bg-amber-600 inline-flex items-center gap-1.5">
              <Sparkles className="h-4 w-4" />Request a custom package
            </button>
          </div>
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
          {filteredAndSorted.map(pkg => (
            <PackageCard
              key={pkg.id}
              pkg={pkg}
              darkMode={darkMode}
              onView={onPackageSelect || (p => navigate(createPackagePath(p)))}
              onBook={onBook || (p => navigate(createPackagePath(p)))}
              isFav={favorites.some(f => String(f.id) === String(pkg.id))}
              onToggleFav={onToggleFav}
              isBooked={isPackageBooked(pkg.id)}
            />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredAndSorted.map(pkg => (
            <div key={pkg.id} onClick={() => onPackageSelect?.(pkg) || navigate(createPackagePath(pkg))} className={`flex rounded-2xl overflow-hidden border cursor-pointer transition-all hover:shadow-md ${
              darkMode ? 'bg-gray-800 border-gray-700 hover:border-emerald-600' : 'bg-white border-gray-100 hover:border-emerald-300'
            }`}>
              <div className="w-32 h-28 flex-shrink-0 overflow-hidden relative">
                <img src={pkg.image} alt={pkg.name} className="w-full h-full object-cover" loading="lazy" />
              </div>
              <div className="flex-1 p-3.5 min-w-0">
                <div className="flex items-start justify-between gap-2 mb-1">
                  <h3 className={`font-semibold text-sm truncate ${darkMode ? 'text-white' : 'text-gray-900'}`}>{pkg.name}</h3>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <FlippingPrice pkg={pkg} onDark={false} className="text-right">
                      {({ usd, code, color }) => (
                        <>
                          <span className="font-bold text-sm block" style={{ color: color.solid }}>
                            {fxLoading ? `$${(usd || 0).toLocaleString()}` : fmtKes(usdToKes(usd || 0))}
                          </span>
                          <span className={`text-[10px] block ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>
                            ${(usd || 0).toLocaleString()} USD
                          </span>
                        </>
                      )}
                    </FlippingPrice>
                    {onToggleFav && (
                      <button
                        onClick={(e) => { e.stopPropagation(); onToggleFav(pkg); }}
                        className={`p-1 rounded-full transition-colors ${
                          favorites.some(f => String(f.id) === String(pkg.id))
                            ? 'text-red-500'
                            : darkMode ? 'text-gray-500 hover:text-red-400' : 'text-gray-400 hover:text-red-500'
                        }`}
                        title={favorites.some(f => String(f.id) === String(pkg.id)) ? 'Remove from favourites' : 'Save to favourites'}
                      >
                        <Heart className={`h-4 w-4 ${favorites.some(f => String(f.id) === String(pkg.id)) ? 'fill-current' : ''}`} />
                      </button>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-gray-500 mb-1.5">
                  <span className="flex items-center gap-1"><MapPin className="h-3 w-3" /> {formatLocation(pkg.location)}</span>
                  <span className="flex items-center gap-1"><Clock className="h-3 w-3" /> {pkg.duration}d</span>
                  <span className="flex items-center gap-1"><Star className="h-3 w-3 text-amber-400 fill-current" /> {pkg.rating}★</span>
                  <span className={`px-1.5 py-0.5 rounded text-xs font-medium ${pkg.type === 'hajj' ? 'bg-amber-100 text-amber-700' : 'bg-emerald-100 text-emerald-700'}`}>{pkg.type?.toUpperCase()}</span>
                </div>
                {pkg.description && <p className={`text-xs line-clamp-2 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{pkg.description}</p>}
              </div>
            </div>
          ))}
        </div>
      )}

      {filteredAndSorted.length > 0 && (
        <div className={`mt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border p-4 ${darkMode ? 'bg-amber-900/20 border-amber-800' : 'bg-amber-50 border-amber-100'}`}>
          <div>
            <p className={`font-semibold text-sm ${darkMode ? 'text-amber-200' : 'text-amber-900'}`}>Can't find what you're looking for?</p>
            <p className={`text-xs ${darkMode ? 'text-amber-300/80' : 'text-amber-700'}`}>Tell us your dates, hotels and budget and agents will send you offers.</p>
          </div>
          <button onClick={onRequestCustom} className="px-4 py-2 bg-amber-500 text-white text-sm font-semibold rounded-lg hover:bg-amber-600 inline-flex items-center justify-center gap-1.5 flex-shrink-0">
            <Sparkles className="h-4 w-4" />Request custom package
          </button>
        </div>
      )}
    </div>
  );
};

// ==================== WHATSAPP-STYLE MESSAGES VIEW ====================
const MessagesView = ({ bookings, user, darkMode, onExplore }) => {
  const [selectedBooking, setSelectedBooking] = useState(null);

  // On mobile, when a chat is selected it goes full-screen; back button returns to list
  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;

  const getStatusColor = (status) => {
    switch (status?.toLowerCase()) {
      case 'confirmed': return 'bg-emerald-100 text-emerald-700';
      case 'pending':   return 'bg-amber-100 text-amber-700';
      case 'completed': return 'bg-blue-100 text-blue-700';
      case 'cancelled': return 'bg-red-100 text-red-700';
      default:          return 'bg-gray-100 text-gray-600';
    }
  };

  if (bookings.length === 0) {
    return (
      <div className={`rounded-2xl border p-12 text-center ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
        <MessageCircle className="h-12 w-12 text-gray-300 mx-auto mb-3" />
        <p className={`font-medium mb-1 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>No active bookings</p>
        <p className="text-sm text-gray-400 mb-4">Book a package to start messaging with agents</p>
        <button onClick={onExplore} className="px-4 py-2 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700">Explore Packages</button>
      </div>
    );
  }

  // ── Conversation list item ────────────────────────────────────────────────
  const ConversationItem = ({ booking }) => {
    const pkgName  = booking.package?.name || 'Umrah Package';
    const agentName = booking.package?.agent_name || booking.agency_name || 'Travel Agent';
    const isSelected = selectedBooking?.id === booking.id;
    const initial = agentName.charAt(0).toUpperCase();

    return (
      <button
        onClick={() => setSelectedBooking(booking)}
        className={`w-full flex items-center gap-3 px-4 py-3.5 text-left transition-colors border-b last:border-b-0
          ${isSelected
            ? darkMode ? 'bg-emerald-900/40 border-l-2 border-l-emerald-500' : 'bg-emerald-50 border-l-2 border-l-emerald-500'
            : darkMode ? 'hover:bg-gray-700/50 border-gray-700' : 'hover:bg-gray-50 border-gray-100'
          }`}
      >
        {/* Avatar */}
        <div className={`w-11 h-11 rounded-full flex-shrink-0 flex items-center justify-center text-base font-bold
          ${darkMode ? 'bg-emerald-700 text-white' : 'bg-emerald-100 text-emerald-700'}`}>
          {initial}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between mb-0.5">
            <span className={`font-semibold text-sm truncate ${darkMode ? 'text-white' : 'text-gray-900'}`}>
              {agentName}
            </span>
            <span className={`text-[10px] px-2 py-0.5 rounded-full flex-shrink-0 ml-2 ${getStatusColor(booking.status)}`}>
              {booking.status?.toUpperCase()}
            </span>
          </div>
          <p className={`text-xs truncate ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
            {pkgName}
          </p>
        </div>

        {/* Chevron */}
        <ChevronRight className={`h-4 w-4 flex-shrink-0 ${darkMode ? 'text-gray-600' : 'text-gray-300'}`} />
      </button>
    );
  };

  // ── Chat pane header ──────────────────────────────────────────────────────
  const ChatHeader = () => {
    if (!selectedBooking) return null;
    const agentName = selectedBooking.package?.agent_name || selectedBooking.agency_name || 'Travel Agent';
    const pkgName   = selectedBooking.package?.name || 'Umrah Package';
    return (
      <div className={`flex items-center gap-3 px-4 py-3 border-b flex-shrink-0
        ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
        {/* Back button — visible on mobile only */}
        <button
          onClick={() => setSelectedBooking(null)}
          className={`md:hidden p-1.5 rounded-lg transition-colors ${darkMode ? 'hover:bg-gray-700 text-gray-300' : 'hover:bg-gray-100 text-gray-600'}`}
        >
          <ChevronLeft className="h-5 w-5" />
        </button>

        <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0
          ${darkMode ? 'bg-emerald-700 text-white' : 'bg-emerald-100 text-emerald-700'}`}>
          {agentName.charAt(0)}
        </div>
        <div className="flex-1 min-w-0">
          <p className={`font-semibold text-sm leading-tight truncate ${darkMode ? 'text-white' : 'text-gray-900'}`}>
            {agentName}
          </p>
          <p className={`text-xs truncate ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
            {pkgName}
          </p>
        </div>
      </div>
    );
  };

  // ── Empty chat placeholder ────────────────────────────────────────────────
  const EmptyChat = () => (
    <div className={`flex-1 flex flex-col items-center justify-center gap-3 ${darkMode ? 'bg-gray-900' : 'bg-gray-50'}`}>
      <div className={`w-20 h-20 rounded-2xl flex items-center justify-center ${darkMode ? 'bg-gray-800' : 'bg-emerald-50'}`}>
        <MessageCircle className={`h-10 w-10 ${darkMode ? 'text-gray-600' : 'text-emerald-300'}`} />
      </div>
      <p className={`font-semibold ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Select a conversation</p>
      <p className={`text-sm ${darkMode ? 'text-gray-500' : 'text-gray-400'}`}>Choose a booking from the left to open the chat</p>
    </div>
  );

  return (
    <div className={`rounded-2xl border overflow-hidden flex
      ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}
      h-[calc(100vh-10rem)] min-h-[500px]`}
    >
      {/* ── Left pane: conversation list ── */}
      <div className={`
        flex-shrink-0 border-r flex flex-col
        ${darkMode ? 'border-gray-700 bg-gray-800' : 'border-gray-200 bg-white'}
        ${selectedBooking ? 'hidden md:flex md:w-72 lg:w-80' : 'flex w-full md:w-72 lg:w-80'}
      `}>
        {/* List header */}
        <div className={`px-4 py-3.5 border-b flex-shrink-0 ${darkMode ? 'border-gray-700' : 'border-gray-100'}`}>
          <h2 className={`font-bold text-base ${darkMode ? 'text-white' : 'text-gray-900'}`}>Messages</h2>
          <p className={`text-xs mt-0.5 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>{bookings.length} conversation{bookings.length !== 1 ? 's' : ''}</p>
        </div>

        {/* Scrollable list */}
        <div className="flex-1 overflow-y-auto">
          {bookings.map(booking => (
            <ConversationItem key={booking.id} booking={booking} />
          ))}
        </div>
      </div>

      {/* ── Right pane: chat ── */}
      <div className={`
        flex-1 flex flex-col min-w-0
        ${!selectedBooking ? 'hidden md:flex' : 'flex'}
      `}>
        {selectedBooking ? (
          <>
            <ChatHeader />
            <div className="flex-1 min-h-0">
              <MessagesPanel
                booking={selectedBooking}
                currentUserId={user?.id}
                darkMode={darkMode}
                fullHeight
              />
            </div>
          </>
        ) : (
          <EmptyChat />
        )}
      </div>
    </div>
  );
};

// ==================== MAIN CLIENT DASHBOARD ====================
const ClientDashboard = ({ user, onLogout }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { toasts, showToast, removeToast } = useToast();
  const [activeTab, setActiveTab] = useState(() => {
    // If user was just redirected back from a successful payment, land on bookings
    if (sessionStorage.getItem('booking_just_confirmed')) {
      sessionStorage.removeItem('booking_just_confirmed');
      return 'bookings';
    }
    // Deep-link from /custom-package after sign-in
    if (new URLSearchParams(location.search).get('tab') === 'custom') return 'custom';
    // Deep-link from the hero, and waiting-list emails and WhatsApp messages
    if (new URLSearchParams(location.search).get('tab') === 'waitlist') return 'waitlist';
    // Deep-link from payment-plan emails / the Paystack return page
    if (new URLSearchParams(location.search).get('tab') === 'plans') return 'plans';
    return 'packages';
  });
  // "Request a quote" links open the custom request form, also from inside the dashboard.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('tab') === 'custom' && params.get('quote')) setActiveTab('custom');
    if (params.get('tab') === 'waitlist') setActiveTab('waitlist');
  }, [location.search]);
  const alerts = useCustomRequestAlerts({ pageOpen: activeTab === 'custom' });
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [darkMode, setDarkMode] = useState(() => {
    const saved = localStorage.getItem('darkMode');
    return saved ? JSON.parse(saved) : false;
  });
  const [currentUser, setCurrentUser] = useState(user);
  const emailVerified = isEmailVerified(currentUser || user);
  
  const [bookings, setBookings] = useState([]);
  const [messages, setMessages] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState({ bookings: true, messages: true, favorites: true, stats: true });
  const [stats, setStats] = useState({ activeBookings: 0, favorites: 0, pastJourneys: 0, rewardPoints: 0 });

  const { packages: availablePackages, loading: packagesLoading, error: packagesError, refetch: refetchPackages } = usePackages(showToast);

  useEffect(() => {
    setCurrentUser(user);
  }, [user]);

  useEffect(() => {
    localStorage.setItem('darkMode', JSON.stringify(darkMode));
    if (darkMode) document.documentElement.classList.add('dark');
    else document.documentElement.classList.remove('dark');
  }, [darkMode]);

  // ── Session guard: redirect to login if user disappears (token expired) ────
  // isMounted ref prevents a false redirect on the very first render before
  // App.jsx's initAuth() has resolved and passed the user prop down.
  const isMounted = React.useRef(false);
  useEffect(() => {
    if (!isMounted.current) {
      isMounted.current = true;
      return; // skip first render — user prop may not be set yet
    }
    if (!user?.id) {
      // TEMPORARY DIAGNOSTIC — remove once the redirect bug is confirmed fixed.
      // eslint-disable-next-line no-console
      
      // eslint-disable-next-line no-console
      
      navigate('/', { replace: true });
    }
  }, [user?.id, navigate]);

  // ── Role guard: agents manage/sell packages, they don't book them.
  // Bounces them to their own dashboard so an agent account can never sit
  // inside the client experience — whether they land here via a stale
  // link, a shared /client/dashboard URL, or HeroSection's "Book Now"
  // handler (which navigates here without checking role first).
  useEffect(() => {
    if (user?.role === 'agent') {
      navigate('/agent/dashboard', { replace: true });
    }
  }, [user?.role, navigate]);

  const refreshEmailStatus = async () => {
    try {
      const res = await request({ method: 'get', url: '/auth/me' });
      const refreshedUser = res?.data?.data?.user;
      if (!refreshedUser) return;
      setCurrentUser(refreshedUser);
      userStore.set(refreshedUser);
    } catch {
      // Keep dashboard locked until backend confirms verification.
    }
  };

    // If there's no user, immediately clear loading states so nothing spins forever
  useEffect(() => {
    if (!user?.id) {
      setLoading({ bookings: false, messages: false, favorites: false, stats: false });
    }
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;

    // ── Fetch favourites from backend ─────────────────────────────────────────
    const fetchFavourites = async () => {
      try {
        const favData = await getFavourites();
        // Backend returns: { success, favourites: Package[], packageIds: string[] }
        const rawFavs = favData.favourites ?? [];
        const favList = rawFavs.map(normalise);
        setFavorites(favList);
        setStats(prev => ({ ...prev, favorites: favList.length }));
      } catch (err) {
        
        showToast('Failed to load favourites', 'error');
      } finally {
        setLoading(prev => ({ ...prev, favorites: false, stats: false }));
      }
    };

    // ── Fetch bookings from backend ───────────────────────────────────────────
    const fetchBookings = async () => {
      try {
        const res = await request({ method: 'get', url: '/bookings/my' });
        const raw = res?.data?.bookings ?? [];
        setBookings(raw);
        // Update stats: active = confirmed/pending, past = completed
        const active = raw.filter(b => ['confirmed', 'pending'].includes(b.status?.toLowerCase())).length;
        const past   = raw.filter(b => b.status?.toLowerCase() === 'completed').length;
        const rewardPoints = computeRewardPoints(raw);
        setStats(prev => ({ ...prev, activeBookings: active, pastJourneys: past, rewardPoints }));

        // Required-details check — covers contact, next-of-kin, AND the
        // Umrah ID photo (see onboarding.controller.js:getMissingOnboarding).
        // This is the single auto-popup source for post-booking requirements;
        // it re-fires on every login until every active booking is complete.
        try {
          const missingDetails = await checkMissingDetails();
          const missingIds = new Set(missingDetails.map((m) => m.bookingId));

          if (!autoDetailsPromptShown.current && missingIds.size > 0) {
            const target = raw.find(
              (b) => ['confirmed', 'pending'].includes(b.status?.toLowerCase()) && missingIds.has(b.id)
            );
            if (target) {
              autoDetailsPromptShown.current = true;
              setPostBookingTarget(target);
            }
          }
        } catch (detailsErr) {
          
        }
      } catch (err) {
        
        showToast('Could not load bookings', 'error');
      } finally {
        setLoading(prev => ({ ...prev, bookings: false }));
      }
    };

    // ── Fetch unread message count ────────────────────────────────────────────
    const fetchUnreadCount = async () => {
      try {
        const res = await request({ method: 'get', url: '/messages/count/unread' });
        setUnreadCount(res?.data?.count ?? 0);
      } catch (err) {
        
      } finally {
        setLoading(prev => ({ ...prev, messages: false }));
      }
    };

    fetchFavourites();
    fetchBookings();
    fetchUnreadCount();

    // ── Realtime: increment badge instantly when a new message arrives ────────
    if (!supabase) return;
    const channel = supabase
      .channel(`client-unread-${user.id}`)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `client_id=eq.${user.id}` },
        ({ new: msg }) => {
          if (msg?.sender_id !== user.id) setUnreadCount(prev => prev + 1);
        }
      )
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [user?.id, showToast]);

  const menuItems = [
    { id: 'overview', icon: LayoutDashboard, label: 'Overview', count: 0 },
    { id: 'bookings', icon: Calendar, label: 'My Bookings', count: bookings.length },
    { id: 'favorites', icon: Heart, label: 'Favorites', count: favorites.length },
    { id: 'messages', icon: MessageCircle, label: 'Messages', count: unreadCount },
    { id: 'passports', icon: Shield, label: 'My Passports', count: 0 },
    { id: 'plans', icon: Wallet, label: 'Payment Plans', count: 0 },
    { id: 'packages', icon: Home, label: 'Discover Packages', count: 0 },
    { id: 'custom', icon: Sparkles, label: 'Custom Request', count: alerts.customUnread },
    { id: 'waitlist', icon: Clock, label: 'Umrah Waiting List', count: 0 },
    { id: 'savings', icon: KshIcon, label: 'Lipa Mdogo Mdogo', count: 0 },
    { id: 'settings', icon: Settings, label: 'Settings', count: 0 }
  ];

  // 'savings' lives on its own page — the menu item is just a link there.
  useEffect(() => {
    if (activeTab === 'savings') {
      setActiveTab('overview');
      navigate('/lipa-mdogo-mdogo');
    }
  }, [activeTab, navigate]);

  // Finish any "take me back there after sign-in" intent (e.g. a pilgrim who
  // tapped Lipa Mdogo Mdogo, confirmed their email, then signed in later).
  useEffect(() => {
    const next = consumePostAuthRedirect(userStore.get());
    if (next && next !== location.pathname + location.search) navigate(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [bookingPkg, setBookingPkg] = useState(null);
  const [bookingInitialTravelers, setBookingInitialTravelers] = useState(null);

  const handleViewPackage = (pkg) => navigate(createPackagePath(pkg));
  const handleBookPackage = useCallback(async (pkg, options = {}) => {
    if (!user?.id) {
      showToast('Your session has expired. Please sign in to book.', 'error');
      setTimeout(() => { onLogout?.(); navigate('/'); }, 1500);
      return;
    }

    // Check if user already has a confirmed/pending booking
    const existing = bookings.find(b =>
      String(b.package_id) === String(pkg.id) &&
      ['confirmed', 'pending'].includes(b.status?.toLowerCase())
    );
    if (existing) {
      showToast('You have already booked this package', 'info');
      return;
    }

    // Open the booking flow — BookingFlow itself checks passport verification
    // status for this package first and shows the passport step automatically
    // if it isn't verified yet, before ever reaching payment.
    setBookingInitialTravelers(options.initialTravelers || null);
    setBookingPkg(pkg);
  }, [bookings, navigate, onLogout, showToast, user?.id]);
  const handleViewBooking = (booking) => navigate(
    createPackagePath(booking.package_id ?? booking.package?.id, booking.package?.name || booking.package?.title),
    { state: { fromBooking: true, booking } }
  );
  const handleAddTraveler = useCallback((booking) => {
    const packageId = booking?.package_id ?? booking?.package?.id;
    if (!packageId) {
      showToast('Package details unavailable for this booking.', 'error');
      return;
    }

    const sourcePkg = booking?.package ?? {};
    const normalizedPkg = normalise({
      id: packageId,
      name: sourcePkg.name,
      description: sourcePkg.description,
      image_urls: sourcePkg.image_urls,
      image: sourcePkg.image,
      duration: sourcePkg.duration,
      package_type: sourcePkg.package_type,
      location: sourcePkg.location,
      makkah_hotel_distance: sourcePkg.makkah_hotel_distance,
      makkah_hotel_rating: sourcePkg.makkah_hotel_rating,
      agencyName: sourcePkg.agent_name ?? booking?.agency_name,
      price: sourcePkg.price_per_person ?? sourcePkg.price,
      price_tiers: sourcePkg.price_tiers,
      country_pricing: sourcePkg.country_pricing,
      available_seats: sourcePkg.available_seats,
      average_rating: sourcePkg.average_rating,
    });

    setBookingPkg(normalizedPkg);
    showToast('Add another traveler for this package.', 'info');
  }, [showToast]);

  // Attempts the "continue an unfinished booking" resume exactly once per
  // dashboard mount. Without resumeAttemptedRef, this effect re-runs every
  // time bookingPkg changes — including the moment the user closes
  // BookingFlow (bookingPkg: pkg → null) — which would read the still-there
  // persisted flow and immediately reopen the exact booking they just
  // closed, in a loop the user could never escape.
  const resumeAttemptedRef = useRef(false);
  useEffect(() => {
    if (resumeAttemptedRef.current) return;
    if (!user?.id || bookingPkg) return;
    if (packagesLoading) return; // wait for packages before deciding — but don't mark "attempted" yet
    resumeAttemptedRef.current = true;       // one decision per mount, whatever the outcome
    const pending = readPendingBookingFlow(user.id);
    if (!pending?.packageId) return;
    const pendingPkg = availablePackages?.find((candidate) => String(candidate.id) === String(pending.packageId));
    if (!pendingPkg) {
      getPackageById(pending.packageId).then((res) => handleBookPackage(normalise(res.package))).catch(() => {});
      return;
    }
    showToast(`We found your unfinished booking for ${pending.packageTitle || 'this package'}. Continuing from where you left off.`, 'info');
    handleBookPackage(pendingPkg);
  }, [availablePackages, packagesLoading, bookingPkg, handleBookPackage, showToast, user?.id]);

  // ── Deep-link: HeroSection's "Book Now" sends guests here as
  // /client/dashboard?bookPackage=<id> once they're logged in. Open the
  // booking flow for that package as soon as it's available, then strip the
  // param so refresh/back doesn't reopen it.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const pkgId = params.get('bookPackage');
    if (!pkgId || packagesLoading) return;
    const readCount = (key) => {
      const n = Number(params.get(key));
      return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
    };
    const initialTravelers = {
      adult: Math.max(1, readCount('adults')),
      child: readCount('children'),
      minor_child: readCount('minor_children'),
      infant: readCount('infants'),
    };

    const pkg = availablePackages.find(p => String(p.id) === String(pkgId));
    navigate(location.pathname, { replace: true }); // strip the query param either way

    if (pkg) {
      handleBookPackage(pkg, { initialTravelers });
    } else {
      // Private custom-offer packages are never in the public list.
      getPackageById(pkgId)
        .then((res) => handleBookPackage(normalise(res.package), { initialTravelers }))
        .catch(() => showToast('That package could not be found.', 'error'));
    }
  }, [location.search, packagesLoading, availablePackages]); // eslint-disable-line react-hooks/exhaustive-deps

  // isFavourited — checks by id (compare as strings to handle mixed types)
  const isFavourited = (pkgId) =>
    favorites.some(f => String(f.id) === String(pkgId));

  // Unified toggle — works for both adding and removing from any tab
  const handleToggleFavourite = async (pkg) => {
    if (!user?.id) {
      showToast('Please sign in to save favourites', 'info');
      return;
    }
    const alreadySaved = isFavourited(pkg.id);
    const original = [...favorites];

    // Optimistic update
    if (alreadySaved) {
      setFavorites(prev => prev.filter(f => String(f.id) !== String(pkg.id)));
      setStats(prev => ({ ...prev, favorites: Math.max(0, prev.favorites - 1) }));
    } else {
      const normPkg = normalise(pkg);
      setFavorites(prev => [normPkg, ...prev]);
      setStats(prev => ({ ...prev, favorites: prev.favorites + 1 }));
    }

    try {
      await toggleFavourite(pkg.id);
      showToast(alreadySaved ? 'Removed from favourites' : 'Saved to favourites', 'success');
    } catch (err) {
      // Revert on failure
      setFavorites(original);
      setStats(prev => ({ ...prev, favorites: original.length }));
      showToast('Failed to update favourites', 'error');
    }
  };

  // Kept for the explicit "remove" button in the Favorites tab
  const handleUnfavourite = (pkg) => handleToggleFavourite(pkg);

  // ── WhatsApp number capture (Google sign-ups never get a phone number
  // from Google — this asks directly, once per login, as soon as the
  // dashboard has a user and knows their profile has no number on file).
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);
  const whatsappPromptShown = React.useRef(false);

  // "Later" snoozes the prompt for a few days instead of re-asking every login.
  const WHATSAPP_SNOOZE_KEY = `whatsapp_prompt_snoozed_until:${user?.id || ''}`;
  const WHATSAPP_SNOOZE_MS = 3 * 24 * 60 * 60 * 1000;

  useEffect(() => {
    if (!user?.id || whatsappPromptShown.current) return;
    if (!currentUser) return;
    if (currentUser.phone) return; // number already on file

    try {
      if (Number(localStorage.getItem(WHATSAPP_SNOOZE_KEY)) > Date.now()) return;
    } catch { /* storage unavailable — fall through */ }

    // The cached login user can be missing `phone` even when the profile has
    // one (older sessions / backends didn't include it), which made this
    // prompt reappear on every login even after the number was saved. Ask the
    // server for the real profile before deciding.
    whatsappPromptShown.current = true;
    request({ method: 'get', url: '/auth/me' })
      .then((res) => {
        const fresh = res?.data?.data?.user;
        if (fresh?.phone) {
          const merged = { ...currentUser, ...fresh };
          setCurrentUser(merged);
          userStore.set(merged);
          window.dispatchEvent(new Event('auth:user-updated'));
          return;
        }
        setShowWhatsAppModal(true);
      })
      .catch(() => { /* can't confirm — don't nag */ });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, currentUser]);

  // ── Post-booking details modal (contacts / next-of-kin / passport photo) ──
  // { id, package_id, package } of the booking still missing one of these.
  const [postBookingTarget, setPostBookingTarget] = useState(null);
  const [bookingsMissingDetails, setBookingsMissingDetails] = useState(new Set());

  // Never auto-pops more than once per login, same pattern as the face photo nudge.
  const autoDetailsPromptShown = React.useRef(false);

  const checkMissingDetails = useCallback(async () => {
    try {
      const res = await request({ method: 'get', url: '/onboarding/missing' });
      const missing = res?.data?.bookingsMissingDetails ?? [];
      setBookingsMissingDetails(new Set(missing.map((m) => m.bookingId)));
      return missing;
    } catch (err) {
      
      return [];
    }
  }, []);

  const refreshBookings = useCallback(async () => {
    try {
      const res = await request({ method: 'get', url: '/bookings/my' });
      const raw = res?.data?.bookings ?? [];
      setBookings(raw);
      const active = raw.filter(b => ['confirmed', 'pending'].includes(b.status?.toLowerCase())).length;
      const past   = raw.filter(b => b.status?.toLowerCase() === 'completed').length;
      const rewardPoints = computeRewardPoints(raw);
      setStats(prev => ({ ...prev, activeBookings: active, pastJourneys: past, rewardPoints }));
    } catch (err) {
      
    }
  }, []);

  const handleBookingSuccess = useCallback(async (newBooking) => {
    // BookingFlow calls onSuccess() (this function) then onClose() itself
    // right after payment succeeds — this just needs to react to that.
    await refreshBookings();
    checkMissingDetails();
    showToast('Package booked successfully! 🎉', 'success');
    setActiveTab('bookings');

    // Immediately send the client to the required-details modal — contacts,
    // next-of-kin, and passport photo. This is the "redirected right after
    // payment" step; it doesn't wait for the next login. bookingPkg is still
    // set here because BookingFlow calls onSuccess() before onClose().
    const target = newBooking?.id
      ? newBooking
      : bookingPkg
        ? { id: newBooking?.id, package_id: bookingPkg.id, package: bookingPkg }
        : null;
    if (target) setPostBookingTarget(target);
  }, [showToast, refreshBookings, checkMissingDetails, bookingPkg]);

  const handleLogout = () => {
    localStorage.removeItem('userData');
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
    localStorage.removeItem('packages_cache');
    localStorage.removeItem('packages_cache_time');
    userStore.clear();
    onLogout?.();
    navigate('/');
  };

  const renderContent = () => {
    switch(activeTab) {
      case 'overview':
        return (
          <div className="space-y-6">
            <div className="bg-gradient-to-r from-emerald-600 to-teal-600 rounded-2xl p-6 text-white">
              <h2 className="text-xl sm:text-2xl font-bold mb-2 text-center sm:text-left">Welcome back, {user?.firstName || user?.name || 'Pilgrim'}! 🎉</h2>
              <p className="text-emerald-100 text-sm sm:text-base mb-4">May your journey to the Holy Lands be blessed and fulfilling.</p>
              <button onClick={() => setActiveTab('packages')} className="px-4 py-2 bg-white text-emerald-600 text-sm font-semibold rounded-lg hover:shadow-lg">Explore Packages →</button>
            </div>

            <WaitlistOverviewCard darkMode={darkMode} onOpen={() => setActiveTab('waitlist')} />

            <button onClick={() => navigate('/lipa-mdogo-mdogo')} className={`w-full flex items-center gap-4 rounded-2xl border p-4 text-left transition hover:shadow-md ${darkMode ? 'border-gray-800 bg-gray-900' : 'border-amber-200 bg-gradient-to-r from-amber-50 to-emerald-50'}`}>
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white"><KshIcon className="h-6 w-6" /></span>
              <span className="flex-1">
                <span className={`block font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Lipa Mdogo Mdogo — save for Umrah little by little</span>
                <span className={`block text-sm ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>Deposit any amount by M-Pesa or card and book your package when you're ready.</span>
              </span>
              <ChevronRight className="h-5 w-5 text-emerald-600" />
            </button>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <StatCard icon={Calendar} label="Active Bookings" value={stats.activeBookings || bookings.length} color="from-emerald-500 to-teal-600" darkMode={darkMode} loading={loading.bookings} />
              <StatCard icon={Heart} label="Favorites" value={stats.favorites} color="from-red-500 to-pink-600" darkMode={darkMode} loading={loading.favorites} />
              <StatCard icon={Clock} label="Past Journeys" value={stats.pastJourneys} color="from-blue-500 to-indigo-600" darkMode={darkMode} loading={loading.bookings} />
              <StatCard icon={Award} label="Reward Points" value={stats.rewardPoints.toLocaleString()} color="from-amber-500 to-orange-600" darkMode={darkMode} loading={loading.stats} />
            </div>

            <div className={`rounded-2xl border overflow-hidden ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
              <div className={`p-4 border-b ${darkMode ? 'border-gray-700' : 'border-gray-200'} flex items-center justify-between`}>
                <h3 className={`font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Upcoming Journeys</h3>
                <button onClick={() => setActiveTab('bookings')} className="text-emerald-600 text-sm font-medium">View all</button>
              </div>
              <div className="p-4">
                {bookings.length === 0 ? (
                  <div className="text-center py-8"><p className="text-gray-500">No bookings yet</p><button onClick={() => setActiveTab('packages')} className="mt-2 text-emerald-600 text-sm font-medium">Explore packages →</button></div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {bookings.slice(0, 2).map(booking => (
                      <BookingCard
                        key={booking.id}
                        booking={booking}
                        darkMode={darkMode}
                        onView={handleViewBooking}
                        onCompleteDetails={bookingsMissingDetails.has(booking.id)
                          ? (b) => setPostBookingTarget(b)
                          : undefined}
                      />
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className={`rounded-2xl border overflow-hidden ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
              <div className={`p-4 border-b ${darkMode ? 'border-gray-700' : 'border-gray-200'} flex items-center justify-between`}>
                <h3 className={`font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Recent Messages</h3>
                <button onClick={() => setActiveTab('messages')} className="text-emerald-600 text-sm font-medium">View all</button>
              </div>
              <div className="divide-y divide-gray-200 dark:divide-gray-700">
                {messages.length === 0 ? (
                  <div className="text-center py-8"><p className="text-gray-500">No messages yet</p></div>
                ) : (
                  messages.slice(0, 2).map(message => <MessageCard key={message.id} message={message} darkMode={darkMode} />)
                )}
              </div>
            </div>
          </div>
        );

      case 'bookings':
        {
          const totalBookings = bookings.length;
          const totalTravelers = bookings.reduce((sum, booking) => sum + getTravelerCount(booking), 0);
          const totalPaid = bookings.reduce((sum, booking) => sum + Number(booking?.amount_paid ?? 0), 0);

        return (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className={`text-xl font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>My Bookings</h2>
              <button
                onClick={refreshBookings}
                className="flex items-center gap-1.5 px-3 py-1.5 text-sm text-emerald-600 border border-emerald-200 rounded-lg hover:bg-emerald-50 transition-colors"
              >
                <RefreshCw className="h-4 w-4" /> Refresh
              </button>
            </div>

            {bookings.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className={`rounded-xl border p-3 ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
                  <p className="text-xs text-gray-500 mb-1">Total Bookings</p>
                  <p className={`text-xl font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>{totalBookings}</p>
                </div>
                <div className={`rounded-xl border p-3 ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
                  <p className="text-xs text-gray-500 mb-1">Total Travelers</p>
                  <p className={`text-xl font-bold ${darkMode ? 'text-white' : 'text-gray-900'}`}>{totalTravelers}</p>
                </div>
                <div className={`rounded-xl border p-3 ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
                  <p className="text-xs text-gray-500 mb-1">Amount Paid</p>
                  <p className="text-xl font-bold text-emerald-600">KES {totalPaid.toLocaleString()}</p>
                </div>
              </div>
            )}

            <p className={`text-xs ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
              Existing packages cannot be booked twice from discovery. Use <span className="font-semibold">Add Person</span> on a booking card to book for another traveler on the same package.
            </p>

            {loading.bookings ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className={`rounded-2xl overflow-hidden border animate-pulse ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-100'}`}>
                    <div className={`h-40 ${darkMode ? 'bg-gray-700' : 'bg-gray-200'}`} />
                    <div className="p-4 space-y-3">
                      <div className={`h-4 rounded w-3/4 ${darkMode ? 'bg-gray-700' : 'bg-gray-200'}`} />
                      <div className={`h-3 rounded w-1/2 ${darkMode ? 'bg-gray-700' : 'bg-gray-200'}`} />
                    </div>
                  </div>
                ))}
              </div>
            ) : bookings.length === 0 ? (
              <div className={`rounded-2xl border p-12 text-center ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
                <Calendar className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className={`font-medium mb-1 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>No bookings yet</p>
                <p className={`text-sm mb-4 ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>Your confirmed bookings will appear here after payment</p>
                <button onClick={() => setActiveTab('packages')} className="mt-2 px-5 py-2 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700">Explore Packages</button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {bookings.map(booking => (
                  <BookingCard
                    key={booking.id}
                    booking={booking}
                    darkMode={darkMode}
                    onView={handleViewBooking}
                    onAddTraveler={handleAddTraveler}
                    onCompleteDetails={bookingsMissingDetails.has(booking.id)
                      ? (b) => setPostBookingTarget(b)
                      : undefined}
                  />
                ))}
              </div>
            )}
          </div>
        );
        }

      case 'favorites':
        return (
          <div className="space-y-4">
            <h2 className={`text-xl font-bold text-center sm:text-left ${darkMode ? 'text-white' : 'text-gray-900'}`}>Favorite Packages</h2>
            {favorites.length === 0 ? (
              <div className={`rounded-2xl border p-12 text-center ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
                <Heart className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className={`${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>You haven't saved any packages yet</p>
                <button onClick={() => setActiveTab('packages')} className="mt-4 px-4 py-2 bg-emerald-600 text-white text-sm rounded-lg hover:bg-emerald-700">Explore Packages</button>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
                {favorites.map(pkg => (
                  <PackageCard
                    key={pkg.id}
                    pkg={pkg}
                    darkMode={darkMode}
                    onView={handleViewPackage}
                    onBook={handleBookPackage}
                    isFav={true}
                    onToggleFav={handleUnfavourite}
                    isBooked={bookings.some(b => String(b.package_id) === String(pkg.id) && ['confirmed', 'pending'].includes(b.status?.toLowerCase()))}
                  />
                ))}
              </div>
            )}
          </div>
        );

      case 'messages':
        return <MessagesView bookings={bookings} user={user} darkMode={darkMode} onExplore={() => setActiveTab('packages')} />;

      case 'packages':
        return <PackageDiscovery darkMode={darkMode} onPackageSelect={handleViewPackage} onBook={handleBookPackage} packages={availablePackages} loading={packagesLoading} error={packagesError} onRetry={refetchPackages}         favorites={favorites} onToggleFav={handleToggleFavourite} bookings={bookings} onRequestCustom={() => setActiveTab('custom')} />;

      case 'passports':
        return <MyPassportsPanel user={user} darkMode={darkMode} />;

      case 'plans':
        return <PaymentPlansTab darkMode={darkMode} packages={availablePackages} onBrowse={() => setActiveTab('packages')} />;

      case 'custom':
        return <CustomPackageRequest darkMode={darkMode} user={currentUser || user} latestReplyId={alerts.latestCustomId} bookedPackageIds={bookings.filter((b) => ['confirmed', 'completed'].includes(b.status?.toLowerCase())).map((b) => String(b.package_id))} onSent={alerts.refresh} />;

      case 'waitlist':
        return <WaitlistTab user={currentUser || user} darkMode={darkMode} onPhoneSaved={(phone) => {
          const merged = { ...(currentUser || user), phone };
          setCurrentUser(merged);
          userStore.set(merged);
          window.dispatchEvent(new Event('auth:user-updated'));
          setShowWhatsAppModal(false);
        }} />;

      case 'settings':
        return (
          <div className="space-y-4">
            <h2 className={`text-xl font-bold text-center sm:text-left ${darkMode ? 'text-white' : 'text-gray-900'}`}>Settings</h2>
            <div className={`rounded-2xl border p-6 ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
              <div className="space-y-4">
                <div><label className={`block text-sm font-medium mb-2 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Full Name</label><input type="text" defaultValue={`${user?.firstName || user?.name || ''} ${user?.lastName || ''}`} className={`w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2 focus:ring-emerald-500 ${darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-200 text-gray-900'}`} /></div>
                <div><label className={`block text-sm font-medium mb-2 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Email</label><input type="email" defaultValue={user?.email || ''} className={`w-full px-4 py-2 rounded-lg border focus:outline-none focus:ring-2 focus:ring-emerald-500 ${darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-200 text-gray-900'}`} /></div>
                <div><label className={`block text-sm font-medium mb-2 ${darkMode ? 'text-gray-300' : 'text-gray-700'}`}>Dark Mode</label><button onClick={() => setDarkMode(!darkMode)} className={`px-4 py-2 rounded-lg border flex items-center gap-2 ${darkMode ? 'bg-gray-700 border-gray-600 text-white' : 'bg-white border-gray-200 text-gray-900'}`}>{darkMode ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}{darkMode ? 'Light Mode' : 'Dark Mode'}</button></div>
                <button className="px-4 py-2 bg-emerald-600 text-white rounded-lg hover:bg-emerald-700">Save Changes</button>
              </div>
            </div>
          </div>
        );

      default: return null;
    }
  };

  // Placed after every hook above (rules-of-hooks), right before the render
  // — the effect above fires the actual navigate(), this just stops an
  // agent's browser from painting the client dashboard for a frame first.
  if (user?.role === 'agent') return null;

  return (
    <div className={`min-h-screen ${darkMode ? 'bg-gray-900' : 'bg-gray-50'}`}>
      {toasts.map(toast => <Toast key={toast.id} message={toast.message} type={toast.type} onClose={() => removeToast(toast.id)} />)}

      {/* Mobile Menu Button — now lives inside the header, removed from here */}

      {/* Mobile Menu Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div className="fixed inset-0 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
          <div className={`fixed left-0 top-0 bottom-0 w-80 max-w-[85vw] overflow-y-auto ${darkMode ? 'bg-gray-900' : 'bg-white'}`}>
            <div className="p-6 border-b border-gray-200">
              <div className="flex items-center justify-between mb-4"><h2 className="text-xl font-bold">Menu</h2><button onClick={() => setMobileMenuOpen(false)} className="p-2 hover:bg-gray-100 rounded-lg"><X className="h-5 w-5" /></button></div>
              <div className="flex items-center space-x-3">
                <div className="w-12 h-12 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold text-lg">{user?.firstName?.charAt(0) || user?.name?.charAt(0) || 'U'}</div>
                <div><h3 className="font-semibold">{user?.firstName || user?.name || 'User'} {user?.lastName || ''}</h3><p className="text-xs text-gray-500">{user?.email || ''}</p></div>
              </div>
            </div>
            <nav className="p-4">
              {menuItems.map(item => (
                <button key={item.id} onClick={() => { setActiveTab(item.id); setMobileMenuOpen(false); if (item.id === 'messages') setUnreadCount(0); }} className={`w-full flex items-center justify-between px-4 py-3 rounded-xl mb-1 transition-all ${activeTab === item.id ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white' : darkMode ? 'text-gray-400 hover:bg-gray-800' : 'text-gray-600 hover:bg-gray-100'}`}>
                  <div className="flex items-center space-x-3"><item.icon className="h-5 w-5" /><span className="font-medium">{item.label}</span></div>
                  {item.count > 0 && <span className={`px-2 py-1 rounded-full text-xs ${activeTab === item.id ? 'bg-white/20 text-white' : darkMode ? 'bg-gray-800 text-gray-300' : 'bg-gray-200 text-gray-600'}`}>{item.count}</span>}
                </button>
              ))}
              <button onClick={handleLogout} className={`w-full flex items-center space-x-3 px-4 py-3 rounded-xl mt-2 transition-colors ${darkMode ? 'text-gray-400 hover:bg-gray-800 hover:text-red-400' : 'text-gray-600 hover:bg-red-50 hover:text-red-600'}`}><LogOut className="h-5 w-5" /><span className="font-medium">Logout</span></button>
            </nav>
          </div>
        </div>
      )}

      {/* Desktop Sidebar — icon-only by default, expands on hover */}
      <div
        className={`hidden lg:flex fixed inset-y-0 left-0 z-30 flex-col transition-all duration-300 ease-in-out group/sidebar
          ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} border-r
          w-16 hover:w-64`}
      >
        {/* User avatar */}
        <div className={`flex items-center px-3 py-5 border-b overflow-hidden ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
          <div className="relative flex-shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold text-sm">
              {user?.firstName?.charAt(0) || user?.name?.charAt(0) || 'U'}
            </div>
            <div className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 border-2 border-white rounded-full" />
          </div>
          {/* Revealed on hover */}
          <div className="ml-3 opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-200 whitespace-nowrap overflow-hidden">
            <p className={`font-semibold text-sm leading-tight ${darkMode ? 'text-white' : 'text-gray-900'}`}>
              {user?.firstName || user?.name || 'User'} {user?.lastName || ''}
            </p>
            <p className={`text-xs truncate max-w-[140px] ${darkMode ? 'text-gray-400' : 'text-gray-500'}`}>
              {user?.email || ''}
            </p>
          </div>
        </div>

        {/* Nav items */}
        <nav className="flex-1 overflow-y-auto py-3 space-y-1 px-2">
          {menuItems.map(item => (
            <button
              key={item.id}
              onClick={() => { setActiveTab(item.id); if (item.id === 'messages') setUnreadCount(0); }}
              title={item.label}
              className={`w-full flex items-center rounded-xl transition-all duration-200 px-2.5 py-2.5
                ${activeTab === item.id
                  ? 'bg-gradient-to-r from-emerald-500 to-teal-500 text-white shadow-md'
                  : darkMode
                    ? 'text-gray-400 hover:bg-gray-700 hover:text-white'
                    : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
                }`}
            >
              <item.icon className="h-5 w-5 flex-shrink-0" />
              <span className="ml-3 text-sm font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-200 overflow-hidden">
                {item.label}
              </span>
              {item.count > 0 && (
                <span className={`ml-auto text-xs px-1.5 py-0.5 rounded-full flex-shrink-0 opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-200
                  ${activeTab === item.id ? 'bg-white/20 text-white' : darkMode ? 'bg-gray-700 text-gray-300' : 'bg-gray-200 text-gray-600'}`}>
                  {item.count}
                </span>
              )}
            </button>
          ))}
        </nav>

        {/* Logout */}
        <div className={`px-2 py-3 border-t ${darkMode ? 'border-gray-700' : 'border-gray-200'}`}>
          <button
            onClick={handleLogout}
            title="Logout"
            className={`w-full flex items-center px-2.5 py-2.5 rounded-xl transition-colors
              ${darkMode ? 'text-gray-400 hover:bg-gray-700 hover:text-red-400' : 'text-gray-600 hover:bg-red-50 hover:text-red-600'}`}
          >
            <LogOut className="h-5 w-5 flex-shrink-0" />
            <span className="ml-3 text-sm font-medium whitespace-nowrap opacity-0 group-hover/sidebar:opacity-100 transition-opacity duration-200 overflow-hidden">
              Logout
            </span>
          </button>
        </div>
      </div>

      {/* Main Content — offset by collapsed sidebar width (w-16 = 4rem) */}
      <div className="lg:ml-16">
        <header className={`sticky top-0 z-20 ${darkMode ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'} border-b`}>
          <div className="px-4 sm:px-6 lg:px-8 py-4">
            <div className="flex items-center gap-3">
              {/* Hamburger — only on mobile, inside header so title can account for it */}
              <button
                onClick={() => setMobileMenuOpen(true)}
                className={`lg:hidden flex-shrink-0 p-2 rounded-lg transition-colors ${darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-100'}`}
              >
                <Menu className={`h-5 w-5 ${darkMode ? 'text-gray-300' : 'text-gray-600'}`} />
              </button>

              {/* Title — centered on mobile, left-aligned on desktop */}
              <h1 className={`flex-1 text-center lg:text-left text-lg sm:text-xl font-semibold truncate ${darkMode ? 'text-white' : 'text-gray-900'}`}>
                {menuItems.find(item => item.id === activeTab)?.label}
              </h1>

              {/* Right actions */}
              <div className="flex items-center gap-2 flex-shrink-0">
                <button onClick={() => setDarkMode(!darkMode)} className={`p-2 rounded-lg transition-colors ${darkMode ? 'hover:bg-gray-700' : 'hover:bg-gray-100'}`}>
                  {darkMode ? <Sun className="h-5 w-5 text-gray-300" /> : <Moon className="h-5 w-5 text-gray-600" />}
                </button>
                <NotificationsBell
                  feed={alerts}
                  darkMode={darkMode}
                  onOpenItem={(n) => { if (!n.read_at) alerts.markRead([n.id]); if (isCustomRequestNote(n)) setActiveTab('custom'); else if (String(n.type || '').startsWith('waitlist')) setActiveTab('waitlist'); else if (String(n.type || '').startsWith('passport')) setActiveTab('passports'); }}
                />
                <div className="hidden sm:flex items-center gap-2 ml-1">
                  <span className={`text-sm font-medium ${darkMode ? 'text-white' : 'text-gray-900'}`}>{user?.firstName || user?.name || 'User'}</span>
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white font-bold text-sm">
                    {user?.firstName?.charAt(0) || user?.name?.charAt(0) || 'U'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </header>
        <main
          className={`p-4 sm:p-6 lg:p-8 transition-all ${emailVerified ? '' : 'pointer-events-none blur-[2px] select-none'}`}
          aria-hidden={!emailVerified}
        >
          {renderContent()}
        </main>
        {!emailVerified && <EmailVerificationBanner user={currentUser || user} darkMode={darkMode} blocking onVerified={refreshEmailStatus} />}
        <footer className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-gray-200 py-2 px-4">
          <div className="flex items-center justify-around">
            {menuItems.slice(0, 4).map(item => (
              <button key={item.id} onClick={() => { setActiveTab(item.id); if (item.id === 'messages') setUnreadCount(0); }} className={`flex flex-col items-center p-2 relative ${activeTab === item.id ? 'text-emerald-600' : 'text-gray-500'}`}>
                <item.icon className="h-5 w-5" /><span className="text-xs mt-1">{item.label}</span>
                {item.count > 0 && <span className="absolute -top-1 right-0 w-4 h-4 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">{item.count}</span>}
              </button>
            ))}
          </div>
        </footer>
        <div className="lg:hidden h-16"></div>
      </div>

      {/* ── Booking Modal ── */}
      {bookingPkg && (
        <BookingFlow
          pkg={bookingPkg}
          initialTravelers={bookingInitialTravelers}
          user={user}
          onClose={() => { setBookingPkg(null); setBookingInitialTravelers(null); }}
          onSuccess={handleBookingSuccess}
          onRequireAuth={() => {
            setBookingPkg(null);
            setBookingInitialTravelers(null);
            showToast('Your session has expired. Please sign in to book.', 'error');
            onLogout?.();
          }}
        />
      )}

      {/* ── WhatsApp Number Modal ──────────────────────────────────────────────
           Shown once per login whenever the profile has no phone number on
           file — covers Google sign-ups (Google never shares a phone number)
           without needing to detect the auth provider. Takes priority over
           the post-booking details modal below so they never stack.
      ── */}
      {/* The waiting list form asks for the number itself. */}
      {showWhatsAppModal && activeTab !== 'waitlist' && (
        <WhatsAppNumberModal
          onSaved={(updatedUser) => {
            if (updatedUser) {
              // Merge so login-only fields (emailVerified, etc.) aren't lost,
              // and tell App.jsx so its copy of the user has the phone too —
              // otherwise the next remount of this dashboard re-asks.
              const merged = { ...(currentUser || {}), ...updatedUser };
              setCurrentUser(merged);
              userStore.set(merged);
              window.dispatchEvent(new Event('auth:user-updated'));
            }
            setShowWhatsAppModal(false);
            showToast('WhatsApp number saved', 'success');
          }}
          onSkip={() => {
            try { localStorage.setItem(WHATSAPP_SNOOZE_KEY, String(Date.now() + WHATSAPP_SNOOZE_MS)); } catch { /* ignore */ }
            setShowWhatsAppModal(false);
          }}
        />
      )}

      {/* ── Post-Booking Details Modal ───────────────────────────────────────
           Contacts (email + mobile), next-of-kin (name + mobile), and the
           passport photo — shown immediately after a successful payment, and
           re-shown on later logins (or via the "Complete Required Details"
           button on BookingCard) until all three are on file. The passport
           step still goes through the existing OCR verification endpoint —
           nothing about that scan is changed here.
      ── */}
      {postBookingTarget && !showWhatsAppModal && (
        <PostBookingModal
          booking={postBookingTarget}
          user={user}
          onClose={() => setPostBookingTarget(null)}
          onComplete={() => {
            setPostBookingTarget(null);
            setBookingsMissingDetails(prev => {
              const next = new Set(prev);
              next.delete(postBookingTarget.id);
              return next;
            });
          }}
        />
      )}

    </div>
  );
};

export default ClientDashboard;
// Package payment plans ("pay in bits": card via Paystack, M-Pesa via Daraja). Goes through api.js
// `request`, so the bearer token, auto-refresh and same-origin proxy apply.
import { request } from '../api';

const unwrap = (r) => r.data;

export const getPlanConfig = ({ packageId, travelers } = {}) =>
  request({
    method: 'get',
    url: '/deposit-plans/config',
    params: packageId ? { packageId, ...(travelers ? { travelers: JSON.stringify(travelers) } : {}) } : {},
  }).then(unwrap);

export const listPlans = () => request({ method: 'get', url: '/deposit-plans' }).then(unwrap);
export const getPlan = (id) => request({ method: 'get', url: `/deposit-plans/${id}` }).then(unwrap);
export const createPlan = ({ packageId, travelers }) =>
  request({ method: 'post', url: '/deposit-plans', data: { packageId, travelers } }).then(unwrap);
// card → { mode: 'card', authorizationUrl } · mpesa → { mode: 'mpesa', reference } (STK prompt sent)
export const startPlanDeposit = (planId, { amountKes, channel, phone, cardRegion }) =>
  request({
    method: 'post', url: `/deposit-plans/${planId}/deposits`,
    data: { amountKes, channel, ...(phone ? { phone } : {}), ...(cardRegion ? { cardRegion } : {}) },
  }).then(unwrap);
export const verifyPlanDeposit = (reference) =>
  request({ method: 'post', url: '/deposit-plans/deposits/verify', data: { reference } }).then(unwrap);
export const transferPlan = (planId, { packageId, travelers }) =>
  request({ method: 'post', url: `/deposit-plans/${planId}/transfer`, data: { packageId, travelers } }).then(unwrap);

export async function downloadPlanReceipt(txId, receiptNo) {
  const res = await request({ method: 'get', url: `/deposit-plans/transactions/${txId}/receipt`, responseType: 'blob' });
  const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${receiptNo || 'receipt'}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const planError = (err, fallback = 'Something went wrong. Please try again.') => {
  const d = err?.data || err?.response?.data;
  return d?.message || d?.error || err?.message || fallback;
};

export const fmtKes = (n) => `KES ${Math.round(Number(n) || 0).toLocaleString('en-KE')}`;
export const fmtDate = (d) => (d
  ? new Date(`${String(d).slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  : '—');

/** Holding fee on top of a principal: mirrors the backend (rounded up, whole KES). */
export const feeFor = (principal, pct) => {
  const p = Math.round(Number(principal) || 0);
  const fee = Math.ceil((p * Number(pct || 0)) / 100);
  return { principal: p, fee, total: p + fee };
};

/**
 * M-Pesa transaction fee for an amount, from the bands the server sends
 * (config.mpesaFeeBands). Newest band containing the amount wins, like the
 * server. null = no band (the server will refuse the payment).
 */
export const mpesaFeeFor = (principal, bands) => {
  const p = Math.round(Number(principal) || 0);
  const band = (bands || [])
    .filter((x) => x.min <= p && p <= x.max)
    .sort((a, b) => new Date(b.from) - new Date(a.from))[0];
  return band ? { principal: p, fee: band.fee, total: p + band.fee } : null;
};

// Remember where the pilgrim was going while they are on Paystack.
const KEY = 'um_plan_checkout';
export const rememberCheckout = (info) => { try { sessionStorage.setItem(KEY, JSON.stringify({ ...info, at: Date.now() })); } catch { /* private mode */ } };
export const recallCheckout = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { return null; } };
export const forgetCheckout = () => { try { sessionStorage.removeItem(KEY); } catch { /* ignore */ } };

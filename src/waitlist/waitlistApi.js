// The Umrah waiting list: API calls and the labels its screens share.
import { request, tokenStore, userStore } from '../api';

export const WAITLIST_PAGE = '/umrah-waitlist';
export const WAITLIST_TAB = '/client/dashboard?tab=waitlist';

const data = (r) => r.data;
export const getWaitlist = () => request({ method: 'get', url: '/waitlist' }).then(data);
export const saveWaitlist = (body) => request({ method: 'put', url: '/waitlist', data: body }).then(data);
/** Joining without an account: opens one and signs in. Returns the user. */
export async function joinWaitlist(body) {
  const r = data(await request({ method: 'post', url: '/waitlist/join', data: body }));
  tokenStore.set(r.accessToken);
  localStorage.setItem('refresh_token', r.refreshToken);
  userStore.set(r.user);
  return r.user;
}
/** `{ required: false }` when codes are not set up on the server. */
export const sendPhoneCode = (phone) => request({ method: 'post', url: '/waitlist/code', data: { phone } }).then(data);
export const checkPhoneCode = (phone, code) => request({ method: 'post', url: '/waitlist/code/check', data: { phone, code } }).then(data);
/** The link in our email and WhatsApp message. */
export const openWaitlistLink = (token) => request({ method: 'post', url: '/waitlist/open', data: { token } }).then(data);
export const requestWaitlistLink = (email) => request({ method: 'post', url: '/waitlist/link', data: { email } }).then(data);
export const createPassword = (password) => request({ method: 'post', url: '/waitlist/password', data: { password } }).then(data);
export const leaveWaitlist = () => request({ method: 'delete', url: '/waitlist' }).then(data);
export const savePassport = (index, body) => request({ method: 'put', url: `/waitlist/passports/${index}`, data: body }).then(data);
export const removePassport = (index) => request({ method: 'delete', url: `/waitlist/passports/${index}` }).then(data);
export async function scanPassport(index, file) {
  const form = new FormData();
  form.append('passport', await shrinkPhoto(file), 'passport.jpg');
  // Reading a passport takes a few seconds, longer when many are waiting.
  return request({ method: 'post', url: `/waitlist/passports/${index}/scan`, data: form, timeout: 120_000 }).then(data);
}

export const apiMessage = (e, fallback) => e?.response?.data?.message || e?.response?.data?.error || fallback;

/** Phone photos are often over the 8 MB limit: send a smaller JPEG that is still sharp enough to read. */
async function shrinkPhoto(file, max = 2400) {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    if (scale === 1 && file.type === 'image/jpeg' && file.size < 4 * 1024 * 1024) return file;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return (await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9))) || file;
  } catch { return file; }
}

/** "2 adults, 1 child" */
export const travellersText = (e) => [[e.adults, 'adult', 'adults'], [e.children, 'child', 'children'], [e.infants, 'infant', 'infants']]
  .filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(', ');

/** The next 18 months as [value, label]. */
export function monthOptions(from = new Date()) {
  return Array.from({ length: 18 }, (_, i) => {
    const d = new Date(from.getFullYear(), from.getMonth() + i, 1);
    const value = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    return [value, whenLabel(value)];
  });
}
export function whenLabel(value) {
  if (value === 'asap') return 'As soon as Umrah reopens';
  if (value === 'unsure') return 'Not sure yet';
  const [y, m] = String(value).split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}

export const money = (amount, currency) => `${currency === 'USD' ? '$' : 'KES '}${Number(amount).toLocaleString('en-US')}`;
export const day = (d) => (d ? new Date(`${String(d).slice(0, 10)}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** "Adult 1", "Child 1"… for traveller number `i`: adults first, then children, then infants. */
export function travellerLabel(entry, i) {
  if (i < entry.adults) return entry.adults === 1 ? 'Adult' : `Adult ${i + 1}`;
  const c = i - entry.adults;
  return c < entry.children ? `Child ${c + 1}` : `Infant ${c - entry.children + 1}`;
}

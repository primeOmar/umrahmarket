// Small fetch helper for superadmin tabs that talk to /api/superadmin/*.
// Sends the superadmin token, refreshes it once on 401, and throws an Error
// carrying the server's message (and code, if any).
const _base = import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE || 'http://localhost:5000';
export const BASE_API = _base.endsWith('/api') ? _base : `${_base}/api`;

async function refreshSuperadminToken() {
  const refreshToken = localStorage.getItem('superadmin_refresh_token');
  if (!refreshToken) return null;
  try {
    const r = await fetch(`${BASE_API}/superadmin/refresh`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken }),
    });
    if (!r.ok) return null;
    const d = await r.json();
    const token = d?.data?.accessToken || d?.accessToken;
    if (token) localStorage.setItem('superadmin_token', token);
    return token || null;
  } catch { return null; }
}

/** superadminFetch('/superadmin/custom-requests?status=open') */
export async function superadminFetch(path, options = {}) {
  const send = (token) => fetch(`${BASE_API}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
  });
  let res = await send(localStorage.getItem('superadmin_token'));
  if (res.status === 401) {
    const fresh = await refreshSuperadminToken();
    if (fresh) res = await send(fresh);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const e = new Error(data.message || data.error || `HTTP ${res.status}`);
    e.code = data.code;
    throw e;
  }
  return data;
}

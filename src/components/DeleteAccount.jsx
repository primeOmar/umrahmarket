// Settings → delete my account (pilgrims and agents). The password is asked
// again. Google accounts, and ones the waiting list opened, may have none yet:
// they create one by email first.
import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { request, requestPasswordReset, tokenStore, userStore } from '../api';

const DeleteAccount = ({ email, darkMode = false, agent = false }) => {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const remove = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await request({ method: 'post', url: '/auth/delete-account', data: { password } });
      tokenStore.clear();
      userStore.clear();
      try { localStorage.removeItem('refresh_token'); } catch { /* ignore */ }
      window.location.assign('/');
    } catch (err) {
      setError(err.message || 'Your account could not be deleted. Please try again.');
      setBusy(false);
    }
  };
  const createPassword = async () => {
    setError('');
    try { await requestPasswordReset(email); setSent(true); }
    catch (err) { setError(err.message || 'We could not send the email. Please try again.'); }
  };

  const muted = darkMode ? 'text-gray-400' : 'text-gray-600';
  return (
    <section className={`rounded-2xl border p-6 ${darkMode ? 'border-gray-700 bg-gray-800' : 'border-gray-200 bg-white'}`}>
      <h3 className={`font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>Delete my account</h3>
      <p className={`mt-1 text-sm ${muted}`}>
        {agent
          ? 'This deletes your name and contact details and takes your packages off sale. Your company name stays on past bookings and payments, which we must keep.'
          : 'This deletes your name, contact details, passports, photos and saved items. Records of bookings and payments are kept, as the law requires.'} It cannot be undone.
      </p>
      {!open ? (
        <button type="button" onClick={() => setOpen(true)} className="mt-4 rounded-lg border border-red-300 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50">Delete my account</button>
      ) : (
        <form onSubmit={remove} className="mt-4 max-w-sm space-y-3">
          <label htmlFor="delete-password" className={`block text-sm font-medium ${darkMode ? 'text-gray-200' : 'text-gray-800'}`}>Enter your password to confirm</label>
          <input id="delete-password" type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)}
            className={`w-full rounded-lg border px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 ${darkMode ? 'border-gray-600 bg-gray-700 text-white' : 'border-gray-300 bg-white text-gray-900'}`} />
          {error && <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-sm text-red-700">{error}</p>}
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />} Delete for good
            </button>
            <button type="button" onClick={() => { setOpen(false); setPassword(''); setError(''); }} className={`px-3 text-sm ${muted}`}>Cancel</button>
          </div>
          {sent ? <p role="status" className={`text-sm ${muted}`}>We have sent a link to {email}. Create your password, then come back here.</p> : (
            <p className={`text-sm ${muted}`}>You sign in with Google and have no password? <button type="button" onClick={createPassword} className="font-semibold text-emerald-700 underline">Email me a link to create one</button></p>
          )}
        </form>
      )}
    </section>
  );
};

export default DeleteAccount;

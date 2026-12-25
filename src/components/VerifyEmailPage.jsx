import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, XCircle, Loader2, Mail } from 'lucide-react';
import { resendVerificationEmail, verifyEmail, tokenStore, userStore } from '../api';
import { WAITLIST_PAGE, WAITLIST_TAB, openWaitlistLink, requestWaitlistLink } from '../waitlist/waitlistApi';
import { isEmailVerified } from '../utils/emailVerification';
import { setPostAuthRedirect } from '../utils/postAuthRedirect';

// Route this at /verify-email (already referenced by the confirmation
// email link and by AuthModal's post-registration copy).
// Also /umrah-waitlist/open/:token, the link in the waiting-list email and
// WhatsApp message: activates, signs in and goes straight to the waiting list.
const VerifyEmailPage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { token: waitlistToken } = useParams();
  const token = waitlistToken || searchParams.get('token');
  const fromWaitlist = !!waitlistToken || searchParams.get('next') === 'waitlist'; // the Umrah waiting list email

  const [status, setStatus] = useState('verifying'); // verifying | success | signin | error
  const [message, setMessage] = useState('');
  const ranOnce = useRef(false);
  // A link that expired: ask for a new one right here.
  const [email, setEmail] = useState('');
  const [resend, setResend] = useState('idle'); // idle | sending | sent | failed
  const sendNewLink = async (e) => {
    e.preventDefault();
    setResend('sending');
    try { await (waitlistToken ? requestWaitlistLink : resendVerificationEmail)(email.trim()); setResend('sent'); } catch { setResend('failed'); }
  };

  // Where to send the user once they hit "Continue" — derived from the
  // role the backend now returns alongside the verification result. Falls
  // back to '/' if role is missing (e.g. an old backend deploy, or a stale
  // response shape), so this never throws or dead-ends.
  const [dashboardPath, setDashboardPath] = useState('/');

  const resolveDashboardPath = (role) => {
    if (role === 'agent') return '/agent/dashboard';
    if (role === 'client') return fromWaitlist ? WAITLIST_TAB : '/client/dashboard';
    return '/';
  };

  useEffect(() => {
    if (ranOnce.current) return; // StrictMode double-invoke guard
    ranOnce.current = true;

    if (!token) {
      setStatus('error');
      setMessage('This verification link is missing its token.');
      return;
    }

    (waitlistToken ? openWaitlistLink(token) : verifyEmail(token))
      .then((res) => {
        if (res.success) {
          setStatus('success');
          setMessage(res.message || 'Your email has been verified.');

          // ── Establish a session on THIS browser ─────────────────────────
          // The backend now mints access/refresh tokens on verification (see
          // auth_routes.js), because this link is very often opened on a
          // different device/browser than the one that registered — without
          // storing a session here, ProtectedAgentRoute/ProtectedClientRoute
          // find no matching user and bounce the redirect below straight
          // back to "/". Store it the same way login()/registerClient() do.
          if (res.accessToken && res.user) {
            tokenStore.set(res.accessToken);
            if (res.refreshToken) localStorage.setItem('refresh_token', res.refreshToken);
            userStore.set({ ...res.user, emailVerified: true, email_verified: true });
            window.dispatchEvent(new CustomEvent('auth:email-verified'));
          } else {
            // Fallback: no session in the response (e.g. older backend
            // deploy) — merge the verified flag into whatever's already
            // stored, same as before.
            try {
              const raw = localStorage.getItem('user');
              const parsed = raw ? JSON.parse(raw) : null;
              if (parsed && typeof parsed === 'object') {
                const nextUser = {
                  ...parsed,
                  emailVerified: true,
                  email_verified: true,
                  emailConfirmedAt: parsed.emailConfirmedAt || new Date().toISOString(),
                };
                localStorage.setItem('user', JSON.stringify(nextUser));
                window.dispatchEvent(new CustomEvent('auth:email-verified'));

                // Fallback role source when backend success payload has no role.
                if (!res.role && nextUser.role) {
                  setDashboardPath(resolveDashboardPath(nextUser.role));
                }
              }
            } catch {
              // Ignore local storage parse/set failures.
            }
          }

          if (res.role === 'agent') {
            setDashboardPath(resolveDashboardPath('agent'));
          } else if (res.role === 'client') {
            setDashboardPath(resolveDashboardPath('client'));
          }
        } else {
          setStatus('error');
          setMessage(res.error || 'This verification link is invalid or has expired.');
        }
      })
      .catch((err) => {
        if (waitlistToken) {
          // An old link, but this phone is still signed in: nothing to ask them.
          const me = userStore.get();
          if (me?.role === 'client' && isEmailVerified(me)) { navigate(WAITLIST_TAB, { replace: true }); return; }
          setStatus(err?.data?.code === 'SIGN_IN' ? 'signin' : 'error');
          setMessage(err?.data?.message || 'We could not open your waiting list. Check your connection and tap the link again.');
          return;
        }
        setStatus('error');
        setMessage(err?.data?.error || 'Something went wrong while verifying your email. Please try again.');
      });
  }, [token]);

  useEffect(() => {
    if (status !== 'success') return undefined;
    const timer = setTimeout(() => {
      navigate(dashboardPath, { replace: true });
    }, waitlistToken ? 0 : 1200);
    return () => clearTimeout(timer);
  }, [status, dashboardPath, navigate, waitlistToken]);

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white rounded-2xl shadow-sm border border-gray-100 p-8 text-center">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center mb-5">
          {status === 'verifying' && <Loader2 className="h-7 w-7 text-white animate-spin" />}
          {(status === 'success' || status === 'signin') && <CheckCircle2 className="h-7 w-7 text-white" />}
          {status === 'error' && <XCircle className="h-7 w-7 text-white" />}
        </div>

        {status === 'verifying' && (
          <>
            <h1 className="text-lg font-bold text-gray-900 mb-1">{waitlistToken ? 'Opening your waiting list…' : 'Confirming your email…'}</h1>
            <p className="text-sm text-gray-500">This will just take a moment.</p>
          </>
        )}

        {status === 'success' && (
          <>
            <h1 className="text-lg font-bold text-gray-900 mb-1">{waitlistToken ? 'Your account is active' : 'Email confirmed'}</h1>
            <p className="text-sm text-gray-500 mb-2">{message}</p>
            <p className="text-xs text-gray-400 mb-6">Redirecting you to your dashboard…</p>
            <button
              onClick={() => navigate(dashboardPath, { replace: true })}
              className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-600 text-white font-semibold text-sm hover:opacity-90 transition-opacity"
            >
              {dashboardPath === '/' ? 'Continue to UmrahMarket' : 'Go to Your Dashboard'}
            </button>
          </>
        )}

        {status === 'signin' && (
          <>
            <h1 className="text-lg font-bold text-gray-900 mb-1">Your account is active</h1>
            <p className="text-sm text-gray-600 mb-4">{message}</p>
            <button type="button" onClick={() => { setPostAuthRedirect(WAITLIST_TAB); navigate(WAITLIST_PAGE, { replace: true, state: { signIn: true } }); }}
              className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Sign in</button>
          </>
        )}

        {status === 'error' && (
          <>
            <h1 className="text-lg font-bold text-gray-900 mb-1">{waitlistToken ? 'We could not open this link' : "Couldn't confirm email"}</h1>
            <p className="text-sm text-gray-500 mb-4">{message}</p>
            {resend === 'sent' ? (
              <p role="status" className="mb-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{waitlistToken ? 'If that email is on the waiting list and needs a link, it is on its way. Already have a password? Just sign in.' : 'If that email has an account to confirm, a new link is on its way.'} Check your spam folder too.</p>
            ) : (
              <form onSubmit={sendNewLink} className="mb-4 space-y-2 text-left">
                <label htmlFor="resend-email" className="block text-sm font-medium text-gray-800">Your email</label>
                <input id="resend-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email"
                  className="w-full rounded-xl border border-gray-300 px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500" />
                <button type="submit" disabled={resend === 'sending'} className="w-full rounded-xl bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
                  {resend === 'sending' ? 'Sending…' : 'Send me a new link'}
                </button>
                {resend === 'failed' && <p role="alert" className="text-sm text-red-600">We could not send it. Please try again in a minute.</p>}
              </form>
            )}
            <button
              onClick={() => navigate('/', { replace: true })}
              className="w-full py-2.5 rounded-xl border border-gray-200 text-gray-700 font-semibold text-sm hover:bg-gray-50 transition-colors flex items-center justify-center gap-2"
            >
              <Mail className="h-4 w-4" /> Back to UmrahMarket
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default VerifyEmailPage;
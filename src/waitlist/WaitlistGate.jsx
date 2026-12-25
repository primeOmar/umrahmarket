// /umrah-waitlist: what the hero button and campaign links open. One form joins
// the list and opens an account; then the passport; then "check your email".
// The dashboard stays locked until the email is confirmed, so all of that
// happens here. Pilgrims with a confirmed account go to their dashboard.
import React, { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import AuthModal from '../components/AuthModal';
import { userStore } from '../api';
import { isEmailVerified } from '../utils/emailVerification';
import { clearPostAuthRedirect, setPostAuthRedirect } from '../utils/postAuthRedirect';
import WaitlistTab from './WaitlistTab';
import { WAITLIST_PAGE, WAITLIST_TAB } from './waitlistApi';

export default function WaitlistGate({ authReady, currentUser, onAuthSuccess }) {
  // An old link from our message sends people here to sign in.
  const [auth, setAuth] = useState(useLocation().state?.signIn ? 'login' : null); // 'register' | 'login'
  const open = (type) => { setPostAuthRedirect(WAITLIST_PAGE); setAuth(type); };
  const close = () => { clearPostAuthRedirect(); setAuth(null); };

  const client = currentUser?.role === 'client';
  if (authReady && client && isEmailVerified(currentUser)) return <Navigate to={WAITLIST_TAB} replace />;

  return (
    <main className="mx-auto max-w-2xl px-4 py-8 sm:py-12">
      {currentUser && !client ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">The waiting list is for pilgrims. Sign in with a pilgrim account to join.</p>
      ) : (
        <>
          {!currentUser && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white p-4">
              <p className="text-sm text-gray-700">Have an account, or want to use Google?</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => open('register')} disabled={!authReady} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-60">Use Google</button>
                <button type="button" onClick={() => open('login')} disabled={!authReady} className="rounded-xl border border-gray-300 px-4 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-60">Sign in</button>
              </div>
            </div>
          )}
          <WaitlistTab key={currentUser?.id || 'guest'} guest={!currentUser} user={currentUser}
            onJoined={(user) => onAuthSuccess?.(user)}
            onSignIn={() => open('login')}
            onPhoneSaved={(phone) => onAuthSuccess?.({ ...currentUser, phone })}
            onConfirmed={() => onAuthSuccess?.({ ...(userStore.get() || currentUser), emailVerified: true })} />
          <p className="mt-5 flex items-start gap-2 text-xs text-gray-500">
            <ShieldCheck className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-600" />
            Your passport is stored privately and only shared with an agent if you book.
          </p>
        </>
      )}

      {auth && !currentUser && (
        <div className="fixed inset-0 z-[100]">
          <AuthModal initialAuthType={auth} onClose={close} onAuthSuccess={(user) => { setAuth(null); onAuthSuccess?.(user); }} />
        </div>
      )}
    </main>
  );
}

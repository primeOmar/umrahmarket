import React from 'react';

/** Shown instead of a blank page when something on the page crashes. */
export default class ErrorBoundary extends React.Component {
  state = { failed: false };

  static getDerivedStateFromError() { return { failed: true }; }

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <main className="mx-auto max-w-xl px-4 py-20 text-center" role="alert">
        <h1 className="text-2xl font-bold text-gray-900">Something went wrong on this page</h1>
        <p className="mt-2 text-gray-600">Reload to try again. If you were paying, check My Bookings or your messages for a receipt before you pay again.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => window.location.reload()} className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Reload</button>
          <a href="/" className="rounded-xl border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50">Go to the home page</a>
        </div>
        <p className="mt-6 text-sm text-gray-600">Still not working? Write to <a href="mailto:support@umrahmarket.net" className="font-medium text-emerald-700 underline">support@umrahmarket.net</a>.</p>
      </main>
    );
  }
}

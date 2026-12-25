import React from 'react';
import { Link } from 'react-router-dom';
import Seo from './Seo';

const NotFoundPage = () => (
  <main className="mx-auto max-w-xl px-4 py-20 text-center">
    <Seo title="Page not found | UmrahMarket" description="This page does not exist." noindex />
    <h1 className="text-2xl font-bold text-gray-900">We can't find that page</h1>
    <p className="mt-2 text-gray-600">The link may be old, or the address may have a mistake in it.</p>
    <div className="mt-6 flex flex-wrap justify-center gap-3">
      <Link to="/" className="rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700">Browse packages</Link>
      <Link to="/faq" className="rounded-xl border border-gray-300 px-5 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-50">Read the FAQs</Link>
    </div>
  </main>
);

export default NotFoundPage;

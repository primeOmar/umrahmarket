// Pilgrim dashboard → Overview: where they stand on the Umrah waiting list.
import React, { useEffect, useState } from 'react';
import { ChevronRight, Clock } from 'lucide-react';
import { getWaitlist, money, travellersText, whenLabel } from './waitlistApi';

export default function WaitlistOverviewCard({ onOpen, darkMode }) {
  const [state, setState] = useState(null);
  useEffect(() => {
    let alive = true;
    getWaitlist().then((r) => { if (alive) setState(r); }).catch(() => { /* the card is only a shortcut */ });
    return () => { alive = false; };
  }, []);
  if (!state) return null;

  const { entry, passports } = state;
  const total = entry ? entry.adults + entry.children + entry.infants : 0;
  const fits = (state.packages || []).filter((p) => p.inBudget).length;
  const usable = passports.filter((p) => p.status !== 'rejected').length;
  const [title, text] = !entry ? ['Join the Umrah waiting list', 'Save your passport and budget, and we will message you when Umrah reopens.']
    : [entry.reopenedNotifiedAt ? 'Umrah is open again: see your packages' : 'You are on the Umrah waiting list',
      `${whenLabel(entry.travelWhen)}, ${travellersText(entry)}, ${money(entry.budgetAmount, entry.budgetCurrency)} per adult. ${usable ? `${usable} of ${total} passport${total === 1 ? '' : 's'} saved.` : 'Add your passport to finish.'}${fits ? ` See ${fits === 1 ? 'a package' : `${fits} packages`} within your budget.` : ''}`];

  return (
    <button type="button" onClick={onOpen} className={`flex w-full items-center gap-4 rounded-2xl border p-4 text-left transition hover:shadow-md ${darkMode ? 'border-gray-800 bg-gray-900' : 'border-emerald-200 bg-emerald-50'}`}>
      <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white"><Clock className="h-6 w-6" /></span>
      <span className="min-w-0 flex-1">
        <span className={`block font-semibold ${darkMode ? 'text-white' : 'text-gray-900'}`}>{title}</span>
        <span className={`block text-sm ${darkMode ? 'text-gray-400' : 'text-gray-600'}`}>{text}</span>
      </span>
      <ChevronRight className="h-5 w-5 flex-shrink-0 text-emerald-600" />
    </button>
  );
}

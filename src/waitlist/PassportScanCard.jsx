// One traveller's passport on the waiting list: take a photo, check what was
// read from it, save. Typing is only needed when the photo can't be read.
import React, { useEffect, useState } from 'react';
import { AlertTriangle, Camera, CheckCircle, Clock, Loader2, Trash2 } from 'lucide-react';
import { apiMessage, day, removePassport, savePassport, scanPassport } from './waitlistApi';

const FIELDS = [
  ['surname', 'Surname'], ['givenNames', 'Given names'], ['passportNumber', 'Passport number'],
  ['nationality', 'Nationality (3 letters)', { maxLength: 3, placeholder: 'KEN' }],
  ['dateOfBirth', 'Date of birth', { type: 'date' }], ['passportExpiry', 'Expiry date', { type: 'date' }],
];

const STATUS = {
  verified: [CheckCircle, 'text-emerald-600', 'Passport saved'],
  manual_review: [Clock, 'text-amber-600', 'Passport saved. Our team will check the photo.'],
  rejected: [AlertTriangle, 'text-red-600', 'New photo needed'],
};

export default function PassportScanCard({ index, label, passport, onChange, darkMode, primary = false }) {
  const [busy, setBusy] = useState(null); // 'scan' | 'save' | 'remove'
  const [scan, setScan] = useState(null); // { readable, checkAgain }
  const [form, setForm] = useState(null);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) { setError('Choose a photo of the passport (JPG or PNG).'); return; }
    setError('');
    setForm(null);
    setPreview(URL.createObjectURL(file));
    setBusy('scan');
    try {
      const r = await scanPassport(index, file);
      setScan(r);
      setForm(r.fields);
    } catch (err) {
      setPreview(null);
      setError(apiMessage(err, 'We could not upload that photo. Check your connection and try again.'));
    } finally { setBusy(null); }
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy('save');
    setError('');
    try {
      const r = await savePassport(index, form);
      setForm(null); setScan(null); setPreview(null);
      onChange(r, 'saved');
    } catch (err) { setError(apiMessage(err, 'We could not save the passport. Please try again.')); }
    finally { setBusy(null); }
  };

  const remove = async () => {
    if (!window.confirm(`Delete the saved passport for ${passport.name}?`)) return;
    setBusy('remove');
    try { onChange(await removePassport(index), 'removed'); }
    catch (err) { setError(apiMessage(err, 'We could not delete the passport. Please try again.')); }
    finally { setBusy(null); }
  };

  const box = darkMode ? 'border-gray-700 bg-gray-800' : 'border-gray-200 bg-white';
  const text = darkMode ? 'text-white' : 'text-gray-900';
  const muted = darkMode ? 'text-gray-400' : 'text-gray-600';
  const [Icon, tone, statusText] = STATUS[passport?.status] || [];

  const photoButton = (caption, strong) => (
    <label className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold focus-within:ring-2 focus-within:ring-emerald-400 ${strong ? 'bg-emerald-600 text-white hover:bg-emerald-700' : darkMode ? 'border border-gray-600 text-gray-200' : 'border border-gray-300 text-gray-700 hover:bg-gray-50'} ${busy ? 'pointer-events-none opacity-60' : ''}`}>
      <Camera className="h-4 w-4" /> {caption}
      <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={pick} disabled={!!busy} aria-label={`${caption}: ${label}`} />
    </label>
  );

  return (
    <li className={`rounded-2xl border p-4 ${box}`}>
      <p className={`text-sm font-semibold ${text}`}>{label}{passport ? `: ${passport.name}` : ''}</p>

      {passport && !form && busy !== 'scan' && (
        <div className="mt-1 space-y-1 text-sm">
          <p className={`flex items-center gap-1.5 ${tone}`}><Icon className="h-4 w-4 flex-shrink-0" /> {statusText}</p>
          {passport.note && <p className="text-red-600">{passport.note}</p>}
          <p className={muted}>{passport.passportNumberMasked}, expires {day(passport.passportExpiry)}</p>
          {passport.renewSoon && <p className="text-amber-700">Umrah needs a passport valid for 6 months after you travel. Renew this one soon, then add the new one.</p>}
        </div>
      )}

      {busy === 'scan' ? (
        <div className="mt-3 flex items-center gap-3" role="status">
          {preview && <img src={preview} alt="" className="h-16 w-24 rounded-lg object-cover" />}
          <p className={`flex items-center gap-2 text-sm ${muted}`}><Loader2 className="h-4 w-4 animate-spin text-emerald-600" /> Reading the passport. This takes a few seconds.</p>
        </div>
      ) : form ? (
        <form onSubmit={save} className="mt-3 space-y-3">
          {preview && <img src={preview} alt="Your passport" className="max-h-44 w-full rounded-lg bg-gray-50 object-contain" />}
          <p className={`text-sm ${scan.readable ? muted : 'text-amber-700'}`}>
            {scan.readable ? 'Check that this matches the passport, then save.' : 'We could not read this photo. Take a clearer one with the whole page flat, or type the details and our team will check them.'}
          </p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {FIELDS.map(([key, caption, extra = {}]) => {
              const check = scan.checkAgain?.includes(key);
              return (
                <label key={key} className={`block text-xs font-semibold ${muted}`}>
                  {caption}{check && <span className="ml-1 font-normal text-amber-700">check this one</span>}
                  <input {...extra} value={form[key] || ''} onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))} autoComplete="off" required={key !== 'givenNames'}
                    className={`mt-1 w-full rounded-lg border px-3 py-2.5 text-sm font-normal focus:outline-none focus:ring-2 focus:ring-emerald-500 ${extra.type ? '' : 'uppercase'} ${check ? 'border-amber-400' : darkMode ? 'border-gray-600' : 'border-gray-300'} ${darkMode ? 'bg-gray-700 text-white' : 'bg-white text-gray-900'}`} />
                </label>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={!!busy} className="inline-flex flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60">
              {busy === 'save' && <Loader2 className="h-4 w-4 animate-spin" />} Save passport
            </button>
            {photoButton('Retake photo', false)}
          </div>
        </form>
      ) : (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {photoButton(passport ? (passport.status === 'rejected' ? 'Add a new photo' : 'Replace') : 'Add passport photo', passport ? passport.status === 'rejected' : primary)}
          {passport && (
            <button type="button" onClick={remove} disabled={!!busy} className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2.5 text-sm text-red-600 hover:bg-red-50 disabled:opacity-60">
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          )}
          {!passport && primary && <p className={`w-full text-xs ${muted}`}>Use the page with the photo, flat and in good light, with both lines of code at the bottom showing.</p>}
        </div>
      )}
      {error && <p role="alert" className="mt-3 rounded-lg bg-red-50 p-2.5 text-sm text-red-700">{error}</p>}
    </li>
  );
}

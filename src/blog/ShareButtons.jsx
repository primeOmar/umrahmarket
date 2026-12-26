// Sharing a post: WhatsApp, the photo itself with the words, and the link.
import React, { useEffect, useState } from 'react';
import { Check, ImageDown, Link2, Loader2 } from 'lucide-react';
import { postUrl, shareImage, shareWords } from './blogFormat';

const outline = 'inline-flex items-center gap-2 rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-800 hover:border-gray-500 disabled:opacity-60';

export default function ShareButtons({ post }) {
  const [canPhoto, setCanPhoto] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState('');
  const url = postUrl(post);
  const words = shareWords(post);

  // Asked after loading, because the server cannot know what this device can do.
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCanPhoto(!!post.cover_image_url && !!navigator.canShare?.({ files: [new File([''], 'a.jpg', { type: 'image/jpeg' })] }));
    } catch { /* no photo sharing here */ }
  }, [post.cover_image_url]);

  const copy = async (text) => { try { await navigator.clipboard.writeText(text); return true; } catch { return false; } };
  const copyLink = async () => { if (await copy(url)) { setCopied(true); setTimeout(() => setCopied(false), 2000); } };
  const sharePhoto = async () => {
    setBusy(true);
    setNote('');
    try {
      const res = await fetch(shareImage(post));
      if (!res.ok || !res.headers.get('content-type')?.startsWith('image/')) throw new Error('no photo');
      const file = new File([await res.blob()], `${post.slug}.jpg`, { type: 'image/jpeg' });
      // Some iPhones send the photo without the words, so they are copied as well.
      const have = await copy(words);
      await navigator.share({ files: [file], text: words });
      if (have) setNote('If the words are missing in your message, paste them. We copied them for you.');
    } catch (err) {
      if (err.name !== 'AbortError') setNote('The photo could not be shared. Please tap again, or use Share on WhatsApp.');
    }
    setBusy(false);
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <a className="rounded-full bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800" href={`https://wa.me/?text=${encodeURIComponent(words)}`} target="_blank" rel="noopener noreferrer">Share on WhatsApp</a>
        {canPhoto && <button type="button" onClick={sharePhoto} disabled={busy} className={outline}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImageDown className="h-4 w-4" />} Share with photo</button>}
        <a className={outline} href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">Facebook</a>
        <a className={outline} href={`https://x.com/intent/post?text=${encodeURIComponent(post.title)}&url=${encodeURIComponent(url)}`} target="_blank" rel="noopener noreferrer">X</a>
        <button type="button" onClick={copyLink} className={outline}>{copied ? <Check className="h-4 w-4" /> : <Link2 className="h-4 w-4" />} {copied ? 'Copied' : 'Copy link'}</button>
      </div>
      {note && <p role="status" className="mt-2 text-sm text-gray-600">{note}</p>}
    </div>
  );
}

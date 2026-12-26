// Superadmin → Blog → Share: the preview people get in WhatsApp, and the share buttons.
import React, { useState } from 'react';
import { X } from 'lucide-react';
import ShareButtons from '../../blog/ShareButtons';
import { shareAbout, shareImage } from '../../blog/blogFormat';

export default function ShareDialog({ post, onClose }) {
  const [failed, setFailed] = useState(false);
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4" role="dialog" aria-modal="true" aria-label="Share post">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-bold text-gray-900">Share this post</h3>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"><X className="h-5 w-5" /></button>
        </div>
        <p className="mb-2 text-sm text-gray-600">How the link looks in WhatsApp:</p>
        <div className="mb-5 overflow-hidden rounded-xl border border-gray-200 bg-emerald-50">
          {post.cover_image_url && !failed && <img src={shareImage(post)} alt="" onError={() => setFailed(true)} className="aspect-[1200/630] w-full bg-gray-200 object-cover" />}
          <div className="p-3">
            <p className="line-clamp-2 font-semibold text-gray-900">{post.title}</p>
            <p className="mt-0.5 line-clamp-2 text-sm text-gray-600">{shareAbout(post)}</p>
            <p className="mt-1 text-xs text-gray-500">umrahmarket.net</p>
          </div>
        </div>
        {!post.cover_image_url && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">This post has no cover photo, so only our logo is shown. Add one to get noticed.</p>}
        {failed && <p role="alert" className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-950">The sharing photo could not be made. Try uploading the cover photo again.</p>}
        <ShareButtons post={post} />
      </div>
    </div>
  );
}

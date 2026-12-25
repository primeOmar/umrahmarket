// Cover photo, cover video and PDF upload boxes for the blog editor.
import React, { useRef, useState } from 'react';
import { FileText, Loader2, X } from 'lucide-react';
import { uploadBlogAttachment, uploadBlogMedia } from '../services/blogApi';

// ─────────────────────────────────────────────────────────────────────────────
// MediaUploadField — shared by cover image + cover video
// ─────────────────────────────────────────────────────────────────────────────
export const MediaUploadField = ({ label, icon: Icon, mediaType, value, onChange, accept }) => {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [localError, setLocalError] = useState('');
  const inputRef = useRef(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalError('');
    setUploading(true);
    setProgress(0);
    try {
      const { publicUrl, key } = await uploadBlogMedia(file, mediaType, setProgress);
      onChange({ url: publicUrl, key });
    } catch (err) {
      setLocalError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1.5">{label}</label>

      {value?.url ? (
        <div className="relative rounded-xl overflow-hidden border border-gray-200 bg-gray-50">
          {mediaType === 'image' ? (
            <img src={value.url} alt={label} className="w-full h-40 object-cover" />
          ) : (
            <video src={value.url} controls className="w-full h-40 object-cover bg-black" />
          )}
          <button
            type="button"
            onClick={() => onChange(null)}
            className="absolute top-2 right-2 p-1.5 bg-black/50 hover:bg-black/70 rounded-lg text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ) : (
        <label className="flex flex-col items-center justify-center h-40 border-2 border-dashed border-gray-200 rounded-xl cursor-pointer hover:border-emerald-400 hover:bg-emerald-50/30 transition-colors">
          {uploading ? (
            <>
              <Loader2 className="h-6 w-6 text-emerald-500 animate-spin mb-2" />
              <span className="text-xs text-gray-500">{progress}%</span>
            </>
          ) : (
            <>
              <Icon className="h-6 w-6 text-gray-400 mb-2" />
              <span className="text-xs text-gray-500">Click to upload {mediaType}</span>
            </>
          )}
          <input ref={inputRef} type="file" accept={accept} onChange={handleFile} className="hidden" disabled={uploading} />
        </label>
      )}
      {localError && <p className="text-xs text-red-500 mt-1">{localError}</p>}
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// AttachmentUploadField — PDF attachment (e.g. full magazine issue)
// ─────────────────────────────────────────────────────────────────────────────
export const AttachmentUploadField = ({ value, onChange }) => {
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [localError, setLocalError] = useState('');
  const inputRef = useRef(null);

  const handleFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setLocalError('');
    setUploading(true);
    setProgress(0);
    try {
      const { publicUrl, key, name } = await uploadBlogAttachment(file, setProgress);
      onChange({ url: publicUrl, key, name: name || file.name });
    } catch (err) {
      setLocalError(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  return (
    <div>
      <label className="block text-sm font-medium text-gray-700 mb-1.5">
        Attach magazine / full document <span className="text-gray-400 font-normal">(PDF, optional)</span>
      </label>

      {value?.url ? (
        <div className="flex items-center justify-between gap-3 px-4 py-3 border border-gray-200 rounded-xl bg-gray-50">
          <div className="flex items-center gap-3 min-w-0">
            <div className="p-2 bg-red-50 rounded-lg flex-shrink-0">
              <FileText className="h-5 w-5 text-red-500" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-gray-800 truncate">{value.name || 'Attached PDF'}</p>
              <a href={value.url} target="_blank" rel="noreferrer" className="text-xs text-emerald-600 hover:underline">Preview</a>
            </div>
          </div>
          <button type="button" onClick={() => onChange(null)} className="p-1.5 hover:bg-gray-200 rounded-lg transition-colors flex-shrink-0">
            <X className="h-4 w-4 text-gray-500" />
          </button>
        </div>
      ) : (
        <label className="flex items-center justify-center gap-2 h-16 border-2 border-dashed border-gray-200 rounded-xl cursor-pointer hover:border-emerald-400 hover:bg-emerald-50/30 transition-colors">
          {uploading ? (
            <>
              <Loader2 className="h-5 w-5 text-emerald-500 animate-spin" />
              <span className="text-xs text-gray-500">{progress}%</span>
            </>
          ) : (
            <>
              <FileText className="h-5 w-5 text-gray-400" />
              <span className="text-xs text-gray-500">Click to upload PDF (max 25MB)</span>
            </>
          )}
          <input ref={inputRef} type="file" accept="application/pdf" onChange={handleFile} className="hidden" disabled={uploading} />
        </label>
      )}
      {localError && <p className="text-xs text-red-500 mt-1">{localError}</p>}
    </div>
  );
};

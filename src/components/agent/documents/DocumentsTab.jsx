import React, { useState, useCallback, useRef, useEffect } from 'react';
import {
  FileText, Upload, CheckCircle, AlertCircle, Clock,
  RefreshCw, Eye, X, Loader, CloudUpload, File, Camera, MapPin, Info, Link, ExternalLink, Images, ChevronLeft, ChevronRight, Plus
} from 'lucide-react';
import { getAgentDocuments, submitAgentDocuments, saveOfficeMapsUrl } from '../../../api';

/**
 * DocumentsTab — Agent document upload/update UI
 *
 * Backend: POST /api/documents  (document_routes.js)
 *   Fields: incorporation | tourism | krapin | director_id | office_photo (multipart/form-data)
 *   Auth:   Bearer token via api.js's request() wrapper (see getAgentDocuments /
 *           uploadAgentDocument / saveOfficeMapsUrl in ../../../api). This was
 *           previously plain fetch() with credentials:'include' (cookies),
 *           which this backend doesn't authenticate with — every request came
 *           back 401 "Access token required" until switched to the shared
 *           token-aware request layer.
 *
 * Storage: Supabase bucket "agent-documents"
 *   Paths returned are stored in agentProfile / fetched from
 *   /api/auth/me so we can derive whether a doc is already uploaded.
 *
 * Usage in AgentDashboard:
 *   {activeTab === 'documents' && (
 *     <DocumentsTab agentId={profile?.id} />
 *   )}
 */

const ACCEPTED = 'image/jpeg,image/png,image/webp,application/pdf';
const MAX_MB   = 5;
const MAX_BYTES = MAX_MB * 1024 * 1024;
const MAX_OFFICE_PHOTOS = 5;

const DOC_TYPES = [
  {
    key:         'incorporation',
    label:       'Certificate of Incorporation',
    description: 'Official company registration certificate',
    icon:        '🏢',
  },
  {
    key:         'tourism',
    label:       'Tourism License',
    description: 'Government-issued tourism operator license',
    icon:        '✈️',
  },
  {
    key:         'krapin',
    label:       'KRA PIN Certificate',
    description: 'Kenya Revenue Authority PIN registration',
    icon:        '📋',
  },
  {
    key:         'director_id',
    label:       'Director / Manager ID',
    description: 'National ID or passport of the company director or manager',
    icon:        '🪪',
  },
  {
    key:         'office_photo',
    label:       'Office Photo & Location',
    description: 'Clear photos of your physical office and Google Maps location pin for verification',
    icon:        '🏬',
  },
];

// ─── helpers ──────────────────────────────────────────────────────────────────

function statusBadge(status) {
  const map = {
    uploaded: { cls: 'bg-amber-100 text-amber-700', label: 'Pending Review' },
    verified: { cls: 'bg-green-100 text-green-700',  label: 'Verified'       },
    rejected: { cls: 'bg-red-100 text-red-700',      label: 'Rejected'       },
    none:     { cls: 'bg-gray-100 text-gray-500',    label: 'Not Uploaded'   },
  };
  const s = map[status] ?? map.none;
  return (
    <span className={`px-2.5 py-0.5 rounded-full text-xs font-medium ${s.cls}`}>
      {s.label}
    </span>
  );
}

function statusIcon(status) {
  if (status === 'verified') return <CheckCircle className="h-5 w-5 text-green-500" />;
  if (status === 'rejected') return <AlertCircle className="h-5 w-5 text-red-500" />;
  if (status === 'uploaded') return <Clock className="h-5 w-5 text-amber-500" />;
  return <FileText className="h-5 w-5 text-gray-400" />;
}

function humanSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

// ─── DocumentPreviewModal ─────────────────────────────────────────────────────

const DocumentPreviewModal = ({ doc, onClose }) => {
  const isPdf = doc.publicUrl?.toLowerCase().includes('.pdf') ||
                doc.path?.toLowerCase().endsWith('.pdf');

  // Prevent background scroll
  useEffect(() => {
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = ''; };
  }, []);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Modal header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="text-xl">{doc.icon}</span>
            <div>
              <h3 className="font-semibold text-gray-900 text-sm">{doc.label}</h3>
              {doc.uploadedAt && (
                <p className="text-[11px] text-gray-400">
                  Uploaded {new Date(doc.uploadedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2">
            {statusBadge(doc.status)}
            <a
              href={doc.publicUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="p-2 rounded-xl hover:bg-gray-100 transition-colors text-gray-500"
              title="Open in new tab"
            >
              <Eye className="h-4 w-4" />
            </a>
            <button
              onClick={onClose}
              className="p-2 rounded-xl hover:bg-gray-100 transition-colors text-gray-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Preview area */}
        <div className="flex-1 overflow-auto bg-gray-50 flex items-center justify-center min-h-[300px]">
          {isPdf ? (
            <iframe
              src={doc.publicUrl}
              className="w-full h-full min-h-[500px]"
              title={doc.label}
            />
          ) : (
            <img
              src={doc.publicUrl}
              alt={doc.label}
              className="max-w-full max-h-[60vh] object-contain rounded-xl m-4 shadow"
            />
          )}
        </div>

        {/* Status footer */}
        <div className="px-5 py-3 border-t border-gray-100 bg-white flex items-center gap-2">
          {statusIcon(doc.status)}
          <span className="text-xs text-gray-500">
            {doc.status === 'verified' && 'Document verified by admin.'}
            {doc.status === 'rejected' && (doc.rejectionReason || 'Document was rejected. Please re-upload.')}
            {doc.status === 'uploaded' && 'Awaiting admin review.'}
            {doc.status === 'none'     && 'No document uploaded yet.'}
          </span>
        </div>
      </div>
    </div>
  );
};

// ─── MultiImageDropZone (office_photo only) ───────────────────────────────────

const MultiImageDropZone = ({ files, onAdd, onRemove, disabled }) => {
  const [drag, setDrag]   = useState(false);
  const [error, setError] = useState('');
  const inputRef          = useRef(null);

  const PHOTO_MIMES = ['image/jpeg', 'image/png', 'image/webp'];

  const validate = (file) => {
    if (!PHOTO_MIMES.includes(file.type)) return 'Only JPEG, PNG, or WebP images are allowed for office photos.';
    if (file.size > MAX_BYTES) return `File too large. Max ${MAX_MB} MB.`;
    return null;
  };

  const addFiles = (incoming) => {
    setError('');
    const remaining = MAX_OFFICE_PHOTOS - files.length;
    if (remaining <= 0) { setError(`Maximum ${MAX_OFFICE_PHOTOS} photos allowed.`); return; }
    const toAdd = Array.from(incoming).slice(0, remaining);
    const errs = toAdd.map(validate).filter(Boolean);
    if (errs.length) { setError(errs[0]); return; }
    onAdd(toAdd);
  };

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDrag(false);
    if (disabled) return;
    addFiles(e.dataTransfer.files);
  }, [disabled, files.length]); // eslint-disable-line

  return (
    <div>
      {/* Thumbnail strip */}
      {files.length > 0 && (
        <div className="flex flex-wrap gap-2 mb-3">
          {files.map((file, i) => {
            const url = URL.createObjectURL(file);
            return (
              <div key={i} className="relative group w-16 h-16 rounded-xl overflow-hidden border border-blue-100 shadow-sm">
                <img src={url} alt={file.name} className="w-full h-full object-cover" onLoad={() => URL.revokeObjectURL(url)} />
                <button
                  onClick={() => onRemove(i)}
                  className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                  title="Remove"
                >
                  <X className="h-4 w-4 text-white" />
                </button>
              </div>
            );
          })}
          {files.length < MAX_OFFICE_PHOTOS && (
            <button
              onClick={() => inputRef.current?.click()}
              className="w-16 h-16 rounded-xl border-2 border-dashed border-blue-200 flex items-center justify-center hover:border-blue-400 hover:bg-blue-50 transition-colors"
              title="Add more photos"
            >
              <Plus className="h-5 w-5 text-blue-400" />
            </button>
          )}
        </div>
      )}

      {/* Drop zone — hide when at max */}
      {files.length < MAX_OFFICE_PHOTOS && (
        <div
          onDragOver={(e) => { e.preventDefault(); if (!disabled) setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={onDrop}
          onClick={() => !disabled && inputRef.current?.click()}
          className={`
            mt-1 border-2 border-dashed rounded-xl px-4 py-5 flex flex-col items-center gap-2
            transition-colors cursor-pointer select-none
            ${disabled  ? 'opacity-50 cursor-not-allowed border-gray-200 bg-gray-50'
            : drag      ? 'border-blue-400 bg-blue-50'
                        : 'border-gray-200 hover:border-blue-300 hover:bg-blue-50/40'}
          `}
        >
          <CloudUpload className={`h-7 w-7 ${drag ? 'text-blue-500' : 'text-gray-300'}`} />
          <p className="text-xs text-gray-500 text-center">
            <span className="font-medium text-blue-600">Click to upload</span> or drag & drop<br />
            JPEG · PNG · WebP — max {MAX_MB} MB each
          </p>
          <p className="text-[10px] text-gray-400">{files.length}/{MAX_OFFICE_PHOTOS} photos selected</p>
        </div>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        className="hidden"
        onChange={(e) => addFiles(e.target.files)}
        disabled={disabled}
      />
      {error && <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1"><AlertCircle className="h-3 w-3" />{error}</p>}
    </div>
  );
};

// ─── OfficePhotoGallery — shows existing uploaded photos ─────────────────────

const OfficePhotoGallery = ({ photos }) => {
  const [active, setActive] = useState(0);
  if (!photos || photos.length === 0) return null;

  const prev = () => setActive(i => (i - 1 + photos.length) % photos.length);
  const next = () => setActive(i => (i + 1) % photos.length);

  return (
    <div className="mx-5 mb-3">
      <p className="text-[11px] font-medium text-gray-500 mb-1.5 flex items-center gap-1">
        <Images className="h-3 w-3" /> {photos.length} uploaded photo{photos.length !== 1 ? 's' : ''}
      </p>
      <div className="relative rounded-xl overflow-hidden bg-gray-100 aspect-video">
        <img
          src={photos[active].publicUrl}
          alt={`Office photo ${active + 1}`}
          className="w-full h-full object-cover"
        />
        {photos.length > 1 && (
          <>
            <button onClick={prev} className="absolute left-2 top-1/2 -translate-y-1/2 p-1 bg-black/40 hover:bg-black/60 rounded-full text-white transition-colors">
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button onClick={next} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 bg-black/40 hover:bg-black/60 rounded-full text-white transition-colors">
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="absolute bottom-2 left-1/2 -translate-x-1/2 flex gap-1">
              {photos.map((_, i) => (
                <button key={i} onClick={() => setActive(i)}
                  className={`w-1.5 h-1.5 rounded-full transition-colors ${i === active ? 'bg-white' : 'bg-white/40'}`}
                />
              ))}
            </div>
          </>
        )}
        <a
          href={photos[active].publicUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="absolute top-2 right-2 p-1.5 bg-black/40 hover:bg-black/60 rounded-lg text-white transition-colors"
          title="Open full size"
        >
          <Eye className="h-3.5 w-3.5" />
        </a>
      </div>
      {/* Thumbnail strip */}
      {photos.length > 1 && (
        <div className="flex gap-1.5 mt-1.5 overflow-x-auto pb-1">
          {photos.map((p, i) => (
            <button key={i} onClick={() => setActive(i)}
              className={`flex-shrink-0 w-10 h-10 rounded-lg overflow-hidden border-2 transition-colors ${i === active ? 'border-blue-500' : 'border-transparent'}`}>
              <img src={p.publicUrl} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

// ─── DropZone ─────────────────────────────────────────────────────────────────

const DropZone = ({ docKey, onFile, disabled, replace }) => {
  const [drag, setDrag]   = useState(false);
  const [error, setError] = useState('');
  const inputRef          = useRef(null);

  const validate = (file) => {
    if (!file) return 'No file selected.';
    const okType = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type);
    if (!okType) return 'Only JPEG, PNG, WebP, or PDF files are allowed.';
    if (file.size > MAX_BYTES) return `File too large. Max ${MAX_MB} MB.`;
    return null;
  };

  const handle = (file) => {
    const err = validate(file);
    if (err) { setError(err); return; }
    setError('');
    onFile(docKey, file);
  };

  const onDrop = useCallback((e) => {
    e.preventDefault();
    setDrag(false);
    if (disabled) return;
    handle(e.dataTransfer.files[0]);
  }, [disabled]); // eslint-disable-line

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); if (!disabled) setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={onDrop}
        onClick={() => !disabled && inputRef.current?.click()}
        className={`
          mt-3 border-2 border-dashed rounded-xl px-4 py-6 flex flex-col items-center gap-2
          transition-colors cursor-pointer select-none
          ${disabled  ? 'opacity-50 cursor-not-allowed border-gray-200 bg-gray-50'
          : drag      ? 'border-blue-400 bg-blue-50'
                      : 'border-gray-200 hover:border-blue-300 hover:bg-blue-50/40'}
        `}
      >
        <CloudUpload className={`h-7 w-7 ${drag ? 'text-blue-500' : 'text-gray-300'}`} />
        <p className="text-xs text-gray-500 text-center">
          <span className="font-medium text-blue-600">{replace ? 'Click to replace' : 'Click to upload'}</span> or drag & drop<br />
          JPEG · PNG · WebP · PDF — max {MAX_MB} MB
        </p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED}
        className="hidden"
        onChange={(e) => handle(e.target.files[0])}
        disabled={disabled}
      />
      {error && <p className="mt-1.5 text-xs text-red-600 flex items-center gap-1"><AlertCircle className="h-3 w-3" />{error}</p>}
    </div>
  );
};

// ─── DocumentCard ─────────────────────────────────────────────────────────────

const DocumentCard = ({ doc, staged, onFile, onClearStaged, uploading, mapsUrl, onMapsUrlChange, mapsError }) => {
  const hasUploaded = !!doc.path;
  // office_photo staged is File[] ; others are File | null
  const isOfficePhoto = doc.key === 'office_photo';
  const hasPending  = isOfficePhoto ? (Array.isArray(staged) && staged.length > 0) : !!staged;
  const [showPreview, setShowPreview] = useState(false);

  return (
    <>
    {showPreview && doc.publicUrl && (
      <DocumentPreviewModal doc={doc} onClose={() => setShowPreview(false)} />
    )}
    <div className="bg-white rounded-2xl shadow-sm border border-gray-100 overflow-hidden">
      {/* Header */}
      <div className="p-5 flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="text-2xl leading-none mt-0.5">{doc.icon}</div>
          <div>
            <h4 className="font-semibold text-gray-900 text-sm">{doc.label}</h4>
            <p className="text-xs text-gray-400 mt-0.5">{doc.description}</p>
            {doc.uploadedAt && (
              <p className="text-[11px] text-gray-400 mt-1">
                Last uploaded: {new Date(doc.uploadedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
              </p>
            )}
          </div>
        </div>
        <div className="flex-shrink-0">{statusBadge(doc.status)}</div>
      </div>

      {/* Status row */}
      <div className="px-5 pb-3 flex items-center gap-2">
        {statusIcon(doc.status)}
        <span className="text-xs text-gray-500">
          {doc.status === 'verified' && 'Document verified by admin.'}
          {doc.status === 'rejected' && (doc.rejectionReason || 'Document was rejected. Please re-upload.')}
          {doc.status === 'uploaded' && 'Awaiting admin review.'}
          {doc.status === 'none'     && 'No document uploaded yet.'}
        </span>
      </div>

      {/* Office photo guidance tip */}
      {doc.key === 'office_photo' && doc.status === 'none' && (
        <div className="mx-5 mb-3 p-3 bg-amber-50 border border-amber-100 rounded-xl">
          <div className="flex items-center gap-1.5 mb-2">
            <Info className="h-3.5 w-3.5 text-amber-500 flex-shrink-0" />
            <span className="text-xs font-semibold text-amber-700">What to photograph</span>
          </div>
          <ul className="space-y-1.5">
            <li className="flex items-start gap-2">
              <Camera className="h-3.5 w-3.5 text-amber-500 flex-shrink-0 mt-0.5" />
              <span className="text-[11px] text-amber-700"><span className="font-medium">Street-facing signage</span> — your agency name clearly visible on the building or door entrance.</span>
            </li>
            <li className="flex items-start gap-2">
              <Camera className="h-3.5 w-3.5 text-amber-500 flex-shrink-0 mt-0.5" />
              <span className="text-[11px] text-amber-700"><span className="font-medium">Interior shot</span> — desks, computers, or staff visible to confirm the office is operational.</span>
            </li>
            <li className="flex items-start gap-2">
              <MapPin className="h-3.5 w-3.5 text-amber-500 flex-shrink-0 mt-0.5" />
              <span className="text-[11px] text-amber-700"><span className="font-medium">Google Maps pin</span> <span className="text-amber-500">(optional)</span> — paste your office Google Maps link below to pin your exact location.</span>
            </li>
          </ul>
          <p className="text-[10px] text-amber-500 mt-2">Tip: combine all photos into a single PDF or upload the clearest single image.</p>
        </div>
      )}

      {/* Google Maps pin input — office_photo card only */}
      {doc.key === 'office_photo' && (
        <div className="mx-5 mb-3">
          <p className="text-[11px] font-medium text-gray-600 mb-1.5 flex items-center gap-1">
            <MapPin className="h-3 w-3 text-blue-500" /> Office Google Maps Link <span className="text-gray-400 font-normal">(optional)</span>
          </p>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Link className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-gray-400" />
              <input
                type="url"
                value={mapsUrl}
                onChange={e => onMapsUrlChange(e.target.value)}
                disabled={uploading}
                placeholder="https://maps.google.com/maps?q=..."
                className="w-full pl-7 pr-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-400 focus:border-transparent"
              />
            </div>
            {mapsUrl && (
              <a href={mapsUrl} target="_blank" rel="noopener noreferrer"
                className="p-2 rounded-xl border border-gray-200 hover:bg-gray-50 transition-colors text-gray-500" title="Preview">
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            )}
          </div>
          {mapsError && <p className="mt-1 text-[11px] text-red-500">{mapsError}</p>}
          {doc.mapsUrl && !mapsUrl && (
            <p className="mt-1 text-[11px] text-gray-400 flex items-center gap-1">
              <MapPin className="h-3 w-3" /> Saved: <a href={doc.mapsUrl} target="_blank" rel="noopener noreferrer" className="text-blue-500 hover:underline truncate">{doc.mapsUrl}</a>
            </p>
          )}
        </div>
      )}

      {/* Office photo gallery — existing uploads */}
      {isOfficePhoto && doc.photos && doc.photos.length > 0 && (
        <OfficePhotoGallery photos={doc.photos} />
      )}

      {/* Staged file preview — single-doc types only */}
      {!isOfficePhoto && hasPending && (
        <div className="mx-5 mb-3 px-3 py-2.5 bg-blue-50 border border-blue-100 rounded-xl flex items-center gap-3">
          <File className="h-4 w-4 text-blue-500 flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-medium text-blue-800 truncate">{staged.name}</p>
            <p className="text-[11px] text-blue-500">{humanSize(staged.size)}</p>
          </div>
          <button
            onClick={() => onClearStaged(doc.key)}
            className="p-1 rounded-lg hover:bg-blue-100 transition-colors"
            title="Remove"
          >
            <X className="h-3.5 w-3.5 text-blue-400" />
          </button>
        </div>
      )}

      {/* Drop zone */}
      {!uploading && (
        <div className="px-5 pb-4">
          {isOfficePhoto ? (
            <MultiImageDropZone
              files={Array.isArray(staged) ? staged : []}
              onAdd={(newFiles) => onFile(doc.key, newFiles, true)}
              onRemove={(idx) => onFile(doc.key, idx, false)}
              disabled={uploading}
            />
          ) : (
            <DropZone docKey={doc.key} onFile={onFile} disabled={uploading} replace={hasUploaded} />
          )}
        </div>
      )}

      {/* Actions — submitting happens once for all cards (see DocumentsTab) */}
      {((hasUploaded && !isOfficePhoto && doc.publicUrl) || hasPending) && (
        <div className="px-5 pb-5 flex items-center gap-2">
          {hasUploaded && !isOfficePhoto && doc.publicUrl && (
            <button
              onClick={() => setShowPreview(true)}
              className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-sm bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors font-medium text-gray-700"
            >
              <Eye className="h-4 w-4" /> View
            </button>
          )}
          {hasPending && (
            <span className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs rounded-xl font-medium bg-blue-50 text-blue-700">
              {uploading
                ? <><Loader className="h-3.5 w-3.5 animate-spin" /> Sending…</>
                : <><CheckCircle className="h-3.5 w-3.5" /> {isOfficePhoto && hasUploaded ? 'New photos ready — replaces current ones' : 'Ready to submit'}</>}
            </span>
          )}
        </div>
      )}
    </div>
    </>
  );
};

// ─── Main component ───────────────────────────────────────────────────────────

const DocumentsTab = ({ agentId, onUploaded }) => {
  // docs: keyed by doc type, holds { status, path, publicUrl, uploadedAt, rejectionReason }
  const [docs,        setDocs]        = useState({});
  const [staged,      setStaged]      = useState({});   // { key: File }
  const [uploading,   setUploading]   = useState(false); // one submit for all
  const [mapsUrl,     setMapsUrl]     = useState('');
  const [mapsError,   setMapsError]   = useState('');
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [globalError, setGlobalError] = useState('');
  const [successMsg,  setSuccessMsg]  = useState('');

  // ── Fetch existing doc metadata ──────────────────────────────────────────────
  const fetchDocs = useCallback(async () => {
    setLoadingDocs(true);
    setGlobalError('');
    try {
      // BUG FIX: this previously called fetch(`${API_BASE}/api/documents...`)
      // directly with only credentials:'include' (cookies). This backend
      // authenticates via Bearer token (see api.js's request interceptor),
      // not cookies, so every call here came back 401 "Access token
      // required." getAgentDocuments() goes through the shared request()
      // wrapper, which attaches the token automatically.
      const json = await getAgentDocuments(agentId);
      // Expected shape: { success: true, data: { incorporation: { path, publicUrl, uploadedAt, status }, … } }
      if (json.success && json.data) {
        setDocs(json.data);
        setMapsUrl(json.data.office_photo?.mapsUrl || '');
      } else {
        setDocs({});
      }
    } catch (err) {
      // Non-fatal — agent may have no docs yet
      setDocs({});
      if (err.message && !err.message.includes('404')) {
        setGlobalError('Could not load existing documents. You can still upload new ones.');
      }
    } finally {
      setLoadingDocs(false);
    }
  }, [agentId]);

  useEffect(() => { fetchDocs(); }, [fetchDocs]);

  // ── Stage a file for a given doc key ────────────────────────────────────────
  // For office_photo: onFile(key, File[], true) = add files; onFile(key, index, false) = remove by index
  // For all others:   onFile(key, File)
  const handleFile = (key, fileOrFiles, isAdd) => {
    if (key === 'office_photo') {
      setStaged(prev => {
        const current = Array.isArray(prev[key]) ? prev[key] : [];
        if (isAdd) {
          // fileOrFiles is File[]
          const combined = [...current, ...fileOrFiles].slice(0, MAX_OFFICE_PHOTOS);
          return { ...prev, [key]: combined };
        } else {
          // fileOrFiles is the index to remove
          const next = current.filter((_, i) => i !== fileOrFiles);
          return { ...prev, [key]: next };
        }
      });
    } else {
      setStaged(prev => ({ ...prev, [key]: fileOrFiles }));
    }
    setGlobalError('');
    setSuccessMsg('');
  };

  const handleClearStaged = (key) => {
    setStaged(prev => {
      const next = { ...prev };
      if (key === 'office_photo') {
        next[key] = [];
      } else {
        delete next[key];
      }
      return next;
    });
  };

  // ── Staged items ────────────────────────────────────────────────────────────
  const stagedKeys = DOC_TYPES
    .map(d => d.key)
    .filter(k => (k === 'office_photo' ? (Array.isArray(staged[k]) && staged[k].length > 0) : !!staged[k]));
  const savedMapsUrl = docs.office_photo?.mapsUrl || '';
  const mapsChanged  = mapsUrl.trim() !== '' && mapsUrl.trim() !== savedMapsUrl;
  const hasChanges   = stagedKeys.length > 0 || mapsChanged;

  const isValidMapsUrl = (u) =>
    /^https:\/\/(www\.)?(google\.[a-z.]+\/maps|maps\.google\.[a-z.]+|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(u);

  // ── Submit everything staged in ONE request ─────────────────────────────────
  // All files go to POST /api/documents together; the backend only updates
  // the documents included, so earlier submissions are kept.
  const handleSubmitAll = async () => {
    if (!hasChanges || uploading) return;
    setGlobalError('');
    setSuccessMsg('');
    setMapsError('');

    if (mapsChanged && !isValidMapsUrl(mapsUrl.trim())) {
      setMapsError('Please paste a valid Google Maps link.');
      setGlobalError('Fix the Google Maps link, or clear it, before submitting.');
      return;
    }

    const replacingVerified = stagedKeys
      .filter(k => normaliseStatus(docs[k]?.status) === 'verified')
      .map(k => DOC_TYPES.find(d => d.key === k)?.label);
    if (replacingVerified.length > 0 && !window.confirm(
      `${replacingVerified.join(', ')} ${replacingVerified.length > 1 ? 'are' : 'is'} already verified.\n\n` +
      'Replacing it sends the new file back for review. Your account stays active while it is reviewed. Continue?'
    )) return;

    setUploading(true);
    try {
      if (stagedKeys.length > 0) {
        const payload = Object.fromEntries(stagedKeys.map(k => [k, staged[k]]));
        const json = await submitAgentDocuments(payload, agentId);
        if (!json?.success) throw new Error(json?.error || 'Upload failed');
        setStaged({});
      }

      if (mapsChanged) {
        const json = await saveOfficeMapsUrl(mapsUrl.trim());
        if (!json?.success) throw new Error(json?.error || 'Saving the office location failed');
      }

      const n = stagedKeys.length;
      setSuccessMsg(
        n > 0
          ? `${n} document${n !== 1 ? 's' : ''} submitted for review.`
          : 'Office location saved.'
      );
      setTimeout(() => setSuccessMsg(''), 6000);
      await fetchDocs();
      if (n > 0) onUploaded?.(stagedKeys);
    } catch (err) {
      const status = err?.response?.status;
      const serverMsg = err?.response?.data?.error || err?.response?.data?.message;
      setGlobalError(
        status === 429
          ? (serverMsg || 'Too many submissions. Please wait a little and try again.')
          : `Submit failed: ${serverMsg || err.message || 'network error'}. Your selected files are still here — try again.`
      );
    } finally {
      setUploading(false);
    }
  };

  // ─── render ─────────────────────────────────────────────────────────────────

  // Normalise backend status vocabulary → frontend vocabulary here so every
  // downstream consumer (statusBadge, statusIcon, doc.status comparisons)
  // stays unchanged.
  //   'approved' (superadmin_routes / agent_documents_routes) → 'verified'
  //   'pending'  (per-item status col default)                → 'uploaded'
  //              (pending means uploaded but not yet reviewed)
  const normaliseStatus = (s) => {
    if (s === 'approved') return 'verified';
    if (s === 'pending')  return 'uploaded';
    return s; // 'uploaded' | 'verified' | 'rejected' | 'none' pass through
  };

  const enrichedDocs = DOC_TYPES.map(dt => {
    const raw = docs[dt.key] || { status: 'none' };
    return { ...dt, ...raw, status: normaliseStatus(raw.status) };
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl md:text-2xl font-bold text-gray-900">Document Management</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Upload your agency documents for verification. Supported formats: JPEG, PNG, WebP, PDF.
          </p>
        </div>
        <button
          onClick={fetchDocs}
          disabled={loadingDocs}
          className="flex items-center gap-2 px-3 py-2 text-sm bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors text-gray-600 font-medium"
        >
          <RefreshCw className={`h-4 w-4 ${loadingDocs ? 'animate-spin' : ''}`} />
          Refresh
        </button>
      </div>

      {/* Global messages */}
      {globalError && (
        <div className="flex items-start gap-3 px-4 py-3 bg-red-50 border border-red-200 rounded-xl text-red-700">
          <AlertCircle className="h-4 w-4 flex-shrink-0 mt-0.5" />
          <p className="text-sm">{globalError}</p>
          <button onClick={() => setGlobalError('')} className="ml-auto"><X className="h-4 w-4" /></button>
        </div>
      )}
      {successMsg && (
        <div className="flex items-center gap-3 px-4 py-3 bg-green-50 border border-green-200 rounded-xl text-green-700">
          <CheckCircle className="h-4 w-4 flex-shrink-0" />
          <p className="text-sm">{successMsg}</p>
        </div>
      )}

      {/* Loading skeleton */}
      {loadingDocs ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {DOC_TYPES.map(dt => (
            <div key={dt.key} className="bg-white rounded-2xl border border-gray-100 p-5 space-y-3 shadow-sm animate-pulse">
              <div className="h-4 w-3/4 bg-gray-200 rounded" />
              <div className="h-3 w-1/2 bg-gray-100 rounded" />
              <div className="h-20 bg-gray-100 rounded-xl" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {enrichedDocs.map(doc => (
            <DocumentCard
              key={doc.key}
              doc={doc}
              staged={staged[doc.key] || null}
              onFile={handleFile}
              onClearStaged={handleClearStaged}
              uploading={uploading}
              mapsUrl={mapsUrl}
              onMapsUrlChange={(v) => { setMapsUrl(v); setMapsError(''); setSuccessMsg(''); }}
              mapsError={mapsError}
            />
          ))}
        </div>
      )}

      {/* One submit for every section */}
      {!loadingDocs && (
        <div className="sticky bottom-4 z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 py-3 bg-white border border-gray-200 rounded-2xl shadow-lg">
          <p className="text-sm text-gray-600">
            {hasChanges
              ? <>
                  <span className="font-semibold text-gray-900">
                    {stagedKeys.length} document{stagedKeys.length !== 1 ? 's' : ''}
                  </span>
                  {mapsChanged && <> + office location</>} ready to submit
                  {stagedKeys.length > 0 && (
                    <span className="block text-xs text-gray-400">
                      {stagedKeys.map(k => DOC_TYPES.find(d => d.key === k)?.label).join(' · ')}
                    </span>
                  )}
                </>
              : 'Select your documents above, then submit them all at once.'}
          </p>
          <button
            onClick={handleSubmitAll}
            disabled={!hasChanges || uploading}
            className={`flex items-center justify-center gap-2 px-5 py-2.5 text-sm rounded-xl font-semibold transition-all ${
              hasChanges && !uploading
                ? 'bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-md hover:shadow-lg'
                : 'bg-gray-100 text-gray-400 cursor-not-allowed'
            }`}
          >
            {uploading
              ? <><Loader className="h-4 w-4 animate-spin" /> Submitting…</>
              : <><Upload className="h-4 w-4" /> Submit documents for review</>}
          </button>
        </div>
      )}

      {/* Info banner */}
      <div className="flex items-start gap-3 px-4 py-3 bg-blue-50 border border-blue-100 rounded-xl">
        <FileText className="h-4 w-4 text-blue-500 flex-shrink-0 mt-0.5" />
        <p className="text-xs text-blue-700 leading-relaxed">
          All documents are reviewed by our compliance team within 1–2 business days.
          You will be notified once your documents are verified. Do not upload expired documents.
        </p>
      </div>
    </div>
  );
};
export default DocumentsTab;
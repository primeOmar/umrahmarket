import React, { useState, useEffect, useCallback } from 'react';
import {
  Plus, Edit, Trash2, Search, Loader2, RefreshCw, AlertCircle,
  Newspaper, Video, Eye, Calendar, ExternalLink, Share2,
} from 'lucide-react';
import { getBlogPosts, deleteBlogPost } from '../services/blogApi';
import PostEditor from './PostEditor';
import ShareDialog from './ShareDialog';
import { CATEGORIES } from './categories';

const PUBLIC_BASE = import.meta.env.VITE_PUBLIC_SITE_URL || 'https://umrahmarket.net';

const fallbackImage =
  'https://images.unsplash.com/photo-1591604129939-f1efa4d9f7fa?auto=format&fit=crop&w=800&q=80';

const statusColor = (status) =>
  status === 'published' ? 'bg-emerald-500/90 text-white' : 'bg-amber-500/90 text-white';

const formatDate = (d) => (d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—');

// ─────────────────────────────────────────────────────────────────────────────
// BlogPostCard
// ─────────────────────────────────────────────────────────────────────────────
const BlogPostCard = ({ post, onEdit, onDelete, onShare }) => {
  const [imgError, setImgError] = useState(false);
  const imageSrc = imgError ? fallbackImage : (post.cover_image_url || fallbackImage);

  return (
    <div className="bg-white rounded-2xl overflow-hidden shadow-md hover:shadow-2xl transition-all duration-300 border border-gray-100 group">
      <div className="relative h-44 overflow-hidden">
        <img
          src={imageSrc}
          alt={post.title}
          onError={() => setImgError(true)}
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-black/5 to-transparent" />
        {post.cover_video_url && (
          <span className="absolute top-4 right-4 p-1.5 bg-black/40 backdrop-blur-sm rounded-lg">
            <Video className="h-3.5 w-3.5 text-white" />
          </span>
        )}
        <div className="absolute top-4 left-4 flex items-center gap-2">
          <span className={`px-3 py-1 rounded-full text-xs font-semibold backdrop-blur-sm ${statusColor(post.status)}`}>
            {post.status === 'published' ? '● Published' : '● Draft'}
          </span>
        </div>
        <div className="absolute bottom-3 left-4 right-4">
          <span className="text-white/80 text-xs">{post.category}</span>
        </div>
      </div>

      <div className="p-5">
        <h4 className="font-bold text-gray-900 text-base leading-tight mb-1.5 line-clamp-2">{post.title}</h4>
        {post.excerpt && <p className="text-sm text-gray-500 leading-relaxed line-clamp-2 mb-3">{post.excerpt}</p>}

        <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-xs text-gray-400 mb-4">
          <div className="flex items-center space-x-1">
            <Calendar className="h-3.5 w-3.5" />
            <span>{post.status === 'published' ? formatDate(post.published_at) : `Updated ${formatDate(post.updated_at)}`}</span>
          </div>
          {post.status === 'published' && (
            <>
              <span className="text-gray-200">•</span>
              <div className="flex items-center space-x-1">
                <Eye className="h-3.5 w-3.5" />
                <span>{post.view_count ?? 0} views</span>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-between pt-4 border-t border-gray-100">
          <div className="flex flex-wrap gap-1.5">
            <button
              onClick={() => onEdit(post)}
              className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
            >
              <Edit className="h-3.5 w-3.5" /><span>Edit</span>
            </button>
            {post.status === 'published' && (
              <button
                onClick={() => onShare(post)}
                className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
              >
                <Share2 className="h-3.5 w-3.5" /><span>Share</span>
              </button>
            )}
            <button
              onClick={() => onDelete(post)}
              className="flex items-center space-x-1.5 px-3 py-1.5 text-xs font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-lg transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" /><span>Delete</span>
            </button>
          </div>
          {post.status === 'published' && (
            <a
              href={`${PUBLIC_BASE}/blog/${post.slug}`}
              target="_blank"
              rel="noreferrer"
              className="flex items-center space-x-1 text-sm text-emerald-600 font-medium hover:text-emerald-700"
            >
              <span>View</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </div>
  );
};

// ─────────────────────────────────────────────────────────────────────────────
// Delete Confirmation Modal
// ─────────────────────────────────────────────────────────────────────────────
const DeleteModal = ({ post, onConfirm, onCancel, loading }) => (
  <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
    <div className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6">
      <div className="flex items-center space-x-3 mb-4">
        <div className="p-2 bg-red-100 rounded-full">
          <Trash2 className="h-5 w-5 text-red-600" />
        </div>
        <h3 className="text-lg font-bold text-gray-900">Delete Post</h3>
      </div>
      <p className="text-sm text-gray-600 mb-6">
        Are you sure you want to delete <span className="font-semibold text-gray-900">"{post.title}"</span>?
        This action cannot be undone.
      </p>
      <div className="flex space-x-3">
        <button
          onClick={onCancel}
          disabled={loading}
          className="flex-1 px-4 py-2 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          onClick={onConfirm}
          disabled={loading}
          className="flex-1 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-50 flex items-center justify-center space-x-2"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
          <span>{loading ? 'Deleting…' : 'Delete'}</span>
        </button>
      </div>
    </div>
  </div>
);

// ─────────────────────────────────────────────────────────────────────────────
// BlogTab
// ─────────────────────────────────────────────────────────────────────────────
const BlogTab = () => {
  const [posts, setPosts]             = useState([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');

  const [editorOpen, setEditorOpen]   = useState(false);
  const [editingPost, setEditingPost] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [sharing, setSharing] = useState(null);
  const [deleteLoading, setDeleteLoading] = useState(false);

  const fetchPosts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await getBlogPosts({ status: statusFilter, category: categoryFilter });
      setPosts(Array.isArray(data) ? data : []);
    } catch (err) {
      setError(err.message || 'Failed to load posts.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, categoryFilter]);

  useEffect(() => { fetchPosts(); }, [fetchPosts]);

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleteLoading(true);
    try {
      await deleteBlogPost(deleteTarget.id);
      setPosts((prev) => prev.filter((p) => p.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      alert(err.message || 'Failed to delete post.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const publishedCount = posts.filter((p) => p.status === 'published').length;
  const draftCount = posts.length - publishedCount;

  const filteredPosts = posts.filter((p) => {
    const q = searchQuery.toLowerCase();
    return !q || p.title?.toLowerCase().includes(q) || p.excerpt?.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6 pb-24 md:pb-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Blog</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            {posts.length} total · {publishedCount} published · {draftCount} draft
          </p>
        </div>
        <div className="flex items-center space-x-2">
          <button
            onClick={fetchPosts}
            disabled={loading}
            className="p-2 border border-gray-200 rounded-xl text-gray-500 hover:bg-gray-50 transition-colors disabled:opacity-40"
            title="Refresh"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <button
            onClick={() => { setEditingPost(null); setEditorOpen(true); }}
            className="flex items-center space-x-2 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl hover:shadow-lg hover:shadow-emerald-500/30 transition-all font-medium text-sm"
          >
            <Plus className="h-4 w-4" />
            <span>New Post</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[10rem] sm:max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search posts…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500 focus:border-transparent"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          <option value="all">All Status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-4 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
        >
          <option value="all">All Categories</option>
          {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 text-gray-400">
          <Loader2 className="h-10 w-10 animate-spin mb-4 text-emerald-500" />
          <p className="text-sm">Loading posts…</p>
        </div>
      ) : error ? (
        <div className="bg-red-50 border border-red-200 rounded-2xl p-8 text-center">
          <AlertCircle className="h-10 w-10 text-red-400 mx-auto mb-3" />
          <p className="text-sm font-medium text-red-700 mb-1">Failed to load posts</p>
          <p className="text-xs text-red-500 mb-4">{error}</p>
          <button
            onClick={fetchPosts}
            className="inline-flex items-center space-x-2 px-4 py-2 bg-red-600 text-white rounded-lg text-sm hover:bg-red-700 transition-colors"
          >
            <RefreshCw className="h-4 w-4" /><span>Retry</span>
          </button>
        </div>
      ) : filteredPosts.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-gray-300 p-16 text-center">
          <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <Newspaper className="h-8 w-8 text-gray-400" />
          </div>
          <h3 className="text-lg font-semibold text-gray-700 mb-2">No posts found</h3>
          <p className="text-sm text-gray-500 mb-6">
            {searchQuery ? `No results for "${searchQuery}"` : 'Publish your first post to start building trust with pilgrims.'}
          </p>
          {!searchQuery && (
            <button
              onClick={() => { setEditingPost(null); setEditorOpen(true); }}
              className="inline-flex items-center space-x-2 px-5 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-500 text-white rounded-xl hover:shadow-lg transition-all font-medium text-sm"
            >
              <Plus className="h-4 w-4" /><span>New Post</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredPosts.map((post) => (
            <BlogPostCard
              key={post.id}
              post={post}
              onEdit={(p) => { setEditingPost(p); setEditorOpen(true); }}
              onDelete={(p) => setDeleteTarget(p)}
              onShare={setSharing}
            />
          ))}
        </div>
      )}

      {editorOpen && (
        <PostEditor
          post={editingPost}
          onClose={() => setEditorOpen(false)}
          onSaved={() => { setEditorOpen(false); fetchPosts(); }}
        />
      )}

      {sharing && <ShareDialog post={sharing} onClose={() => setSharing(null)} />}

      {deleteTarget && (
        <DeleteModal
          post={deleteTarget}
          loading={deleteLoading}
          onConfirm={handleDeleteConfirm}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </div>
  );
};

export default BlogTab;
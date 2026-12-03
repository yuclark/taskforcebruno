import { useState, useEffect, useRef } from 'react';
import { Image as ImageIcon, Heart, MessageCircle, X } from 'lucide-react';
import UserAvatar from './UserAvatar';
import { apiPost } from '../lib/api';
import { compressImageFile } from '../lib/imageCompression';
import { getUserDisplayName, getUserInitials } from '../lib/auth';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export default function PostAnnouncement({ session }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [statusMsg, setStatusMsg] = useState({ type: '', text: '' });
  const [loading, setLoading] = useState(false);
  const fileInputRef = useRef(null);

  const staffName = getUserDisplayName(session, 'MDC Staff');
  const staffInitials = getUserInitials(session, 'MD');

  useEffect(() => {
    return () => {
      if (imagePreview && imagePreview.startsWith('blob:')) {
        URL.revokeObjectURL(imagePreview);
      }
    };
  }, [imagePreview]);

  const handleFileChange = async (e) => {
    const rawFile = e.target.files?.[0];
    if (!rawFile) return;

    if (!rawFile.type.startsWith('image/')) {
      setStatusMsg({ type: 'error', text: 'Please select a valid image file (JPG, PNG, WebP, or GIF).' });
      e.target.value = '';
      return;
    }
    const file = await compressImageFile(rawFile);
    if (file.size > MAX_IMAGE_BYTES) {
      setStatusMsg({ type: 'error', text: 'Attached image must be 5 MB or smaller.' });
      e.target.value = '';
      return;
    }

    setStatusMsg({ type: '', text: '' });
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handlePublish = async (e) => {
    e.preventDefault();
    if (loading || !title.trim() || !content.trim()) return;

    setStatusMsg({ type: '', text: '' });
    setLoading(true);

    const payload = new FormData();
    payload.append('title', title.trim());
    payload.append('content', content.trim());
    if (imageFile) {
      payload.append('image', imageFile);
    }

    try {
      const res = await apiPost('/announcements/', payload);
      if (res.ok) {
        setStatusMsg({
          type: 'success',
          text: 'Announcement published to the community newsfeed.',
        });
        setTitle('');
        setContent('');
        clearImage();
      } else {
        setStatusMsg({
          type: 'error',
          text: res.error || 'Unable to publish announcement. Please check your entries.',
        });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full space-y-5 sm:space-y-6 animate-fade-in font-sans text-xs text-slate-700 pb-8">
      {/* Clean Header */}
      <div className="bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-4 sm:p-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 text-left">
        <div>
          <h2 className="text-base md:text-lg font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Publish Campus Announcement
          </h2>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
            Share vaccination drives, feeding station updates, and welfare bulletins on the community feed.
          </p>
        </div>
        <span className="text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
          Published as CIT-U MDC
        </span>
      </div>

      {statusMsg.text && (
        <div
          className={`p-3.5 border rounded-xl text-center font-medium text-xs ${
            statusMsg.type === 'error'
              ? 'bg-rose-50 border-rose-200 text-rose-900'
              : 'bg-emerald-50 border-emerald-200 text-emerald-900'
          }`}
        >
          {statusMsg.text}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Left Column: Composer */}
        <div className="lg:col-span-7 bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-4 sm:p-6 text-left">
          <form onSubmit={handlePublish} className="space-y-4">
            <div className="flex items-center gap-3 border-b border-[#ECE8E1] dark:border-[#24242C] pb-4">
              <UserAvatar
                src={session?.avatar_url}
                initials={staffInitials}
                name={staffName}
                size="lg"
                roundedClass="rounded-xl"
                fallbackClassName="bg-[#5C0612] text-[#D4AF37]"
              />
              <div className="min-w-0">
                <p className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs truncate">{staffName}</p>
                <span className="text-[11px] text-zinc-500 block mt-0.5 truncate">
                  {session?.email || 'CIT-U MDC Staff'}
                </span>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Headline *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Annual Campus Rabies Vaccination Drive Schedule"
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5C0612]/15 font-medium text-slate-900 text-base sm:text-xs placeholder-slate-400 transition-colors"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                Announcement Body *
              </label>
              <textarea
                required
                rows="7"
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="Share dates, locations, guidelines, or reminders for students and faculty..."
                className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#5C0612]/15 text-slate-800 text-base sm:text-xs leading-relaxed placeholder-slate-400 resize-none transition-colors"
              />
            </div>

            <div className="bg-[#FAF9F6] dark:bg-[#121216] p-4 border border-dashed border-[#E5E1D8] dark:border-[#272730] rounded-xl space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Attach Photo or Poster <span className="text-zinc-500 font-normal">(optional, max 5 MB)</span>
                </label>
                {imageFile && (
                  <button
                    type="button"
                    onClick={clearImage}
                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-800"
                  >
                    <X className="w-3 h-3" />
                    Remove
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileChange}
                className="w-full text-slate-500 text-xs file:mr-3 file:py-1.5 file:px-3.5 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-slate-200 file:text-slate-700 hover:file:bg-slate-300 file:cursor-pointer"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 bg-[#6B0F1A] hover:bg-[#520B13] dark:bg-[#991B2E] dark:hover:bg-[#B02137] text-white font-semibold rounded-lg tfb-press transition-colors text-xs disabled:opacity-50"
              >
                {loading ? 'Publishing…' : 'Publish to Community Feed'}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Live Preview */}
        <div className="lg:col-span-5 lg:sticky lg:top-6 space-y-2.5 text-left">
          <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">
            Feed Preview
          </span>

          <div className="bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-[#ECE8E1] dark:border-[#24242C] pb-3">
              <div className="flex items-center gap-3">
                <UserAvatar
                  src={session?.avatar_url}
                  initials={staffInitials}
                  name={staffName}
                  size="md"
                  roundedClass="rounded-full"
                  fallbackClassName="bg-[#5C0612] text-[#D4AF37]"
                />
                <div>
                  <div className="flex items-center gap-1.5 flex-wrap text-xs">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">{staffName}</span>
                    <span className="text-zinc-400">&middot;</span>
                    <span className="text-[11px] text-zinc-500">Just now</span>
                  </div>
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-amber-800 dark:text-[#DFBE6F] mt-0.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                    Bulletin
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm tracking-tight leading-snug">
                {title || 'Announcement Headline Preview'}
              </h3>
              <p className="text-zinc-600 dark:text-zinc-400 text-xs leading-relaxed whitespace-pre-line">
                {content ||
                  'Your announcement text will appear here exactly as students and staff see it in the feed.'}
              </p>
            </div>

            {imagePreview ? (
              <div className="w-full max-h-[320px] rounded-xl overflow-hidden border border-[#E5E1D8] dark:border-[#272730] bg-slate-100">
                <img
                  src={imagePreview}
                  alt="Attachment preview"
                  className="w-full h-auto max-h-[320px] object-cover animate-fade-in"
                />
              </div>
            ) : (
              <div className="w-full h-28 rounded-xl bg-[#FAF9F6] dark:bg-[#121216] border border-dashed border-[#E5E1D8] dark:border-[#272730] flex flex-col items-center justify-center text-zinc-400 select-none text-xs">
                <ImageIcon className="w-5 h-5 mb-1 text-zinc-400" strokeWidth={1.65} aria-hidden="true" />
                Optional photo attachment
              </div>
            )}

            <div className="pt-2 border-t border-[#ECE8E1] dark:border-[#24242C] flex items-center gap-4 text-zinc-500 text-xs font-medium select-none">
              <span className="flex items-center gap-1.5">
                <Heart className="w-4 h-4 text-zinc-400" strokeWidth={1.65} aria-hidden="true" />0 Likes
              </span>
              <span className="flex items-center gap-1.5">
                <MessageCircle className="w-4 h-4 text-zinc-400" strokeWidth={1.65} aria-hidden="true" />0 Comments
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

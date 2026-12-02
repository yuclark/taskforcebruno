import { useState, useEffect, useCallback } from 'react';
import { AlertTriangle, Check, PhoneCall, RotateCw, Share2, ShieldAlert, X } from 'lucide-react';
import ThemeToggle from './ThemeToggle';
import { PUBLIC_APP_URL, apiGet } from '../lib/api';
import { getVaccinationBadgeStyles, isPetQuarantined, safeImageUrl } from '../lib/pets';
import { useDialogFocus } from '../lib/useDialogFocus';

export default function PublicPetPassport({ petId, isLoggedIn = false, onClose, onGoLogin }) {
  const [pet, setPet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedLink, setCopiedLink] = useState(false);

  // Sync dynamic document title while passport is open
  useEffect(() => {
    const prevTitle = document.title;
    if (pet?.name) {
      document.title = `${pet.name} (#${pet.pet_id || petId}) — Campus Animal Passport | Task Force Bruno`;
    } else if (petId) {
      document.title = `Collar Passport #${petId} | Task Force Bruno`;
    }
    return () => {
      document.title = prevTitle;
    };
  }, [pet?.name, pet?.pet_id, petId]);

  const handleSharePassport = async () => {
    const idForUrl = pet?.pet_id || petId;
    const shareUrl = `${PUBLIC_APP_URL}/passport/${encodeURIComponent(idForUrl)}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: pet?.name ? `${pet.name} — CIT-U Animal Passport` : 'CIT-U Campus Animal Passport',
          text: `View official CIT-U Task Force Bruno passport for ${pet?.name || idForUrl}.`,
          url: shareUrl,
        });
        return;
      }
      await navigator.clipboard?.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore cancelled native share dialogs
    }
  };

  const loadPassport = useCallback(async () => {
    if (!petId) return;
    setLoading(true);
    setError('');
    const res = await apiGet(`/pets/${encodeURIComponent(petId)}/`, { auth: false });
    if (res.ok && res.data) {
      setPet(res.data);
      setNowMs(Date.now());
    } else {
      setPet(null);
      setError(res.error || `Animal record for ID "${petId}" was not found.`);
    }
    setLoading(false);
  }, [petId]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      if (!petId) return;
      setLoading(true);
      setError('');
      const res = await apiGet(`/pets/${encodeURIComponent(petId)}/`, { auth: false });
      if (!active) return;
      if (res.ok && res.data) {
        setPet(res.data);
        setNowMs(Date.now());
      } else {
        setPet(null);
        setError(res.error || `Animal record for ID "${petId}" was not found.`);
      }
      setLoading(false);
    };
    run();
    return () => {
      active = false;
    };
  }, [petId]);

  // Lock background scroll & trap focus inside passport dialog
  const dialogRef = useDialogFocus(true, { onEscape: onClose });

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const expiryMs = pet?.quarantine_expiry_date ? new Date(pet.quarantine_expiry_date).getTime() : NaN;
  const hasValidExpiry = !Number.isNaN(expiryMs);
  const isFullyVaccinated = Boolean(pet?.vaccination_status && pet.vaccination_status.toLowerCase().includes('fully'));
  const quarantined = isPetQuarantined(pet);
  const portraitUrl = safeImageUrl(pet?.primary_image);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-passport-title"
      onClick={() => onClose && onClose()}
      className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6 animate-fade-in"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        style={{ maxHeight: 'calc(100dvh - 1.5rem)' }}
        className="bg-white dark:bg-[#16161B] rounded-xl max-w-lg w-full shadow-2xl border border-[#E5E1D8] dark:border-[#2C2C36] flex flex-col overflow-hidden text-zinc-900 dark:text-zinc-100 text-left animate-scale-up focus:outline-none"
      >
        {/* Pinned Institutional Top Header — Clean & Uncluttered on 375px */}
        <div className="bg-[#580B15] dark:bg-[#141113] text-white px-4 py-3.5 flex items-center justify-between gap-2 border-b border-white/10 dark:border-[#24242C] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <img
              src="/logo.png"
              alt="Wildcat Welfare Portal crest"
              width={36}
              height={36}
              className="w-9 h-9 object-contain shrink-0 select-none"
            />
            <div className="min-w-0">
              <p className="text-[11px] text-[#E5C97B] font-medium leading-tight">
                Task Force Bruno · CIT-U
              </p>
              <h2
                id="public-passport-title"
                className="text-sm font-semibold tracking-tight leading-snug text-white"
              >
                Official Campus Animal Passport
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeToggle variant="on-maroon" />
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                aria-label="Close passport"
                className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors shrink-0"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {/* Scrollable Modal Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {loading ? (
            <div className="p-12 text-center space-y-3">
              <div className="w-8 h-8 border-3 border-slate-200 dark:border-zinc-800 border-t-[#5C0612] dark:border-t-[#DFBE6F] rounded-full animate-spin mx-auto" />
              <p className="text-xs text-slate-500 font-medium">Looking up collar tag #{petId}…</p>
            </div>
          ) : error ? (
            <div className="p-8 text-center space-y-3.5">
              <div className="w-12 h-12 rounded-2xl bg-rose-50 border border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <h3 className="text-sm font-bold text-slate-900">Tag Not Found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">{error}</p>
              <div className="flex items-center justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={loadPassport}
                  className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#5C0612] hover:bg-[#42040B] text-white rounded-xl text-xs font-semibold transition-colors"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="px-4 py-2 bg-slate-100 hover:bg-slate-200 rounded-xl text-xs font-semibold text-slate-700 transition-colors"
                  >
                    Close
                  </button>
                )}
              </div>
            </div>
          ) : (
            pet && (
              <div className="p-4 sm:p-6 space-y-4 sm:space-y-5">
                {/* Active Quarantine Caution Notice */}
                {quarantined && (
                  <div className="p-4 rounded-2xl bg-rose-50 border-2 border-rose-300 text-rose-950 space-y-2">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <div className="flex items-center gap-2 font-bold text-xs uppercase tracking-wide text-rose-900">
                        <ShieldAlert className="w-4 h-4 text-rose-700 shrink-0" />
                        <span>14-Day Health Observation (RA 9482)</span>
                      </div>
                      {hasValidExpiry && (
                        <span className="px-2.5 py-0.5 bg-rose-200 text-rose-950 rounded-full font-mono text-[10px] font-bold">
                          {(() => {
                            const diff = expiryMs - nowMs;
                            if (diff <= 0) return 'Observation Completed';
                            const days = Math.floor(diff / (1000 * 60 * 60 * 24));
                            const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
                            return `${days}d ${hours}h remaining`;
                          })()}
                        </span>
                      )}
                    </div>
                    <p className="text-xs leading-relaxed text-rose-900">
                      This animal is under mandatory 14-day rabies observation following a campus incident report. Please{' '}
                      <strong>do not feed, touch, or handle</strong>. Contact Campus Security or MDC if you notice unusual behavior.
                    </p>
                    {hasValidExpiry && (
                      <div className="text-[11px] font-mono text-rose-800 bg-rose-100/80 px-2.5 py-1.5 rounded-lg">
                        Release Date:{' '}
                        <strong>
                          {new Date(expiryMs).toLocaleString('en-US', {
                            year: 'numeric',
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: true,
                          })}
                        </strong>
                      </div>
                    )}
                  </div>
                )}

                {/* Profile Header */}
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 pb-4 border-b border-[#E5E1D8] dark:border-[#272730] text-center sm:text-left">
                  <div className="w-20 h-20 sm:w-22 sm:h-22 rounded-xl overflow-hidden border border-[#E5E1D8] dark:border-[#2C2C36] shrink-0 bg-[#F1EFEA] dark:bg-[#1E1E25]">
                    {portraitUrl ? (
                      <img src={portraitUrl} alt={pet.name} className="w-full h-full object-cover tfb-img-frame" />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-zinc-400 text-xs font-medium">
                        No Photo
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-baseline justify-center sm:justify-start gap-2">
                      <h3 className="font-editorial text-2xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
                        {pet.name}
                      </h3>
                      <span className="font-mono text-xs font-medium px-2 py-0.5 rounded-md bg-[#F1EFEA] dark:bg-[#1E1E25] text-zinc-700 dark:text-zinc-300 border border-[#E5E1D8] dark:border-[#2C2C36]">
                        {pet.pet_id}
                      </span>
                    </div>

                    <p className="text-xs text-zinc-500 font-medium">
                      {pet.species} · {pet.breed || 'Domestic Companion'} · {pet.gender || 'Unknown'}
                    </p>

                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 pt-1">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                          pet.pet_type === 'Campus Pet'
                            ? 'bg-[#6B0F1A]/8 text-[#6B0F1A] border-[#6B0F1A]/20'
                            : (pet.pet_type || '').toLowerCase().includes('stray')
                            ? 'bg-stone-100 text-stone-700 border-stone-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {pet.pet_type === 'Campus Pet'
                          ? 'Campus Resident'
                          : (pet.pet_type || '').toLowerCase().includes('stray')
                          ? 'Registered Stray'
                          : 'Available for Adoption'}
                      </span>

                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${getVaccinationBadgeStyles(
                          pet.vaccination_status
                        )}`}
                      >
                        {isFullyVaccinated
                          ? 'Fully Vaccinated - Rabies Valid'
                          : pet.vaccination_status || 'Not Vaccinated'}
                      </span>

                      {pet.spayed_neutered && (
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-medium bg-zinc-100 dark:bg-[#24242C] text-zinc-700 dark:text-zinc-200 border border-zinc-200 dark:border-[#32323D]">
                          TNR Sterilized
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Vitals & Territory — Flat Clean Definition Grid */}
                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-3.5 text-xs">
                  <div>
                    <dt className="text-[11px] font-medium text-zinc-500">Usual Campus Area</dt>
                    <dd className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {pet.found_near || 'CIT-U Campus Grounds'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] font-medium text-zinc-500">Feeding Station</dt>
                    <dd className="font-semibold text-zinc-900 dark:text-zinc-100 mt-0.5">
                      {pet.feeding_area || 'Scheduled Campus Feeding Station'}
                    </dd>
                  </div>
                  <div className="sm:col-span-2 pt-3 border-t border-[#ECE8E1] dark:border-[#24242C]">
                    <dt className="text-[11px] font-medium text-zinc-500 mb-1">
                      Temperament &amp; Interaction Notes
                    </dt>
                    <dd className="text-xs text-zinc-700 dark:text-zinc-300 leading-relaxed">
                      {pet.behavior_notes ||
                        'Friendly campus companion. Please do not feed harmful table scraps.'}
                    </dd>
                  </div>
                  <div className="sm:col-span-2 pt-3 border-t border-[#ECE8E1] dark:border-[#24242C]">
                    <dt className="text-[11px] font-medium text-zinc-500 mb-1">Physical Description</dt>
                    <dd className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                      {pet.description ||
                        pet.about_text ||
                        'Registered companion cared for under CIT-U Task Force Bruno.'}
                    </dd>
                  </div>
                </dl>

                {/* Emergency Hotline & Share Bar */}
                <div className="p-4 bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730] rounded-xl space-y-3 text-xs">
                  <div>
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100">
                      Campus Security &amp; Pet Care Hotline
                    </p>
                    <p className="text-zinc-600 dark:text-zinc-400 mt-0.5 leading-relaxed">
                      If this animal is injured, lost outside campus, or in distress, call MDC immediately:{' '}
                      <span className="font-mono font-semibold text-zinc-900 dark:text-zinc-100">
                        (032) 261-7741 / loc. 144
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <a
                      href="tel:0322617741"
                      className="flex-1 inline-flex items-center justify-center gap-1.5 h-10 px-4 bg-[#6B0F1A] hover:bg-[#520B13] text-white font-semibold rounded-lg text-xs transition-colors"
                    >
                      <PhoneCall className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Call MDC Office</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleSharePassport}
                      aria-label="Share passport link"
                      className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 rounded-lg border border-[#D4CEC3] dark:border-[#363642] bg-white dark:bg-[#1B1B21] hover:bg-[#F1EFEA] dark:hover:bg-[#23232B] text-zinc-800 dark:text-zinc-200 text-xs font-medium transition-colors"
                    >
                      {copiedLink ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{copiedLink ? 'Copied' : 'Share'}</span>
                    </button>
                  </div>
                </div>

                {/* Sign-In Invitation (only when logged out) */}
                {!isLoggedIn && onGoLogin && (
                  <div className="pt-2 border-t border-[#E5E1D8] dark:border-[#272730] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                    <p className="text-zinc-600 dark:text-zinc-400">
                      Sign in with your <strong className="text-zinc-900 dark:text-zinc-200">@cit.edu</strong> account to report sightings or apply for adoption.
                    </p>
                    <button
                      type="button"
                      onClick={onGoLogin}
                      className="h-9 px-4 bg-[#F1EFEA] dark:bg-[#1E1E25] hover:bg-[#E5E1D8] dark:hover:bg-[#272730] text-zinc-900 dark:text-zinc-100 border border-[#D4CEC3] dark:border-[#363642] font-semibold rounded-lg text-xs transition-colors shrink-0"
                    >
                      Sign In
                    </button>
                  </div>
                )}
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

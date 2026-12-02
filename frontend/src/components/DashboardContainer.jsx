import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Heart,
  HeartHandshake,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  Newspaper,
  Package,
  PawPrint,
  QrCode,
  X,
} from 'lucide-react';
import MedicalCrossIcon from './MedicalCrossIcon';
import NewsfeedView from './NewsfeedView';
import UserGuideModal from './UserGuideModal';
import EmergencyProtocolModal from './EmergencyProtocolModal';
import ProfileSettingsModal from './ProfileSettingsModal';
import UserAvatar from './UserAvatar';
import ThemeToggle from './ThemeToggle';
import { apiGet } from '../lib/api';
import { getUserDisplayName, getUserInitials } from '../lib/auth';

const QRScannerView = lazy(() => import('./QRScannerView'));
const PetProfileView = lazy(() => import('./PetProfileView'));
const PetListings = lazy(() => import('./PetListings'));
const SupplyLogistics = lazy(() => import('./SupplyLogistics'));
const AdoptionGallery = lazy(() => import('./AdoptionGallery'));
const ReportSightingView = lazy(() => import('./ReportSightingView'));
const SupportAndVolunteers = lazy(() => import('./SupportAndVolunteers'));
const CampusMap = lazy(() => import('./CampusMap'));

const NAV_ITEMS = [
  { key: 'newsfeed', label: 'Community Newsfeed', shortLabel: 'Feed', Icon: Newspaper },
  { key: 'campus-map', label: 'CIT-U Campus Map', shortLabel: 'Map', Icon: MapPin },
  { key: 'pet-listings', label: 'Pet Directory', shortLabel: 'Pets', Icon: PawPrint },
  { key: 'scanner', label: 'Collar QR Scanner', shortLabel: 'Scan', Icon: QrCode },
  { key: 'adoption', label: 'Adoption Portal', shortLabel: 'Adopt', Icon: Heart },
  { key: 'report', label: 'Report Sighting', shortLabel: 'Report', Icon: AlertTriangle },
  { key: 'support', label: 'Support & Volunteers', shortLabel: 'Support', Icon: HeartHandshake },
  { key: 'resources', label: 'Supply Logistics', shortLabel: 'Supplies', Icon: Package },
];

const VALID_TABS = new Set(NAV_ITEMS.map((i) => i.key));

function getTabFromUrl() {
  try {
    const segs = window.location.pathname.split('/').filter(Boolean);
    if (segs[0] === 'student' && segs[1] && segs[1] !== 'dashboard' && VALID_TABS.has(segs[1])) {
      return segs[1];
    }
  } catch {
    // Ignore malformed pathname
  }
  return null;
}

function TabSpinner() {
  return (
    <div className="w-full py-16 flex flex-col items-center justify-center text-zinc-500">
      <div className="w-6 h-6 border-2 border-[#E5E1D8] dark:border-zinc-800 border-t-[#6B0F1A] dark:border-t-[#DFBE6F] rounded-full animate-spin mb-2.5" />
      <span className="text-xs font-medium">Loading view…</span>
    </div>
  );
}

export default function DashboardContainer({ session, onLogout, onProfileUpdated }) {
  const [currentTab, setCurrentTab] = useState(() => {
    const urlTab = getTabFromUrl();
    if (urlTab) return urlTab;
    const saved = localStorage.getItem('tfb_user_tab');
    return saved && VALID_TABS.has(saved) ? saved : 'newsfeed';
  });

  const [activePetId, setActivePetId] = useState(null);
  const [prefilledSightingZone, setPrefilledSightingZone] = useState('');
  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const onboardingKey = `tfb_onboarding_completed_${(session?.email || 'guest').trim().toLowerCase()}`;
  const [isGuideOpen, setIsGuideOpen] = useState(() => {
    try {
      return (
        localStorage.getItem(onboardingKey) !== 'true' &&
        localStorage.getItem('tfb_onboarding_completed') !== 'true'
      );
    } catch {
      return false;
    }
  });
  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);
  const [pets, setPets] = useState([]);
  const [loadingPets, setLoadingPets] = useState(false);
  const [petsError, setPetsError] = useState('');

  const displayName = getUserDisplayName(session, 'Community Member');
  const initials = getUserInitials(session, 'CM');
  const currentNav = NAV_ITEMS.find((i) => i.key === currentTab) || NAV_ITEMS[0];

  const handleCloseGuide = () => {
    setIsGuideOpen(false);
    try {
      localStorage.setItem(onboardingKey, 'true');
      localStorage.setItem('tfb_onboarding_completed', 'true');
    } catch {
      // Ignore storage errors
    }
  };

  const fetchAllPets = useCallback(async () => {
    setLoadingPets(true);
    setPetsError('');
    const res = await apiGet('/pets/');
    if (res.ok && Array.isArray(res.data)) {
      setPets(res.data);
    } else if (!res.aborted) {
      setPetsError(res.error || 'Unable to load the campus pet directory.');
    }
    setLoadingPets(false);
  }, []);

  useEffect(() => {
    localStorage.setItem('tfb_user_tab', currentTab);
    document.title = `${currentNav.label} — Wildcat Welfare Portal | Task Force Bruno`;
    try {
      const targetUrl = currentTab === 'newsfeed' ? '/student/dashboard' : `/student/${currentTab}`;
      if (window.location.pathname !== targetUrl) {
        window.history.replaceState(null, '', targetUrl);
      }
    } catch {
      // Ignore history errors
    }
  }, [currentTab, currentNav.label]);

  useEffect(() => {
    const onPopState = () => {
      const urlTab = getTabFromUrl();
      if (urlTab) {
        setCurrentTab(urlTab);
        setActivePetId(null);
      } else if (window.location.pathname === '/student/dashboard') {
        setCurrentTab('newsfeed');
        setActivePetId(null);
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (currentTab !== 'pet-listings') return undefined;
    const controller = new AbortController();
    const run = async () => {
      setLoadingPets(true);
      setPetsError('');
      const res = await apiGet('/pets/', { signal: controller.signal });
      if (controller.signal.aborted) return;
      if (res.ok && Array.isArray(res.data)) {
        setPets(res.data);
      } else {
        setPetsError(res.error || 'Unable to load the campus pet directory.');
      }
      setLoadingPets(false);
    };
    run();
    return () => controller.abort();
  }, [currentTab]);

  useEffect(() => {
    if (!isMobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileOpen]);

  const navigateTo = (tabKey) => {
    setCurrentTab(tabKey);
    setActivePetId(null);
    setIsMobileOpen(false);
    try {
      const targetUrl = tabKey === 'newsfeed' ? '/student/dashboard' : `/student/${tabKey}`;
      if (window.location.pathname !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }
    } catch {
      // Ignore history API errors
    }
  };

  return (
    <div className="h-dvh bg-[#F7F6F3] dark:bg-[#0E0E11] flex text-zinc-900 dark:text-zinc-100 font-sans antialiased relative overflow-hidden">
      <a
        href="#student-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[130] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#6B0F1A] focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      <UserGuideModal isOpen={isGuideOpen} onClose={handleCloseGuide} />

      <EmergencyProtocolModal
        isOpen={isEmergencyOpen}
        onClose={() => setIsEmergencyOpen(false)}
        onNavigateToReport={() => navigateTo('report')}
      />

      <ProfileSettingsModal
        isOpen={isProfileOpen}
        onClose={() => setIsProfileOpen(false)}
        session={session}
        onProfileUpdated={onProfileUpdated}
      />

      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-30 md:hidden animate-fade-in"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Sidebar Navigation */}
      <aside
        aria-label="Main navigation"
        className={`
          w-64 max-w-[82vw] bg-[#520A14] dark:bg-[#121216] text-white flex flex-col justify-between border-r border-black/15 dark:border-[#24242C] shrink-0
          fixed md:sticky top-0 h-dvh z-40 shadow-2xl md:shadow-none transition-transform duration-200 ease-out overscroll-contain
          ${isMobileOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'}
        `}
      >
        <div className="flex flex-col min-h-0 flex-1">
          <div className="px-4 h-14 border-b border-white/10 dark:border-[#24242C] flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <img
                src="/logo.png"
                alt="Wildcat Welfare Portal crest"
                width={32}
                height={32}
                className="w-8 h-8 object-contain shrink-0 select-none"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold tracking-tight text-white leading-tight truncate">
                  Task Force Bruno
                </p>
                <p className="text-[11px] text-white/60 leading-tight truncate">
                  Wildcat Welfare Portal
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsMobileOpen(false)}
              aria-label="Close navigation menu"
              className="md:hidden p-1.5 text-white/70 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-0.5 overflow-y-auto overscroll-contain flex-1">
            {NAV_ITEMS.map(({ key, label, Icon }) => {
              const isActive = currentTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => navigateTo(key)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] transition-colors text-left ${
                    isActive
                      ? 'bg-white/14 text-white font-semibold'
                      : 'text-white/75 dark:text-zinc-400 hover:bg-white/[0.07] hover:text-white font-medium'
                  }`}
                >
                  <Icon
                    aria-hidden="true"
                    strokeWidth={1.65}
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#DFBE6F]' : 'text-white/55 dark:text-zinc-500'
                    }`}
                  />
                  <span className="truncate">{label}</span>
                </button>
              );
            })}

            <div className="pt-3 mt-3 border-t border-white/10 dark:border-[#24242C] space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setIsEmergencyOpen(true);
                  setIsMobileOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-rose-200 hover:text-white hover:bg-rose-500/15 transition-colors text-left"
              >
                <MedicalCrossIcon className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                <span className="truncate">Bite &amp; Emergency Guide</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsGuideOpen(true);
                  setIsMobileOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-white/75 hover:text-white hover:bg-white/[0.07] transition-colors text-left"
              >
                <BookOpen className="w-4 h-4 text-white/55 shrink-0" strokeWidth={1.65} aria-hidden="true" />
                <span className="truncate">Getting Started Guide</span>
              </button>
            </div>
          </nav>
        </div>

        {/* Clean Single-Row User Footer */}
        <div className="border-t border-white/10 dark:border-[#24242C] p-3 flex flex-col gap-2.5 shrink-0 bg-black/15 dark:bg-white/[0.02]">
          <ThemeToggle variant="sidebar" />

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setIsProfileOpen(true);
                setIsMobileOpen(false);
              }}
              aria-label="Edit Profile"
              title="Edit profile info and photo"
              className="flex-1 flex items-center gap-2.5 min-w-0 p-1.5 rounded-lg hover:bg-white/10 transition-colors text-left"
            >
              <UserAvatar
                src={session?.avatar_url}
                initials={initials}
                name={displayName}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-white leading-tight truncate">{displayName}</p>
                <p className="text-[11px] text-white/60 truncate mt-0.5">{session?.email || ''}</p>
              </div>
            </button>

            <button
              type="button"
              onClick={onLogout}
              aria-label="Sign Out"
              title="Sign Out"
              className="p-2 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors shrink-0"
            >
              <LogOut className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Container */}
      <main id="student-main-content" className="flex-1 flex flex-col h-dvh overflow-hidden relative min-w-0 pb-15 md:pb-0">
        {/* Clean Single-Row Top Header */}
        <header className="h-14 bg-white dark:bg-[#141418] border-b border-[#E5E1D8] dark:border-[#24242C] flex items-center justify-between gap-3 px-3 sm:px-6 shrink-0 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              aria-label="Open navigation menu"
              className="md:hidden w-9 h-9 inline-flex items-center justify-center text-zinc-700 dark:text-zinc-200 border border-[#E5E1D8] dark:border-[#2C2C36] rounded-lg hover:bg-[#F1EFEA] dark:hover:bg-[#1E1E25] transition-colors shrink-0"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>

            <h1 className="text-[15px] sm:text-base font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight truncate">
              {currentNav.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:block">
              <ThemeToggle variant="compact" />
            </div>

            <button
              type="button"
              onClick={() => setIsEmergencyOpen(true)}
              aria-label="Emergency Protocol"
              title="Immediate Bite & Injury Protocol (RA 9482)"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 rounded-lg border border-[#E5E1D8] dark:border-[#2C2C36] bg-white dark:bg-[#1B1B21] hover:border-rose-300 dark:hover:border-rose-500/40 hover:bg-rose-50/50 dark:hover:bg-rose-500/10 text-zinc-800 dark:text-zinc-100 text-xs font-medium transition-colors"
            >
              <MedicalCrossIcon className="w-3.5 h-3.5 text-[#BE123C] dark:text-rose-400 shrink-0" />
              <span className="hidden sm:inline">Emergency</span>
            </button>

            <button
              type="button"
              onClick={() => setIsProfileOpen(true)}
              aria-label="Open profile settings"
              title="Edit Profile & Photo"
              className="inline-flex items-center gap-2 h-9 pl-1 pr-1 lg:pr-2.5 rounded-lg border border-[#E5E1D8] dark:border-[#2C2C36] bg-white dark:bg-[#1B1B21] hover:bg-[#F1EFEA] dark:hover:bg-[#23232B] text-zinc-700 dark:text-zinc-200 text-xs font-medium transition-colors"
            >
              <UserAvatar
                src={session?.avatar_url}
                initials={initials}
                name={displayName}
                size="sm"
                roundedClass="rounded-md"
              />
              <span className="hidden lg:inline max-w-[128px] truncate">{displayName}</span>
            </button>
          </div>
        </header>

        {/* Active View Surface */}
        <div className="flex-1 relative min-h-0 bg-[#F7F6F3] dark:bg-[#0E0E11] overflow-y-auto scroll-pt-4 scroll-pb-20">
          {currentTab === 'newsfeed' && (
            <div className="w-full p-4 sm:p-6">
              <NewsfeedView session={session} />
            </div>
          )}

          {currentTab === 'campus-map' && (
            <div className="w-full p-4 sm:p-6">
              <Suspense fallback={<TabSpinner />}>
                <CampusMap
                  mode="explorer"
                  onReportAtZone={(zoneName) => {
                    setPrefilledSightingZone(zoneName);
                    navigateTo('report');
                  }}
                  onInspectPet={(petId) => {
                    setCurrentTab('scanner');
                    setActivePetId(petId);
                  }}
                />
              </Suspense>
            </div>
          )}

          {currentTab === 'pet-listings' && (
            <div className="w-full p-4 sm:p-6">
              <div className="w-full pb-6">
                <Suspense fallback={<TabSpinner />}>
                  <PetListings
                    pets={pets}
                    loadingPets={loadingPets}
                    loadError={petsError}
                    onRefresh={fetchAllPets}
                    readOnly
                  />
                </Suspense>
              </div>
            </div>
          )}

          {currentTab === 'scanner' && (
            <div className="w-full p-4 sm:p-6">
              <Suspense fallback={<TabSpinner />}>
                {!activePetId ? (
                  <QRScannerView onProfileIdentified={(id) => setActivePetId(id)} />
                ) : (
                  <PetProfileView
                    petId={activePetId}
                    onBackToScanner={() => setActivePetId(null)}
                  />
                )}
              </Suspense>
            </div>
          )}

          {currentTab === 'report' && (
            <div className="w-full p-4 sm:p-6">
              <Suspense fallback={<TabSpinner />}>
                <ReportSightingView
                  key={prefilledSightingZone || 'default-zone'}
                  session={session}
                  initialZone={prefilledSightingZone}
                />
              </Suspense>
            </div>
          )}

          {currentTab === 'adoption' && (
            <div className="w-full p-4 sm:p-6">
              <Suspense fallback={<TabSpinner />}>
                <AdoptionGallery session={session} />
              </Suspense>
            </div>
          )}

          {currentTab === 'support' && (
            <div className="w-full p-4 sm:p-6">
              <Suspense fallback={<TabSpinner />}>
                <SupportAndVolunteers session={session} />
              </Suspense>
            </div>
          )}

          {currentTab === 'resources' && (
            <div className="w-full p-4 sm:p-6">
              <Suspense fallback={<TabSpinner />}>
                <SupplyLogistics />
              </Suspense>
            </div>
          )}
        </div>
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 dark:bg-[#141418]/95 backdrop-blur-md border-t border-[#E5E1D8] dark:border-[#24242C] z-30 pb-safe"
      >
        <div className="flex items-center justify-around h-15 px-1">
          {[
            { key: 'newsfeed', label: 'Feed', Icon: Newspaper },
            { key: 'campus-map', label: 'Map', Icon: MapPin },
            { key: 'scanner', label: 'Scan', Icon: QrCode },
            { key: 'report', label: 'Report', Icon: AlertTriangle },
          ].map(({ key, label, Icon }) => {
            const isActive = currentTab === key;
            return (
              <button
                key={key}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => navigateTo(key)}
                className={`relative flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors ${
                  isActive
                    ? 'text-[#6B0F1A] dark:text-[#DFBE6F] font-semibold'
                    : 'text-zinc-500 dark:text-zinc-400 font-medium'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-b-full bg-[#6B0F1A] dark:bg-[#DFBE6F]" />
                )}
                <Icon className="w-5 h-5" aria-hidden="true" />
                <span className="text-[11px] mt-0.5 leading-none">{label}</span>
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setIsMobileOpen(true)}
            className={`relative flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors ${
              ['pet-listings', 'adoption', 'support', 'resources'].includes(currentTab)
                ? 'text-[#6B0F1A] dark:text-[#DFBE6F] font-semibold'
                : 'text-zinc-500 dark:text-zinc-400 font-medium'
            }`}
          >
            {['pet-listings', 'adoption', 'support', 'resources'].includes(currentTab) && (
              <span className="absolute top-0 inset-x-4 h-0.5 rounded-b-full bg-[#6B0F1A] dark:bg-[#DFBE6F]" />
            )}
            <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
            <span className="text-[11px] mt-0.5 leading-none">More</span>
          </button>
        </div>
      </nav>
    </div>
  );
}

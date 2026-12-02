import { useState, useEffect, useCallback, lazy, Suspense } from 'react';
import {
  BarChart3,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Download,
  LogOut,
  MapPin,
  Megaphone,
  Menu,
  MoreHorizontal,
  Newspaper,
  Package,
  PawPrint,
  PlusCircle,
  Siren,
  Stethoscope,
  X,
} from 'lucide-react';
import MedicalCrossIcon from './MedicalCrossIcon';
import EmergencyProtocolModal from './EmergencyProtocolModal';
import ProfileSettingsModal from './ProfileSettingsModal';
import UserAvatar from './UserAvatar';
import ThemeToggle from './ThemeToggle';
import { apiGet } from '../lib/api';
import { getUserDisplayName, getUserInitials } from '../lib/auth';
import { downloadCsv } from '../lib/csv';

const NewsfeedView = lazy(() => import('./NewsfeedView'));
const PendingApplications = lazy(() => import('./PendingApplications'));
const PetListings = lazy(() => import('./PetListings'));
const AddNewPet = lazy(() => import('./AddNewPet'));
const MedicalLogs = lazy(() => import('./MedicalLogs'));
const InventoryControl = lazy(() => import('./InventoryControl'));
const SightingTriage = lazy(() => import('./SightingTriage'));
const PostAnnouncement = lazy(() => import('./PostAnnouncement'));
const CampusMap = lazy(() => import('./CampusMap'));

const STAFF_NAV_ITEMS = [
  { key: 'Pet Listings', label: 'Pet Directory', Icon: PawPrint },
  { key: 'Campus Map', label: 'CIT-U Campus Map', Icon: MapPin },
  { key: 'Pending Applications', label: 'Applications', Icon: ClipboardCheck },
  { key: 'Sighting Reports', label: 'Sighting Reports', Icon: Siren },
  { key: 'Medical Logs', label: 'Medical & Vaccines', Icon: Stethoscope },
  { key: 'Add New Pet', label: 'Add New Pet', Icon: PlusCircle },
  { key: 'Inventory Control', label: 'Inventory Control', Icon: Package },
  { key: 'Community Newsfeed', label: 'Community Newsfeed', Icon: Newspaper },
  { key: 'Broadcast Bulletin', label: 'Broadcast Bulletin', Icon: Megaphone },
];

const VALID_MENUS = new Set(STAFF_NAV_ITEMS.map((i) => i.key));

const STAFF_BACKDROP_MAP = {
  'Pet Listings': 'pet-listings',
  'Campus Map': 'campus-map',
  'Pending Applications': 'applications',
  'Sighting Reports': 'sightings',
  'Medical Logs': 'medical',
  'Add New Pet': 'add-pet',
  'Inventory Control': 'inventory',
  'Community Newsfeed': 'newsfeed',
  'Broadcast Bulletin': 'broadcast',
};

const STAFF_SLUG_TO_MENU = Object.fromEntries(
  Object.entries(STAFF_BACKDROP_MAP).map(([menu, slug]) => [slug, menu])
);

function getStaffMenuFromUrl() {
  try {
    const segs = window.location.pathname.split('/').filter(Boolean);
    if (segs[0] === 'mdc' && segs[1] && segs[1] !== 'dashboard' && STAFF_SLUG_TO_MENU[segs[1]]) {
      return STAFF_SLUG_TO_MENU[segs[1]];
    }
  } catch {
    // Ignore malformed pathname
  }
  return null;
}

function StaffSpinner() {
  return (
    <div className="w-full py-16 flex flex-col items-center justify-center text-zinc-500">
      <div className="w-6 h-6 border-2 border-[#E5E1D8] dark:border-zinc-800 border-t-[#6B0F1A] dark:border-t-[#DFBE6F] rounded-full animate-spin mb-2.5" />
      <span className="text-xs font-medium">Loading staff workspace…</span>
    </div>
  );
}

export default function StaffDashboard({ session, onLogout, onProfileUpdated }) {
  const [activeMenu, setActiveMenu] = useState(() => {
    const urlMenu = getStaffMenuFromUrl();
    if (urlMenu) return urlMenu;
    const saved = localStorage.getItem('tfb_staff_tab');
    return saved && VALID_MENUS.has(saved) ? saved : 'Pet Listings';
  });

  const [pets, setPets] = useState([]);
  const [includeArchived, setIncludeArchived] = useState(false);
  const [loadingPets, setLoadingPets] = useState(false);
  const [petsError, setPetsError] = useState('');

  const [isMobileOpen, setIsMobileOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);
  const [showKpiStrip, setShowKpiStrip] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );
  const [exportingCsv, setExportingCsv] = useState('');
  const [exportError, setExportError] = useState('');
  const [inspectedPetId, setInspectedPetId] = useState('');

  const [inventoryItems, setInventoryItems] = useState([]);
  const [transactionLedger, setTransactionLedger] = useState([]);
  const [loadingInventory, setLoadingInventory] = useState(false);
  const [inventoryError, setInventoryError] = useState('');

  const [summary, setSummary] = useState(null);

  const displayName = getUserDisplayName(session, 'MDC Staff');
  const initials = getUserInitials(session, 'MS');
  const currentNav = STAFF_NAV_ITEMS.find((i) => i.key === activeMenu) || STAFF_NAV_ITEMS[0];

  useEffect(() => {
    localStorage.setItem('tfb_staff_tab', activeMenu);
    document.title = `${currentNav.label} — MDC Operations | Task Force Bruno`;
    try {
      const slug = STAFF_BACKDROP_MAP[activeMenu];
      const targetUrl = activeMenu === 'Pet Listings' || !slug ? '/mdc/dashboard' : `/mdc/${slug}`;
      if (window.location.pathname !== targetUrl) {
        window.history.replaceState(null, '', targetUrl);
      }
    } catch {
      // Ignore history API errors
    }
  }, [activeMenu, currentNav.label]);

  useEffect(() => {
    const onPopState = () => {
      const urlMenu = getStaffMenuFromUrl();
      if (urlMenu) {
        setActiveMenu(urlMenu);
      } else if (window.location.pathname === '/mdc/dashboard') {
        setActiveMenu('Pet Listings');
      }
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const fetchStaffSummary = useCallback(async (signal) => {
    const res = await apiGet('/staff/summary/', { signal });
    if (!signal?.aborted && res.ok && res.data) {
      setSummary(res.data);
    }
  }, []);

  const fetchAllRegisteredPets = useCallback(
    async (withArchived = includeArchived) => {
      setLoadingPets(true);
      setPetsError('');
      const query = withArchived ? '/pets/?include_archived=true' : '/pets/';
      const [res] = await Promise.all([apiGet(query), fetchStaffSummary()]);
      if (res.ok && Array.isArray(res.data)) {
        setPets(res.data);
      } else if (!res.aborted) {
        setPetsError(res.error || 'Unable to load pet records.');
      }
      setLoadingPets(false);
    },
    [includeArchived, fetchStaffSummary]
  );

  const fetchInventory = useCallback(async () => {
    setLoadingInventory(true);
    setInventoryError('');
    const [invRes, ledRes] = await Promise.all([
      apiGet('/inventory/'),
      apiGet('/inventory/transactions/'),
    ]);
    if (invRes.ok && Array.isArray(invRes.data)) {
      setInventoryItems(invRes.data);
    } else if (!invRes.aborted) {
      setInventoryError(invRes.error || 'Unable to load inventory records.');
    }
    if (ledRes.ok && Array.isArray(ledRes.data)) {
      setTransactionLedger(ledRes.data);
    }
    setLoadingInventory(false);
    fetchStaffSummary();
  }, [fetchStaffSummary]);

  useEffect(() => {
    const controller = new AbortController();
    const loadInitial = async () => {
      setLoadingPets(true);
      setLoadingInventory(true);
      const [petsRes, invRes, ledRes, sumRes] = await Promise.all([
        apiGet('/pets/', { signal: controller.signal }),
        apiGet('/inventory/', { signal: controller.signal }),
        apiGet('/inventory/transactions/', { signal: controller.signal }),
        apiGet('/staff/summary/', { signal: controller.signal }),
      ]);
      if (controller.signal.aborted) return;

      if (petsRes.ok && Array.isArray(petsRes.data)) {
        setPets(petsRes.data);
      } else {
        setPetsError(petsRes.error || 'Unable to load pet records.');
      }

      if (invRes.ok && Array.isArray(invRes.data)) {
        setInventoryItems(invRes.data);
      } else {
        setInventoryError(invRes.error || 'Unable to load inventory records.');
      }

      if (ledRes.ok && Array.isArray(ledRes.data)) {
        setTransactionLedger(ledRes.data);
      }

      if (sumRes.ok && sumRes.data) {
        setSummary(sumRes.data);
      }

      setLoadingPets(false);
      setLoadingInventory(false);
    };
    loadInitial();

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchStaffSummary();
      }
    }, 60000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        fetchStaffSummary();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      controller.abort();
      clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [fetchStaffSummary]);

  useEffect(() => {
    if (!isMobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setIsMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileOpen]);

  const handleMenuChange = (menu) => {
    setActiveMenu(menu);
    setIsMobileOpen(false);
    try {
      const slug = STAFF_BACKDROP_MAP[menu];
      const targetUrl = menu === 'Pet Listings' || !slug ? '/mdc/dashboard' : `/mdc/${slug}`;
      if (window.location.pathname !== targetUrl) {
        window.history.pushState(null, '', targetUrl);
      }
    } catch {
      // Ignore history API errors
    }
    if (menu === 'Pet Listings' || menu === 'Medical Logs') {
      fetchAllRegisteredPets();
    }
    if (menu === 'Inventory Control') {
      fetchInventory();
    }
    fetchStaffSummary();
  };

  const handleToggleArchived = (nextVal) => {
    setIncludeArchived(nextVal);
    fetchAllRegisteredPets(nextVal);
  };

  const handleExportCsv = async (kind) => {
    if (exportingCsv) return;
    setExportingCsv(kind);
    const stamp = new Date().toISOString().slice(0, 10);
    try {
      if (kind === 'pets') {
        const res = await apiGet('/pets/?include_archived=true');
        const list = res.ok && Array.isArray(res.data) ? res.data : pets;
        downloadCsv(
          `tfb-pet-registry-${stamp}.csv`,
          [
            'Pet ID',
            'Name',
            'Species',
            'Type',
            'Breed',
            'Gender',
            'Age',
            'Vaccination Status',
            'Spayed/Neutered (TNR)',
            'Adoption Status',
            'Quarantined',
            'Campus Zone',
            'Archived At',
          ],
          list.map((p) => [
            p.pet_id,
            p.name,
            p.species,
            p.pet_type,
            p.breed || '',
            p.gender || '',
            p.age || '',
            p.vaccination_status || 'Not Vaccinated',
            p.spayed_neutered ? 'Yes' : 'No',
            p.adoption_status || '',
            p.is_quarantined ? `Yes (until ${p.quarantine_until || 'TBD'})` : 'No',
            p.found_near || '',
            p.archived_at || '',
          ])
        );
      } else if (kind === 'clinical') {
        setExportError('');
        const [medRes, vacRes] = await Promise.all([
          apiGet('/medical/all/'),
          apiGet('/vaccinations/all/'),
        ]);
        if (!medRes.ok || !vacRes.ok) {
          setExportError(medRes.error || vacRes.error || 'Unable to export clinical report. Please try again.');
          return;
        }
        const meds = Array.isArray(medRes.data) ? medRes.data : [];
        const vacs = Array.isArray(vacRes.data) ? vacRes.data : [];
        const rows = [
          ...meds.map((m) => [
            'Medical Record',
            m.record_id,
            m.pet_id,
            m.record_type,
            m.log_date,
            m.next_followup_date || '',
            m.medication_prescribed || '',
            m.veterinarian || '',
            m.notes || '',
          ]),
          ...vacs.map((v) => [
            'Vaccination',
            v.log_id,
            v.pet_id,
            v.vaccine_name,
            v.administered_date,
            v.next_due_date || '',
            v.batch_lot_number || '',
            v.administered_by || '',
            `Weight: ${v.weight_at_vaccination || 'N/A'}`,
          ]),
        ];
        downloadCsv(
          `tfb-ra9482-clinical-report-${stamp}.csv`,
          [
            'Entry Category',
            'Record ID',
            'Pet ID',
            'Type / Vaccine',
            'Date',
            'Next Follow-up / Due Date',
            'Medication / Batch',
            'Attending Clinician',
            'Clinical Notes',
          ],
          rows
        );
      } else if (kind === 'inventory') {
        const res = await apiGet('/inventory/transactions/');
        const txs = res.ok && Array.isArray(res.data) ? res.data : transactionLedger;
        downloadCsv(
          `tfb-inventory-audit-${stamp}.csv`,
          [
            'Transaction ID',
            'Item',
            'Unit',
            'Direction',
            'Quantity Changed',
            'Reason',
            'Supplier / Donor',
            'Logged By',
            'Timestamp',
          ],
          txs.map((t) => [
            t.transaction_id,
            t.inventory?.item_name || `Item #${t.item_id}`,
            t.inventory?.unit || '',
            t.transaction_type,
            t.quantity_changed,
            t.reason || '',
            t.supplier_donor || '',
            t.logged_by || 'MDC Staff',
            t.logged_at || '',
          ])
        );
      }
    } finally {
      setExportingCsv('');
    }
  };

  const getBadgeForMenu = (key) => {
    if (!summary) return null;
    if (key === 'Pending Applications' && summary.pending_applications_total > 0) {
      return { count: summary.pending_applications_total, urgent: false };
    }
    if (key === 'Sighting Reports') {
      if (summary.urgent_sightings > 0) {
        return { count: summary.urgent_sightings, urgent: true };
      }
      if (summary.pending_sightings > 0) {
        return { count: summary.pending_sightings, urgent: false };
      }
    }
    if (key === 'Medical Logs') {
      if (summary.active_quarantines > 0) {
        return { count: summary.active_quarantines, urgent: true };
      }
      if (summary.overdue_vaccines > 0) {
        return { count: summary.overdue_vaccines, urgent: false };
      }
    }
    if (key === 'Inventory Control' && summary.low_stock_items > 0) {
      return { count: summary.low_stock_items, urgent: true };
    }
    return null;
  };

  const vaxPct =
    summary && summary.total_active_pets > 0
      ? Math.round((summary.fully_vaccinated_pets / summary.total_active_pets) * 100)
      : 0;
  const tnrPct =
    summary && summary.total_active_pets > 0
      ? Math.round((summary.tnr_certified_pets / summary.total_active_pets) * 100)
      : 0;

  return (
    <div className="h-dvh flex bg-[#F7F6F3] dark:bg-[#0E0E11] text-zinc-900 dark:text-zinc-100 font-sans antialiased relative overflow-hidden">
      <a
        href="#staff-main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[130] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-[#6B0F1A] focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>

      {/* Mobile Drawer Backdrop */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-[2px] z-30 md:hidden animate-fade-in"
          onClick={() => setIsMobileOpen(false)}
        />
      )}

      {/* Staff Sidebar */}
      <aside
        aria-label="Staff navigation"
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
                <p className="text-[11px] text-[#E5C97B] leading-tight truncate">
                  MDC Operations
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsMobileOpen(false)}
              aria-label="Close staff menu"
              className="md:hidden p-1.5 text-white/70 hover:text-white rounded-lg hover:bg-white/10 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-3 space-y-0.5 overflow-y-auto overscroll-contain flex-1">
            {STAFF_NAV_ITEMS.map(({ key, label, Icon }) => {
              const isActive = activeMenu === key;
              const badge = getBadgeForMenu(key);
              return (
                <button
                  key={key}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleMenuChange(key)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-[13px] transition-colors text-left ${
                    isActive
                      ? 'bg-white/14 text-white font-semibold'
                      : 'text-white/75 dark:text-zinc-400 hover:bg-white/[0.07] hover:text-white font-medium'
                  }`}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon
                      aria-hidden="true"
                      strokeWidth={1.65}
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#DFBE6F]' : 'text-white/55 dark:text-zinc-500'
                      }`}
                    />
                    <span className="truncate">{label}</span>
                  </span>

                  {badge && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[11px] font-semibold tabular-nums shrink-0 ${
                        badge.urgent
                          ? 'bg-rose-500 text-white'
                          : 'bg-white/15 text-white'
                      }`}
                    >
                      {badge.count}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="pt-3 mt-3 border-t border-white/10 dark:border-[#24242C]">
              <button
                type="button"
                onClick={() => {
                  setIsEmergencyOpen(true);
                  setIsMobileOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-[13px] font-medium text-rose-200 hover:text-white hover:bg-rose-500/15 transition-colors text-left"
              >
                <MedicalCrossIcon className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                <span className="truncate">Bite Protocol (RA 9482)</span>
              </button>
            </div>
          </nav>
        </div>

        {/* Clean Single-Row Staff Footer */}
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

      {/* Main Content */}
      <main id="staff-main-content" className="flex-1 flex flex-col h-dvh overflow-hidden min-w-0 pb-15 md:pb-0">
        <header className="shrink-0 h-14 bg-white dark:bg-[#141418] border-b border-[#E5E1D8] dark:border-[#24242C] flex items-center justify-between gap-2 px-3 sm:px-6 z-10">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileOpen(true)}
              aria-label="Open staff menu"
              className="md:hidden w-9 h-9 inline-flex items-center justify-center text-zinc-700 dark:text-zinc-200 border border-[#E5E1D8] dark:border-[#2C2C36] rounded-lg hover:bg-[#F1EFEA] dark:hover:bg-[#1E1E25] transition-colors shrink-0"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>

            <h1 className="text-[15px] sm:text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100 truncate">
              {currentNav.label}
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden md:block">
              <ThemeToggle variant="compact" />
            </div>

            <button
              type="button"
              onClick={() => setShowKpiStrip((prev) => !prev)}
              aria-expanded={showKpiStrip}
              aria-label="Toggle KPI Summary and CSV Exports"
              title="Toggle MDC KPI Summary & CSV Exports"
              className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 sm:px-3 bg-white dark:bg-[#1B1B21] hover:bg-[#F1EFEA] dark:hover:bg-[#23232B] border border-[#E5E1D8] dark:border-[#2C2C36] text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium transition-colors"
            >
              <BarChart3 className="w-3.5 h-3.5 text-[#6B0F1A] dark:text-[#DFBE6F] shrink-0" aria-hidden="true" />
              <span className="hidden sm:inline">KPIs &amp; CSV</span>
              {showKpiStrip ? (
                <ChevronUp className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsEmergencyOpen(true)}
              aria-label="Bite Protocol (RA 9482)"
              title="Bite Protocol & Rabies Guidelines (RA 9482)"
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 bg-white dark:bg-[#1B1B21] hover:border-rose-300 dark:hover:border-rose-500/40 hover:bg-rose-50/50 dark:hover:bg-rose-500/10 border border-[#E5E1D8] dark:border-[#2C2C36] text-zinc-800 dark:text-zinc-100 rounded-lg text-xs font-medium transition-colors"
            >
              <MedicalCrossIcon className="w-3.5 h-3.5 text-[#BE123C] dark:text-rose-400 shrink-0" />
              <span>Bite Protocol</span>
            </button>

            <button
              type="button"
              onClick={() => setIsProfileOpen(true)}
              aria-label="Open staff profile settings"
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
              <span className="hidden lg:inline max-w-[120px] truncate">{displayName}</span>
            </button>
          </div>
        </header>

        <ProfileSettingsModal
          isOpen={isProfileOpen}
          onClose={() => setIsProfileOpen(false)}
          session={session}
          onProfileUpdated={onProfileUpdated}
        />

        <EmergencyProtocolModal
          isOpen={isEmergencyOpen}
          onClose={() => setIsEmergencyOpen(false)}
          onNavigateToReport={() => {
            setActiveMenu('Sighting Reports');
            setIsMobileOpen(false);
          }}
        />

        <div className="flex-1 relative min-h-0 bg-[#F7F6F3] dark:bg-[#0E0E11] overflow-y-auto scroll-pt-4 scroll-pb-20 p-4 sm:p-6 space-y-5">
          {/* Unified Architectural MDC Operations KPI & CSV Export Bar */}
          {showKpiStrip && summary && (
            <section
              aria-label="MDC operations summary"
              className="w-full bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl overflow-hidden animate-fade-in"
            >
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-[#E5E1D8] dark:divide-[#272730] text-left">
                <div className="px-4 py-3">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 block">Active Pets</span>
                  <span className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums mt-0.5 block">
                    {summary.total_active_pets}
                  </span>
                </div>

                <div className="px-4 py-3">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 shrink-0" aria-hidden="true" />
                    Anti-Rabies
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {vaxPct}%
                    </span>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      ({summary.fully_vaccinated_pets})
                    </span>
                  </div>
                </div>

                <div className="px-4 py-3">
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 block">TNR Sterilized</span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {tnrPct}%
                    </span>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      ({summary.tnr_certified_pets})
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleMenuChange('Medical Logs')}
                  className="px-4 py-3 text-left hover:bg-[#F7F6F3] dark:hover:bg-[#1E1E25] transition-colors"
                >
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        summary.active_quarantines > 0 ? 'bg-rose-600' : 'bg-zinc-300 dark:bg-zinc-600'
                      }`}
                      aria-hidden="true"
                    />
                    Quarantine
                  </span>
                  <span
                    className={`text-xl font-semibold tabular-nums mt-0.5 block ${
                      summary.active_quarantines > 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-zinc-900 dark:text-zinc-100'
                    }`}
                  >
                    {summary.active_quarantines}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleMenuChange('Pending Applications')}
                  className="px-4 py-3 text-left hover:bg-[#F7F6F3] dark:hover:bg-[#1E1E25] transition-colors"
                >
                  <span className="text-xs text-zinc-500 dark:text-zinc-400 flex items-center gap-1.5">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        summary.pending_applications_total > 0 ? 'bg-amber-600' : 'bg-zinc-300 dark:bg-zinc-600'
                      }`}
                      aria-hidden="true"
                    />
                    Pending Queue
                  </span>
                  <div className="flex items-baseline gap-1.5 mt-0.5">
                    <span className="text-xl font-semibold text-zinc-900 dark:text-zinc-100 tabular-nums">
                      {summary.pending_applications_total}
                    </span>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {summary.pending_adoptions}A / {summary.pending_volunteers}V
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleMenuChange('Sighting Reports')}
                  className={`px-4 py-3 text-left transition-colors ${
                    summary.urgent_sightings > 0
                      ? 'bg-rose-50/70 dark:bg-rose-500/12 hover:bg-rose-100/70 dark:hover:bg-rose-500/18'
                      : 'hover:bg-[#F7F6F3] dark:hover:bg-[#1E1E25]'
                  }`}
                >
                  <span
                    className={`text-xs flex items-center gap-1.5 ${
                      summary.urgent_sightings > 0
                        ? 'text-rose-700 dark:text-rose-300 font-medium'
                        : 'text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        summary.urgent_sightings > 0 ? 'bg-rose-600' : 'bg-zinc-300 dark:bg-zinc-600'
                      }`}
                      aria-hidden="true"
                    />
                    Urgent Sightings
                  </span>
                  <span
                    className={`text-xl font-semibold tabular-nums mt-0.5 block ${
                      summary.urgent_sightings > 0
                        ? 'text-rose-700 dark:text-rose-300'
                        : 'text-zinc-900 dark:text-zinc-100'
                    }`}
                  >
                    {summary.urgent_sightings}
                  </span>
                </button>
              </div>

              <div className="px-4 py-2.5 bg-[#FAF9F6] dark:bg-[#121216] border-t border-[#E5E1D8] dark:border-[#272730] flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                  RA 9482 &amp; Operations Exports
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={Boolean(exportingCsv)}
                    onClick={() => handleExportCsv('pets')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#1B1B21] hover:bg-[#F1EFEA] dark:hover:bg-[#23232B] border border-[#E5E1D8] dark:border-[#2C2C36] text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5 text-[#6B0F1A] dark:text-[#DFBE6F]" aria-hidden="true" />
                    <span>{exportingCsv === 'pets' ? 'Exporting…' : 'Pet Registry'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(exportingCsv)}
                    onClick={() => handleExportCsv('clinical')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#1B1B21] hover:bg-[#F1EFEA] dark:hover:bg-[#23232B] border border-[#E5E1D8] dark:border-[#2C2C36] text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5 text-[#6B0F1A] dark:text-[#DFBE6F]" aria-hidden="true" />
                    <span>{exportingCsv === 'clinical' ? 'Exporting…' : 'RA 9482 Clinical'}</span>
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(exportingCsv)}
                    onClick={() => handleExportCsv('inventory')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white dark:bg-[#1B1B21] hover:bg-[#F1EFEA] dark:hover:bg-[#23232B] border border-[#E5E1D8] dark:border-[#2C2C36] text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors disabled:opacity-50"
                  >
                    <Download className="w-3.5 h-3.5 text-[#6B0F1A] dark:text-[#DFBE6F]" aria-hidden="true" />
                    <span>{exportingCsv === 'inventory' ? 'Exporting…' : 'Inventory Ledger'}</span>
                  </button>
                </div>
              </div>
            </section>
          )}

          {exportError && (
            <div
              role="alert"
              className="w-full p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between gap-2"
            >
              <span>{exportError}</span>
              <button
                type="button"
                onClick={() => setExportError('')}
                className="text-rose-700 hover:text-rose-900 font-semibold shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <Suspense fallback={<StaffSpinner />}>
            {activeMenu === 'Community Newsfeed' && <NewsfeedView session={session} />}
            {activeMenu === 'Campus Map' && (
              <CampusMap
                mode="explorer"
                onInspectPet={(petId) => {
                  setInspectedPetId(petId || '');
                  setActiveMenu('Pet Listings');
                }}
              />
            )}
            {activeMenu === 'Pending Applications' && (
              <PendingApplications onRefresh={fetchAllRegisteredPets} />
            )}
            {activeMenu === 'Pet Listings' && (
              <PetListings
                key={`pet-listings-${inspectedPetId || 'all'}`}
                pets={pets}
                loadingPets={loadingPets}
                loadError={petsError}
                onRefresh={() => fetchAllRegisteredPets(includeArchived)}
                includeArchived={includeArchived}
                onToggleArchived={handleToggleArchived}
                initialSearchQuery={inspectedPetId}
              />
            )}
            {activeMenu === 'Add New Pet' && <AddNewPet onRefresh={fetchAllRegisteredPets} />}
            {activeMenu === 'Medical Logs' && (
              <MedicalLogs pets={pets} onRefresh={fetchAllRegisteredPets} />
            )}
            {activeMenu === 'Inventory Control' && (
              <InventoryControl
                inventoryItems={inventoryItems}
                transactionLedger={transactionLedger}
                loadingInventory={loadingInventory}
                loadError={inventoryError}
                onRefresh={fetchInventory}
              />
            )}
            {activeMenu === 'Sighting Reports' && (
              <SightingTriage
                session={session}
                onAdmitStray={() => setActiveMenu('Add New Pet')}
                onSummaryRefresh={fetchStaffSummary}
              />
            )}
            {activeMenu === 'Broadcast Bulletin' && <PostAnnouncement session={session} />}
          </Suspense>
        </div>
      </main>

      {/* Staff Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile staff quick navigation"
        className="md:hidden fixed bottom-0 inset-x-0 bg-white/95 dark:bg-[#141418]/95 backdrop-blur-md border-t border-[#E5E1D8] dark:border-[#24242C] z-30 pb-safe"
      >
        <div className="flex items-center justify-around h-15 px-1">
          {[
            { key: 'Pet Listings', label: 'Pets', Icon: PawPrint },
            { key: 'Pending Applications', label: 'Apps', Icon: ClipboardCheck },
            { key: 'Sighting Reports', label: 'Sightings', Icon: Siren },
            { key: 'Medical Logs', label: 'Medical', Icon: Stethoscope },
          ].map(({ key, label, Icon }) => {
            const isActive = activeMenu === key;
            const badge = getBadgeForMenu(key);
            return (
              <button
                key={key}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleMenuChange(key)}
                className={`relative flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors ${
                  isActive
                    ? 'text-[#6B0F1A] dark:text-[#DFBE6F] font-semibold'
                    : 'text-zinc-500 dark:text-zinc-400 font-medium'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 inset-x-4 h-0.5 rounded-b-full bg-[#6B0F1A] dark:bg-[#DFBE6F]" />
                )}
                <div className="relative">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                  {badge && (
                    <span
                      className={`absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[10px] font-semibold tabular-nums flex items-center justify-center ${
                        badge.urgent ? 'bg-rose-600 text-white' : 'bg-[#6B0F1A] text-white dark:bg-[#DFBE6F] dark:text-zinc-950'
                      }`}
                    >
                      {badge.count}
                    </span>
                  )}
                </div>
                <span className="text-[11px] mt-0.5 leading-none">{label}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setIsMobileOpen(true)}
            className={`relative flex flex-col items-center justify-center flex-1 h-full py-1 transition-colors ${
              ['Campus Map', 'Add New Pet', 'Inventory Control', 'Community Newsfeed', 'Broadcast Bulletin'].includes(
                activeMenu
              )
                ? 'text-[#6B0F1A] dark:text-[#DFBE6F] font-semibold'
                : 'text-zinc-500 dark:text-zinc-400 font-medium'
            }`}
          >
            {['Campus Map', 'Add New Pet', 'Inventory Control', 'Community Newsfeed', 'Broadcast Bulletin'].includes(
              activeMenu
            ) && (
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

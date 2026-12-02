import { useState, useEffect, useMemo } from 'react';
import {
  AlertTriangle,
  Building2,
  MapPin,
  PawPrint,
  RotateCw,
  ShieldCheck,
  Siren,
} from 'lucide-react';
import { apiGet } from '../lib/api';
import { useTheme } from '../lib/theme';
import {
  CITU_CAMPUS_ZONES,
  DEFAULT_PET_IMAGE,
  isPetQuarantined,
  isUrgentSightingText,
  matchZoneId,
  safeImageUrl,
  stripUrgentPrefix,
} from '../lib/pets';

/**
 * Interactive Isometric CIT-U Campus Locator Map
 * Modeled faithfully on the official CIT-U Campus Locator layout:
 * NGE, ALLIED, RTL, LINK, G-LECROOM, G-PHYSLAB, SAL, P.E AREA, Learning Pad 1–10, GLE, ACAD & Main Gate.
 *
 * Props:
 * - mode: 'picker' | 'explorer'
 * - selectedZoneName: string (for picker mode, matches zone.name)
 * - onSelectZone: (zoneObj) => void (called when user picks a building)
 * - onReportAtZone: (zoneName) => void (optional CTA in explorer mode)
 * - onInspectPet: (petId) => void (optional CTA in explorer mode)
 */
export default function CampusMap({
  mode = 'explorer',
  selectedZoneName = '',
  onSelectZone,
  onReportAtZone,
  onInspectPet,
}) {
  const { isDark } = useTheme();
  const [pets, setPets] = useState([]);
  const [sightings, setSightings] = useState([]);
  const [loading, setLoading] = useState(mode === 'explorer');
  const [loadError, setLoadError] = useState('');
  const [layerFilter, setLayerFilter] = useState('all'); // 'all' | 'pets' | 'sightings' | 'urgent'
  const [activeZoneId, setActiveZoneId] = useState(() =>
    selectedZoneName ? matchZoneId(selectedZoneName) : 'GLE'
  );

  const effectiveZoneId =
    mode === 'picker' && selectedZoneName ? matchZoneId(selectedZoneName) : activeZoneId;

  const fetchMapData = async (signal) => {
    setLoading(true);
    setLoadError('');
    const [petsRes, feedRes] = await Promise.all([
      apiGet('/pets/', { signal }),
      apiGet('/newsfeed/', { signal }),
    ]);
    if (signal?.aborted) return;

    if (petsRes.ok && Array.isArray(petsRes.data)) {
      setPets(petsRes.data);
    } else if (!petsRes.aborted) {
      setLoadError(petsRes.error || 'Unable to load campus pet locations.');
    }

    if (feedRes.ok && Array.isArray(feedRes.data)) {
      const feedSightings = feedRes.data.filter((item) => item.item_type === 'sighting');
      setSightings(feedSightings);
    }
    setLoading(false);
  };

  useEffect(() => {
    if (mode !== 'explorer') return undefined;
    const controller = new AbortController();
    const load = async () => {
      const [petsRes, feedRes] = await Promise.all([
        apiGet('/pets/', { signal: controller.signal }),
        apiGet('/newsfeed/', { signal: controller.signal }),
      ]);
      if (controller.signal.aborted) return;

      if (petsRes.ok && Array.isArray(petsRes.data)) {
        setPets(petsRes.data);
      } else {
        setLoadError(petsRes.error || 'Unable to load campus pet locations.');
      }

      if (feedRes.ok && Array.isArray(feedRes.data)) {
        setSightings(feedRes.data.filter((item) => item.item_type === 'sighting'));
      }
      setLoading(false);
    };
    load();
    return () => controller.abort();
  }, [mode]);

  const zoneBuckets = useMemo(() => {
    const map = {};
    CITU_CAMPUS_ZONES.forEach((z) => {
      map[z.id] = { pets: [], sightings: [], urgentCount: 0 };
    });

    pets.forEach((pet) => {
      if ((pet.adoption_status || '').toLowerCase() === 'adopted') return;
      const zId = matchZoneId(pet.found_near || pet.feeding_area || '');
      if (map[zId]) map[zId].pets.push(pet);
    });

    sightings.forEach((s) => {
      const zId = matchZoneId(s.campus_zone || s.meta_details || s.location_details || '');
      const isUrgent = Boolean(s.is_urgent || isUrgentSightingText(s.body || s.badge_text));
      if (map[zId]) {
        map[zId].sightings.push({ ...s, isUrgent });
        if (isUrgent) map[zId].urgentCount += 1;
      }
    });

    return map;
  }, [pets, sightings]);

  const activeZone =
    CITU_CAMPUS_ZONES.find((z) => z.id === effectiveZoneId) || CITU_CAMPUS_ZONES[0];
  const activeBucket = zoneBuckets[activeZone.id] || { pets: [], sightings: [], urgentCount: 0 };

  const handleZoneClick = (zone) => {
    setActiveZoneId(zone.id);
    if (onSelectZone) onSelectZone(zone);
  };

  const totalActivePets = useMemo(
    () => Object.values(zoneBuckets).reduce((acc, b) => acc + b.pets.length, 0),
    [zoneBuckets]
  );
  const totalActiveSightings = useMemo(
    () => Object.values(zoneBuckets).reduce((acc, b) => acc + b.sightings.length, 0),
    [zoneBuckets]
  );
  const totalUrgent = useMemo(
    () => Object.values(zoneBuckets).reduce((acc, b) => acc + b.urgentCount, 0),
    [zoneBuckets]
  );

  const isCompact = mode === 'picker';

  return (
    <div className={isCompact ? 'space-y-3' : 'w-full max-w-7xl mx-auto space-y-5 pb-8 animate-fade-in'}>
      {/* Compact Explorer Summary Bar (no duplicate banner card) */}
      {!isCompact && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            Select any CIT-U building to inspect resident companions, sightings, and active alerts.
          </p>

          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] text-xs font-medium text-zinc-700 dark:text-zinc-200">
              <PawPrint className="w-3.5 h-3.5 text-[#6B0F1A] dark:text-[#DFBE6F]" aria-hidden="true" />
              <span>{totalActivePets} Pets</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] text-xs font-medium text-zinc-700 dark:text-zinc-200">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600" aria-hidden="true" />
              <span>{totalActiveSightings} Sightings</span>
            </span>
            {totalUrgent > 0 && (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-500/12 border border-rose-200 dark:border-rose-500/25 text-xs font-semibold text-rose-700 dark:text-rose-300">
                <Siren className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{totalUrgent} Urgent</span>
              </span>
            )}
            <button
              type="button"
              onClick={() => fetchMapData()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-white dark:bg-[#16161B] hover:bg-[#F1EFEA] dark:hover:bg-[#1E1E25] border border-[#E5E1D8] dark:border-[#272730] text-xs font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
            >
              <RotateCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
              <span>Refresh</span>
            </button>
          </div>
        </div>
      )}

      {loadError && !isCompact && (
        <div className="p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs font-medium flex items-center justify-between gap-2">
          <span>{loadError}</span>
          <button
            type="button"
            onClick={() => fetchMapData()}
            className="px-3 py-1 bg-white border border-rose-200 rounded-lg font-semibold"
          >
            Retry
          </button>
        </div>
      )}

      <div className={isCompact ? 'space-y-2.5' : 'grid grid-cols-1 lg:grid-cols-12 gap-5 items-start'}>
        {/* Interactive Isometric Map Canvas */}
        <div
          className={`${
            isCompact ? 'w-full' : 'lg:col-span-8'
          } bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl overflow-hidden`}
        >
          {/* Map Top Toolbar */}
          <div className="px-4 py-2.5 bg-[#580B15] dark:bg-[#141113] border-b border-black/10 dark:border-[#24242C] text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Building2 className="w-4 h-4 text-[#D4AF37] shrink-0" />
              <span className="text-xs font-bold tracking-tight truncate">
                {isCompact
                  ? `Tap a CIT-U Building: ${activeZone.shortLabel}`
                  : 'Cebu Institute of Technology – University'}
              </span>
            </div>

            {!isCompact ? (
              <div className="flex items-center gap-1 bg-black/25 p-1 rounded-xl text-[11px]">
                {[
                  { key: 'all', label: 'All' },
                  { key: 'pets', label: 'Pets' },
                  { key: 'sightings', label: 'Sightings' },
                  { key: 'urgent', label: 'Urgent' },
                ].map((f) => (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => setLayerFilter(f.key)}
                    className={`px-2.5 py-1 rounded-lg font-semibold transition-colors ${
                      layerFilter === f.key
                        ? 'bg-[#D4AF37] text-[#5C0612]'
                        : 'text-white/80 hover:text-white'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#D4AF37]">
                Official Campus Layout
              </span>
            )}
          </div>

          {/* Interactive SVG + Pin Overlay */}
          <div className="relative w-full aspect-[16/10] sm:aspect-[16/9.5] bg-gradient-to-br from-[#FBF8F3] via-[#F4EFE6] to-[#EAE2D6] dark:from-[#121214] dark:via-[#161618] dark:to-[#0E0E10] select-none overflow-hidden">
            {/* Architectural Isometric SVG faithfully matching CIT-U Campus Locator */}
            <svg
              viewBox="0 0 1000 600"
              className="w-full h-full block"
              role="img"
              aria-label="CIT-U Interactive Campus Locator Map"
            >
              <defs>
                <linearGradient id="campusGround" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={isDark ? '#141416' : '#FAF6F0'} />
                  <stop offset="100%" stopColor={isDark ? '#0E0E10' : '#EDE4D7'} />
                </linearGradient>
                <linearGradient id="maroonRoof" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor={isDark ? '#8B1526' : '#7C0B1B'} />
                  <stop offset="100%" stopColor={isDark ? '#5C0612' : '#4A040E'} />
                </linearGradient>
                <filter id="bldgShadow" x="-10%" y="-10%" width="130%" height="130%">
                  <feDropShadow
                    dx="0"
                    dy="6"
                    stdDeviation="6"
                    floodColor={isDark ? '#000000' : '#1E293B'}
                    floodOpacity={isDark ? '0.45' : '0.16'}
                  />
                </filter>
              </defs>

              {/* Soft Campus Terrain & Road */}
              <rect width="1000" height="600" fill="url(#campusGround)" />

              {/* Subtle grid lines for architectural polish */}
              <g stroke={isDark ? '#27272A' : '#D6CBB8'} strokeWidth="1" opacity={isDark ? '0.55' : '0.35'}>
                <line x1="0" y1="150" x2="1000" y2="150" />
                <line x1="0" y1="300" x2="1000" y2="300" />
                <line x1="0" y1="450" x2="1000" y2="450" />
                <line x1="250" y1="0" x2="250" y2="600" />
                <line x1="500" y1="0" x2="500" y2="600" />
                <line x1="750" y1="0" x2="750" y2="600" />
              </g>

              {/* Main Campus Slab / Courtyard Baseplate */}
              <polygon
                points="115,275 590,115 895,255 830,365 565,455 345,515 110,365"
                fill={isDark ? '#1A1A1E' : '#E2DCD2'}
                stroke={isDark ? '#2E2E34' : '#C9BFAF'}
                strokeWidth="3"
              />
              {/* Open Central Quadrangle & PE Plaza */}
              <polygon
                points="425,225 635,160 805,245 645,325 460,290"
                fill={isDark ? '#202025' : '#EFEAE0'}
                stroke={isDark ? '#323239' : '#D4C9B8'}
                strokeWidth="2"
              />

              {/* Natalio Bacalso Ave (Front Green Lawn Strip & Road) */}
              <polygon
                points="325,525 535,380 565,398 355,545"
                fill={isDark ? '#166534' : '#2E7D32'}
                opacity={isDark ? '0.55' : '0.72'}
              />
              <polygon
                points="280,565 570,395 605,418 330,590"
                fill={isDark ? '#27272B' : '#CBD5E1'}
                opacity="0.6"
              />

              {/* 1. ALLIED Engineering Building (mid-left rear wing) */}
              <g filter="url(#bldgShadow)">
                <polygon points="105,270 185,235 220,260 140,296" fill={isDark ? '#2B2B31' : '#F8FAFC'} stroke={isDark ? '#46464F' : '#94A3B8'} strokeWidth="1.5" />
                <polygon points="105,270 140,296 140,322 105,296" fill={isDark ? '#1E1E22' : '#CBD5E1'} />
                <polygon points="140,296 220,260 220,286 140,322" fill={isDark ? '#242429' : '#E2E8F0'} />
                <polygon points="111,270 184,239 213,259 140,291" fill="url(#maroonRoof)" opacity="0.88" />
              </g>

              {/* 2. RTL Building (Don Rodolfo T. Lizares - Large Quadrangle Rectangle) */}
              <g filter="url(#bldgShadow)">
                {/* Outer wall */}
                <polygon points="175,260 320,202 515,305 370,382" fill={isDark ? '#2C2C32' : '#FFFFFF'} stroke={isDark ? '#4A4A54' : '#94A3B8'} strokeWidth="2" />
                {/* Front extruded facades */}
                <polygon points="175,260 370,382 370,425 175,300" fill={isDark ? '#1D1D21' : '#CBD5E1'} stroke={isDark ? '#3F3F46' : '#94A3B8'} strokeWidth="1" />
                <polygon points="370,382 515,305 515,348 370,425" fill={isDark ? '#25252B' : '#E2E8F0'} stroke={isDark ? '#3F3F46' : '#94A3B8'} strokeWidth="1" />
                {/* Maroon perimeter roof frame */}
                <polygon points="184,261 320,208 505,305 370,376" fill="none" stroke="url(#maroonRoof)" strokeWidth="10" />
                {/* Inner open courtyard */}
                <polygon points="240,266 324,232 442,296 358,338" fill={isDark ? '#161619' : '#E8E3D9'} stroke={isDark ? '#3F3F46' : '#94A3B8'} strokeWidth="1.5" />
              </g>

              {/* 3. NGE Building (Nicolas G. Escario - Bottom-Left) */}
              <g filter="url(#bldgShadow)">
                <polygon points="88,435 288,342 355,392 355,442 195,525 88,468" fill={isDark ? '#1D1D21' : '#CBD5E1'} stroke={isDark ? '#3F3F46' : '#94A3B8'} strokeWidth="1.5" />
                <polygon points="88,435 288,342 355,392 162,486" fill={isDark ? '#2C2C32' : '#FFFFFF'} stroke={isDark ? '#4A4A54' : '#94A3B8'} strokeWidth="2" />
                <polygon points="162,486 355,392 355,442 162,535" fill={isDark ? '#25252B' : '#E2E8F0'} stroke={isDark ? '#3F3F46' : '#94A3B8'} strokeWidth="1" />
                {/* Maroon roof border */}
                <polygon points="98,434 287,348 346,392 162,479" fill="none" stroke="url(#maroonRoof)" strokeWidth="9" />
                {/* Center atrium slot */}
                <polygon points="175,428 265,386 290,405 200,448" fill={isDark ? '#0E0E10' : '#64748B'} opacity={isDark ? '0.65' : '0.35'} />
              </g>

              {/* 4. LINK Building (Connecting bridge between RTL & SAL) */}
              <g filter="url(#bldgShadow)">
                <polygon points="348,200 465,160 495,180 378,220" fill={isDark ? '#2C2C32' : '#FFFFFF'} stroke={isDark ? '#4A4A54' : '#94A3B8'} strokeWidth="1.5" />
                <polygon points="378,220 495,180 495,212 378,252" fill={isDark ? '#1E1E22' : '#CBD5E1'} />
                <polygon points="354,200 464,163 488,179 378,216" fill="url(#maroonRoof)" opacity="0.85" />
              </g>

              {/* 5. SAL Building (Don Simplicio A. Lizares - Top Center Long Wing) */}
              <g filter="url(#bldgShadow)">
                <polygon points="468,158 625,112 655,130 498,178" fill={isDark ? '#2C2C32' : '#FFFFFF'} stroke={isDark ? '#4A4A54' : '#94A3B8'} strokeWidth="1.5" />
                <polygon points="498,178 655,130 655,162 498,210" fill={isDark ? '#1E1E22' : '#CBD5E1'} />
                <polygon points="476,158 622,116 646,130 500,172" fill={isDark ? '#D4AF37' : '#64748B'} opacity={isDark ? '0.24' : '0.35'} />
              </g>

              {/* 6. G-LECROOM & G-PHYSLAB (Inner Courtyard Buildings) */}
              <g filter="url(#bldgShadow)">
                {/* G-LECROOM */}
                <polygon points="448,218 525,195 548,212 472,238" fill={isDark ? '#2C2C32' : '#FFFFFF'} stroke={isDark ? '#4A4A54' : '#94A3B8'} strokeWidth="1.5" />
                <polygon points="472,238 548,212 548,232 472,258" fill={isDark ? '#1E1E22' : '#CBD5E1'} />
                {/* G-PHYSLAB */}
                <polygon points="468,262 540,242 560,258 488,280" fill={isDark ? '#2C2C32' : '#FFFFFF'} stroke={isDark ? '#4A4A54' : '#94A3B8'} strokeWidth="1.5" />
                <polygon points="488,280 560,258 560,278 488,300" fill={isDark ? '#1E1E22' : '#CBD5E1'} />
              </g>

              {/* 7. P.E AREA (Covered Court with Iconic Maroon Roof) */}
              <g filter="url(#bldgShadow)">
                <polygon points="562,188 648,162 692,190 606,218" fill="url(#maroonRoof)" stroke="#D4AF37" strokeWidth="2" />
                <polygon points="562,188 606,218 606,232 562,202" fill={isDark ? '#2C2C32' : '#94A3B8'} opacity="0.65" />
                <polygon points="606,218 692,190 692,204 606,232" fill={isDark ? '#3A3A42' : '#CBD5E1'} opacity="0.7" />
              </g>

              {/* 8. Learning Pad 1-10 (Top-Right Pavilion) */}
              <g filter="url(#bldgShadow)">
                <polygon points="738,142 820,122 855,142 772,165" fill={isDark ? '#2C2C32' : '#FFFFFF'} stroke={isDark ? '#4A4A54' : '#94A3B8'} strokeWidth="1.5" />
                <polygon points="772,165 855,142 855,164 772,187" fill={isDark ? '#1E1E22' : '#CBD5E1'} />
                <polygon points="746,143 818,126 845,142 773,160" fill="#D4AF37" opacity="0.68" />
                {/* Upper East Classroom Strip */}
                <polygon points="668,142 775,204 755,218 648,155" fill={isDark ? '#242429' : '#E2E8F0'} stroke={isDark ? '#3F3F46' : '#94A3B8'} strokeWidth="1.2" />
              </g>

              {/* 9. ACAD Building (Academic Building - Far Right Angled Wing) */}
              <g filter="url(#bldgShadow)">
                <polygon points="762,285 812,268 925,355 872,382" fill={isDark ? '#2C2C32' : '#FFFFFF'} stroke={isDark ? '#4A4A54' : '#94A3B8'} strokeWidth="1.8" />
                <polygon points="762,285 872,382 872,430 762,332" fill={isDark ? '#1D1D21' : '#CBD5E1'} stroke={isDark ? '#3F3F46' : '#94A3B8'} strokeWidth="1" />
                <polygon points="872,382 925,355 925,402 872,430" fill={isDark ? '#25252B' : '#E2E8F0'} stroke={isDark ? '#3F3F46' : '#94A3B8'} strokeWidth="1" />
                {/* Window bands */}
                <line x1="775" y1="308" x2="862" y2="386" stroke={isDark ? '#DFBE6F' : '#64748B'} strokeWidth="2" opacity={isDark ? '0.45' : '0.45'} />
                <line x1="775" y1="322" x2="862" y2="400" stroke={isDark ? '#DFBE6F' : '#64748B'} strokeWidth="2" opacity={isDark ? '0.45' : '0.45'} />
              </g>

              {/* 10. GLE Building (Gregorio L. Escario - Iconic Front-Right Tower with CIT Sign) */}
              <g filter="url(#bldgShadow)">
                {/* Roof */}
                <polygon points="545,302 740,224 785,254 590,335" fill={isDark ? '#2C2C32' : '#F8FAFC'} stroke={isDark ? '#4A4A54' : '#94A3B8'} strokeWidth="2" />
                <polygon points="556,302 738,230 774,254 592,328" fill="none" stroke="url(#maroonRoof)" strokeWidth="6" />
                {/* Maroon CIT front-left face */}
                <polygon points="545,302 590,335 590,432 545,398" fill="url(#maroonRoof)" stroke="#4A040E" strokeWidth="1.2" />
                <text
                  x="568"
                  y="366"
                  textAnchor="middle"
                  fill="#D4AF37"
                  fontSize="13"
                  fontWeight="900"
                  fontFamily="sans-serif"
                  letterSpacing="1"
                >
                  CIT
                </text>
                {/* Wide windowed facade */}
                <polygon points="590,335 785,254 785,352 590,432" fill={isDark ? '#222227' : '#E2E8F0'} stroke={isDark ? '#3F3F46' : '#94A3B8'} strokeWidth="1.5" />
                {/* Floor window lines */}
                {[0, 1, 2, 3, 4].map((floor) => {
                  const dy = floor * 16;
                  return (
                    <line
                      key={floor}
                      x1="600"
                      y1={345 + dy}
                      x2="775"
                      y2={272 + dy}
                      stroke={isDark ? '#DFBE6F' : '#475569'}
                      strokeWidth="3"
                      strokeDasharray="10 6"
                      opacity={isDark ? '0.4' : '0.45'}
                    />
                  );
                })}
              </g>

              {/* Compass / Road Label */}
              <text
                x="470"
                y="565"
                textAnchor="middle"
                fill={isDark ? '#71717A' : '#64748B'}
                fontSize="12"
                fontWeight="700"
                letterSpacing="2"
                fontFamily="sans-serif"
              >
                NATALIO BACALSO AVE &bull; CIT-U MAIN ENTRANCE
              </text>
            </svg>

            {/* Interactive Clickable Building Pins */}
            {CITU_CAMPUS_ZONES.map((zone) => {
              const bucket = zoneBuckets[zone.id] || { pets: [], sightings: [], urgentCount: 0 };
              const isSelected = activeZone.id === zone.id;
              const petCount = bucket.pets.length;
              const sightingCount = bucket.sightings.length;
              const urgentCount = bucket.urgentCount;

              let badgeCount = 0;
              if (!isCompact) {
                if (layerFilter === 'pets') badgeCount = petCount;
                else if (layerFilter === 'sightings') badgeCount = sightingCount;
                else if (layerFilter === 'urgent') badgeCount = urgentCount;
                else badgeCount = petCount + sightingCount;
              }

              const dimmed =
                !isCompact &&
                layerFilter !== 'all' &&
                badgeCount === 0 &&
                !isSelected;

              return (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => handleZoneClick(zone)}
                  style={{ left: `${zone.x}%`, top: `${zone.y}%` }}
                  title={zone.name}
                  aria-label={`Select ${zone.name}`}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 group focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6B0F1A] dark:focus-visible:outline-[#DFBE6F] transition-[transform,opacity] duration-150 ease-out ${
                    isSelected ? 'z-30 scale-110' : urgentCount > 0 ? 'z-20' : 'z-10 hover:z-25 hover:scale-105'
                  } ${dimmed ? 'opacity-40' : 'opacity-100'}`}
                >
                  {/* Urgent pulse ring */}
                  {!isCompact && urgentCount > 0 && (
                    <span className="absolute -inset-2 rounded-full bg-rose-500/35 animate-ping pointer-events-none" />
                  )}

                  {/* Selected halo */}
                  {isSelected && (
                    <span className="absolute -inset-1.5 rounded-full bg-[#D4AF37]/40 ring-2 ring-[#D4AF37] pointer-events-none" />
                  )}

                  <div className="flex flex-col items-center">
                    <div
                      className={`relative flex items-center justify-center rounded-full shadow-md border-2 transition-colors ${
                        isSelected
                          ? 'w-7 h-7 sm:w-8 sm:h-8 bg-[#5C0612] border-[#D4AF37] text-[#D4AF37]'
                          : !isCompact && urgentCount > 0
                          ? 'w-6 h-6 sm:w-7 sm:h-7 bg-rose-600 border-white text-white'
                          : 'w-5 h-5 sm:w-6 sm:h-6 bg-[#D4AF37] border-[#5C0612] text-[#5C0612]'
                      }`}
                    >
                      {!isCompact && urgentCount > 0 ? (
                        <Siren className="w-3.5 h-3.5" />
                      ) : (
                        <span className="text-[9px] sm:text-[10px] font-black leading-none">
                          {!isCompact && badgeCount > 0 ? badgeCount : ''}
                        </span>
                      )}
                      {(isCompact || badgeCount === 0) && (!urgentCount || isCompact) && (
                        <span
                          className={`w-2 h-2 rounded-full ${
                            isSelected ? 'bg-[#D4AF37]' : 'bg-[#5C0612]'
                          }`}
                        />
                      )}
                    </div>

                    <span
                      className={`mt-0.5 px-1.5 py-0.5 rounded-md text-[8px] sm:text-[9px] font-extrabold tracking-tight whitespace-nowrap shadow-xs border ${
                        isSelected
                          ? 'bg-[#5C0612] text-white border-[#D4AF37]'
                          : 'bg-white/95 text-slate-900 border-slate-300/80 group-hover:border-[#5C0612]'
                      }`}
                    >
                      {zone.shortLabel}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Horizontally Scrollable Building Selector on Mobile, Wrap on Desktop */}
          <div className="px-3 py-2.5 bg-[#FAF9F6] dark:bg-[#121216] border-t border-[#E5E1D8] dark:border-[#272730] flex flex-nowrap sm:flex-wrap items-center gap-1.5 overflow-x-auto no-scrollbar">
            {CITU_CAMPUS_ZONES.map((zone) => {
              const bucket = zoneBuckets[zone.id];
              const isSelected = activeZone.id === zone.id;
              const count = isCompact ? 0 : (bucket?.pets.length || 0) + (bucket?.sightings.length || 0);
              return (
                <button
                  key={zone.id}
                  type="button"
                  onClick={() => handleZoneClick(zone)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap inline-flex items-center gap-1.5 shrink-0 ${
                    isSelected
                      ? 'bg-[#6B0F1A] text-white border-[#6B0F1A] dark:bg-[#991B2E] dark:border-[#991B2E]'
                      : 'bg-white dark:bg-[#1B1B21] text-zinc-700 dark:text-zinc-300 border-[#E5E1D8] dark:border-[#2C2C36] hover:border-[#6B0F1A]/40'
                  }`}
                >
                  <span>{zone.shortLabel}</span>
                  {!isCompact && count > 0 && (
                    <span
                      className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                        bucket?.urgentCount > 0
                          ? 'bg-rose-600 text-white'
                          : isSelected
                          ? 'bg-white/20 text-white'
                          : 'bg-[#F1EFEA] dark:bg-[#272730] text-zinc-700 dark:text-zinc-300'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Explorer Mode: Selected Building Activity Panel */}
        {!isCompact && (
          <aside className="lg:col-span-4 bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-4 sm:p-5 space-y-4 text-left lg:sticky lg:top-4">
            <div className="border-b border-slate-100 pb-3 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="px-2 py-0.5 rounded-md bg-[#5C0612] text-[#D4AF37] font-mono text-[10px] font-bold uppercase tracking-wider">
                  {activeZone.shortLabel}
                </span>
                {activeBucket.urgentCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-100 text-rose-800 text-[10px] font-bold">
                    <Siren className="w-3 h-3" />
                    {activeBucket.urgentCount} Urgent Alert
                  </span>
                )}
              </div>
              <h3 className="text-base font-extrabold text-slate-900 leading-snug pt-0.5">
                {activeZone.name}
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">{activeZone.description}</p>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading building activity...</div>
            ) : (
              <div className="space-y-4 max-h-[420px] overflow-y-auto overscroll-contain pr-1">
                {/* Resident / Campus Pets in this Building */}
                {(layerFilter === 'all' || layerFilter === 'pets') && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        Registered Pets Here ({activeBucket.pets.length})
                      </span>
                    </div>

                    {activeBucket.pets.length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-xl border border-slate-100">
                        No registered pets currently pinned to {activeZone.shortLabel}.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {activeBucket.pets.map((pet) => {
                          const quarantined = isPetQuarantined(pet);
                          const img = safeImageUrl(pet.primary_image, DEFAULT_PET_IMAGE);
                          return (
                            <div
                              key={pet.pet_id}
                              className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-center gap-3 hover:border-[#5C0612]/40 transition-colors"
                            >
                              <img
                                src={img}
                                alt={pet.name}
                                className="w-11 h-11 rounded-xl object-cover shrink-0 border border-slate-200 bg-white"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                                  <span className="font-bold text-slate-900 text-xs leading-snug">
                                    {pet.name}
                                  </span>
                                  <span className="text-[10px] font-mono text-slate-400 shrink-0">
                                    {pet.pet_id}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                                  <span className="text-[10px] text-slate-500">
                                    {pet.species} &bull; {pet.adoption_status || 'Campus Pet'}
                                  </span>
                                  {quarantined ? (
                                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-rose-100 text-rose-800">
                                      Quarantine
                                    </span>
                                  ) : (pet.vaccination_status || '').toLowerCase().includes('fully') ? (
                                    <span className="inline-flex items-center gap-0.5 text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800">
                                      <ShieldCheck className="w-2.5 h-2.5" />
                                      Vaccinated
                                    </span>
                                  ) : null}
                                </div>
                              </div>
                              {onInspectPet && (
                                <button
                                  type="button"
                                  onClick={() => onInspectPet(pet.pet_id)}
                                  className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#5C0612] hover:text-white border border-slate-200 text-[11px] font-semibold text-slate-700 transition-colors shrink-0"
                                >
                                  View
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {/* Sightings in this Building */}
                {(layerFilter === 'all' || layerFilter === 'sightings' || layerFilter === 'urgent') && (
                  <div className="space-y-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 block">
                      Active Sightings ({activeBucket.sightings.length})
                    </span>

                    {activeBucket.sightings.length === 0 ? (
                      <p className="text-xs text-slate-400 bg-slate-50 p-3 rounded-xl border border-slate-100">
                        No active sighting alerts reported at {activeZone.shortLabel}.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {activeBucket.sightings
                          .filter((s) => layerFilter !== 'urgent' || s.isUrgent)
                          .map((s) => (
                            <div
                              key={s.feed_id || s.sighting_id}
                              className={`p-3 rounded-xl border text-xs space-y-1 ${
                                s.isUrgent
                                  ? 'bg-rose-50 border-rose-200'
                                  : 'bg-amber-50/50 border-amber-200/70'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-900">{s.title}</span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${
                                    s.isUrgent
                                      ? 'bg-rose-600 text-white'
                                      : 'bg-amber-100 text-amber-900'
                                  }`}
                                >
                                  {s.isUrgent ? 'Urgent' : s.badge_text || 'Sighting'}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-700 leading-snug">
                                {stripUrgentPrefix(s.body || '')}
                              </p>
                              {s.meta_details && (
                                <p className="text-[10px] text-slate-500 flex items-center gap-1 pt-0.5">
                                  <MapPin className="w-3 h-3 text-[#5C0612] shrink-0" />
                                  <span className="truncate">{s.meta_details}</span>
                                </p>
                              )}
                            </div>
                          ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {onReportAtZone && (
              <button
                type="button"
                onClick={() => onReportAtZone(activeZone.name)}
                className="w-full h-10 bg-[#6B0F1A] hover:bg-[#520B13] text-white font-semibold rounded-lg text-xs transition-colors inline-flex items-center justify-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Report a Sighting at {activeZone.shortLabel}</span>
              </button>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}

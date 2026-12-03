import { useState, useEffect, useCallback } from 'react';
import { Check, Copy } from 'lucide-react';
import { apiGet, apiPost, apiPut } from '../lib/api';
import {
  ID_PATTERN,
  PHONE_PATTERN,
  formatStudentIdInput,
} from '../lib/auth';

function resolveUserIdentity(session) {
  let name = session?.full_name || '';
  if (!name && (session?.first_name || session?.last_name)) {
    name = `${session.first_name || ''} ${session.last_name || ''}`.trim();
  }

  let studentId = session?.student_id || session?.custom_id || session?.user_id || '';
  if (studentId && !ID_PATTERN.test(studentId)) {
    studentId = '';
  }

  const emailKey = (session?.email || '').trim().toLowerCase();
  if (!name && emailKey) {
    const userPart = emailKey.split('@')[0];
    const segments = userPart
      .split(/[._-]+/)
      .filter(Boolean)
      .map((seg) => seg.charAt(0).toUpperCase() + seg.slice(1));
    name = segments.join(' ').trim();
  }

  return { name, studentId };
}

const DEFAULT_WISHLIST_ITEMS = [
  {
    name: 'Cat Kibble / Dry Food',
    tier: 'Urgent',
    desc: 'Adult cat maintenance or mother & kitten formula',
  },
  {
    name: 'Dog Kibble / Dry Food',
    tier: 'Urgent',
    desc: 'All-breed dog maintenance kibble for campus canine companions',
  },
  {
    name: 'Canned Wet Recovery Food',
    tier: 'High',
    desc: 'Chicken/tuna loaf for sick, recovering, or post-surgery pets',
  },
  {
    name: 'Antiseptic & Wound Care',
    tier: 'High',
    desc: 'Povidone-iodine (Betadine), sterile gauze, medical tape, cotton',
  },
  {
    name: 'Anti-Flea & Tick Treatment',
    tier: 'Moderate',
    desc: 'Topical drops (Frontline/NexGard) or antiparasitic pet soaps',
  },
  {
    name: 'Clumping Cat Litter',
    tier: 'Moderate',
    desc: 'Bentonite or tofu cat litter for clinic and observation crates',
  },
  {
    name: 'Reflective Safety Collars',
    tier: 'Ongoing',
    desc: 'Breakaway safety collars for tagging registered campus companions',
  },
];

const DROP_OFF_POINTS = [
  {
    location: 'CIT-U Main Gate Security Post',
    hours: 'Open 24 Hours / 7 Days a week',
    instructions:
      'Label package with "ATTN: Task Force Bruno Pet Welfare" and hand over to on-duty safety personnel.',
  },
  {
    location: 'GLE Building — MDC Office / Campus Clinic',
    hours: 'Monday – Friday: 8:00 AM – 5:00 PM',
    instructions:
      'Hand directly to the animal welfare coordinator or clinic nurse on duty.',
  },
];

export default function SupportAndVolunteers({ session }) {
  const initialIdentity = resolveUserIdentity(session);
  const hasVerifiedName = Boolean(initialIdentity.name);
  const hasVerifiedStudentId = ID_PATTERN.test(initialIdentity.studentId);

  const [volunteerForm, setVolunteerForm] = useState(() => ({
    name: initialIdentity.name,
    studentId: initialIdentity.studentId,
    contactNum: (session?.contact_number || '').trim(),
    program: (session?.department || '').trim(),
    role: 'Feeding Patrol',
    availability: '',
    notes: '',
  }));

  const effectiveVolunteerName = hasVerifiedName ? initialIdentity.name : volunteerForm.name;

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState('');

  const [myApplications, setMyApplications] = useState([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [withdrawingId, setWithdrawingId] = useState(null);

  const [lowStockNeeds, setLowStockNeeds] = useState([]);
  const [copiedGcash, setCopiedGcash] = useState(false);

  const fetchSupportData = useCallback(async (signal) => {
    setLoadingApps(true);
    const [volRes, invRes] = await Promise.all([
      apiGet('/volunteers/', { signal }),
      apiGet('/inventory/', { signal }),
    ]);
    if (signal?.aborted) return;

    if (volRes.ok && Array.isArray(volRes.data)) {
      setMyApplications(volRes.data);
    }

    if (invRes.ok && Array.isArray(invRes.data)) {
      const lowItems = invRes.data
        .filter((item) => Number(item.quantity || 0) <= Number(item.min_threshold || 10))
        .map((item) => ({
          id: item.item_id,
          name: item.item_name,
          category: item.category || 'Supplies',
          quantity: Number(item.quantity || 0),
          unit: item.unit || 'pcs',
          threshold: Number(item.min_threshold || 10),
          tier: Number(item.quantity || 0) === 0 ? 'Out of Stock' : 'Low Stock',
        }));
      setLowStockNeeds(lowItems);
    }

    setLoadingApps(false);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const load = async () => {
      const [volRes, invRes] = await Promise.all([
        apiGet('/volunteers/', { signal: controller.signal }),
        apiGet('/inventory/', { signal: controller.signal }),
      ]);
      if (controller.signal.aborted) return;

      if (volRes.ok && Array.isArray(volRes.data)) {
        setMyApplications(volRes.data);
      }

      if (invRes.ok && Array.isArray(invRes.data)) {
        const lowItems = invRes.data
          .filter((item) => Number(item.quantity || 0) <= Number(item.min_threshold || 10))
          .map((item) => ({
            id: item.item_id,
            name: item.item_name,
            category: item.category || 'Supplies',
            quantity: Number(item.quantity || 0),
            unit: item.unit || 'pcs',
            threshold: Number(item.min_threshold || 10),
            tier: Number(item.quantity || 0) === 0 ? 'Out of Stock' : 'Low Stock',
          }));
        setLowStockNeeds(lowItems);
      }

      setLoadingApps(false);
    };
    load();
    return () => controller.abort();
  }, []);

  const handleStudentIdChange = (e) => {
    setVolunteerForm((prev) => ({
      ...prev,
      studentId: formatStudentIdInput(e.target.value),
    }));
  };

  const handleVolunteerSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const trimmedName = effectiveVolunteerName.trim();
    const trimmedId = volunteerForm.studentId.trim();
    const trimmedContact = volunteerForm.contactNum.trim().replace(/[-\s]/g, '');
    const trimmedProgram = volunteerForm.program.trim();
    const trimmedAvailability = volunteerForm.availability.trim();

    if (!trimmedName || trimmedName.length < 2) {
      setError('Please provide your full name.');
      return;
    }
    if (!trimmedId || !ID_PATTERN.test(trimmedId)) {
      setError('Student ID must follow CIT-U format XX-XXXX-XXX (e.g., 22-4102-184).');
      return;
    }
    if (!trimmedContact || !PHONE_PATTERN.test(trimmedContact)) {
      setError('Please enter a valid Philippine mobile number (e.g., 09171234567).');
      return;
    }
    if (!trimmedProgram || trimmedProgram.length < 2) {
      setError('Please enter your department or degree program (e.g., BSIT / CCS).');
      return;
    }
    if (!trimmedAvailability || trimmedAvailability.length < 5) {
      setError('Please describe your general availability (e.g., MWF after 4:00 PM).');
      return;
    }

    setSubmitting(true);
    const res = await apiPost('/volunteers/', {
      full_name: trimmedName,
      student_id: trimmedId,
      contact_number: volunteerForm.contactNum.trim(),
      program: trimmedProgram,
      role: volunteerForm.role,
      availability: trimmedAvailability,
      notes: volunteerForm.notes.trim(),
    });
    setSubmitting(false);

    if (res.ok) {
      setSubmitted(true);
      await fetchSupportData();
    } else {
      setError(res.error || 'Unable to submit volunteer application. Please try again.');
    }
  };

  const handleWithdrawApplication = async (appId) => {
    if (withdrawingId) return;
    setWithdrawingId(appId);
    const res = await apiPut(`/volunteers/${encodeURIComponent(appId)}/`, { status: 'Cancelled' });
    setWithdrawingId(null);
    if (res.ok) {
      await fetchSupportData();
    } else {
      setError(res.error || 'Unable to withdraw application.');
    }
  };

  return (
    <div className="w-full space-y-6 font-sans text-xs text-zinc-700 dark:text-zinc-300 pb-10 animate-fade-in text-left">
      {/* Clean Page Header */}
      <div className="bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-5 sm:p-6 flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            Support Task Force Bruno
          </h1>
          <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400 mt-1 max-w-2xl leading-relaxed">
            Task Force Bruno is a volunteer-led CIT-U initiative supporting daily feeding, immunization, TNR sterilization, and rescue care for campus animals.
          </p>
        </div>

        <span className="text-xs text-zinc-500 dark:text-zinc-400 shrink-0">
          Volunteer-run &middot; Synced with clinic inventory
        </span>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Cols: Live Wishlist & Donations */}
        <div className="lg:col-span-7 space-y-6">
          <div className="bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between gap-2 border-b border-[#ECE8E1] dark:border-[#24242C] pb-3.5">
              <div>
                <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">
                  Needed Supplies &amp; Food Wishlist
                </h3>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Physical donations go directly to CIT-U feeding stations and clinic care.
                </p>
              </div>
              <span className="text-xs text-zinc-500 dark:text-zinc-400 font-mono tabular-nums shrink-0">
                {lowStockNeeds.length > 0
                  ? `${lowStockNeeds.length} ${lowStockNeeds.length === 1 ? 'shortage' : 'shortages'}`
                  : 'Open needs'}
              </span>
            </div>

            {/* Live Low-Stock Needs Pulled From Clinic Inventory */}
            {lowStockNeeds.length > 0 && (
              <div className="p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730] space-y-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                  <span>Priority Clinic Shortages</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {lowStockNeeds.map((item) => (
                    <div
                      key={item.id}
                      className="p-3 rounded-lg bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs leading-snug break-words">
                          {item.name}
                        </p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                          {item.category} &middot;{' '}
                          <span className="font-medium text-rose-600 dark:text-rose-400">
                            {item.quantity} {item.unit} left
                          </span>
                        </p>
                      </div>
                      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                        {item.tier}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DEFAULT_WISHLIST_ITEMS.map((item) => {
                const dotClass =
                  item.tier === 'Urgent'
                    ? 'bg-rose-500'
                    : item.tier === 'High'
                    ? 'bg-amber-500'
                    : item.tier === 'Moderate'
                    ? 'bg-sky-500'
                    : 'bg-zinc-400';
                const tierTextClass =
                  item.tier === 'Urgent'
                    ? 'text-rose-600 dark:text-rose-400'
                    : item.tier === 'High'
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-zinc-500 dark:text-zinc-400';
                return (
                  <div
                    key={item.name}
                    className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730] space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs leading-snug">
                        {item.name}
                      </h4>
                      <span className={`inline-flex items-center gap-1.5 text-[11px] font-medium shrink-0 ${tierTextClass}`}>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
                        {item.tier}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">{item.desc}</p>
                  </div>
                );
              })}
            </div>

            <div className="pt-4 border-t border-[#ECE8E1] dark:border-[#24242C] space-y-3">
              <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">
                Campus Drop-Off Locations
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {DROP_OFF_POINTS.map((dp) => (
                  <div
                    key={dp.location}
                    className="p-3.5 rounded-xl bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730] space-y-1"
                  >
                    <p className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">{dp.location}</p>
                    <p className="text-[11px] text-zinc-500 dark:text-zinc-400 font-medium">{dp.hours}</p>
                    <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed pt-0.5">
                      {dp.instructions}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Veterinary Fund Card */}
          <div className="bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] p-5 sm:p-6 rounded-xl space-y-4">
            <div>
              <h3 className="text-base font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                Community Donation Account
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1 max-w-xl">
                Financial donations directly fund TNR sterilization surgeries, annual anti-rabies vaccinations, wound treatments, and emergency hospitalization for injured campus animals.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="bg-[#FAF9F6] dark:bg-[#121216] p-4 rounded-xl border border-[#E5E1D8] dark:border-[#272730] space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    GCash Account
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText('09178492810').then(() => {
                        setCopiedGcash(true);
                        setTimeout(() => setCopiedGcash(false), 2000);
                      }).catch(() => {});
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white dark:bg-[#1B1B21] hover:bg-[#F1EFEA] dark:hover:bg-[#23232B] border border-[#E5E1D8] dark:border-[#2C2C36] text-[11px] font-medium text-zinc-700 dark:text-zinc-200 transition-colors"
                    aria-label="Copy GCash number"
                  >
                    {copiedGcash ? <Check className="w-3 h-3 text-emerald-500" /> : <Copy className="w-3 h-3 text-zinc-400" />}
                    <span>{copiedGcash ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <p className="font-mono text-base font-semibold tracking-wide text-zinc-900 dark:text-zinc-100 tabular-nums">
                  0917-849-2810
                </p>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">Task Force Bruno / MDC Coordinator</p>
              </div>

              <div className="bg-[#FAF9F6] dark:bg-[#121216] p-4 rounded-xl border border-[#E5E1D8] dark:border-[#272730] space-y-1">
                <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400 block">
                  Receipts &amp; Inquiries
                </span>
                <a
                  href="mailto:taskforcebruno@cit.edu"
                  className="text-sm font-semibold text-[#6B0F1A] dark:text-[#DFBE6F] hover:underline underline-offset-2 inline-block"
                >
                  taskforcebruno@cit.edu
                </a>
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Send transfer screenshots for official acknowledgment
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Right 5 Cols: Volunteer Sign-up & My Applications */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-5 sm:p-6 space-y-5">
            <div className="border-b border-[#ECE8E1] dark:border-[#24242C] pb-3.5">
              <h3 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">Join the Volunteer Team</h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                Applications are sent directly to the CIT-U MDC Staff portal for review.
              </p>
            </div>

            {submitted ? (
              <div className="p-6 rounded-xl bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730] text-center space-y-2.5 animate-fade-in">
                <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">Application Submitted</h4>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                  Your application is now in the MDC Staff review queue. Track its status below or check your CIT-U email for updates.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    const resetId = resolveUserIdentity(session);
                    setVolunteerForm({
                      name: resetId.name,
                      studentId: resetId.studentId,
                      contactNum: (session?.contact_number || '').trim(),
                      program: (session?.department || '').trim(),
                      role: 'Feeding Patrol',
                      availability: '',
                      notes: '',
                    });
                  }}
                  className="mt-2 px-4 py-2 bg-[#6B0F1A] hover:bg-[#520B13] dark:bg-[#991B2E] dark:hover:bg-[#B02137] text-white rounded-lg text-xs font-medium transition-colors"
                >
                  Apply for Another Role
                </button>
              </div>
            ) : (
              <form onSubmit={handleVolunteerSubmit} className="space-y-3.5">
                {error && (
                  <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-lg text-xs font-medium">
                    {error}
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    readOnly={hasVerifiedName}
                    required
                    placeholder="e.g. Juan Dela Cruz"
                    value={effectiveVolunteerName}
                    onChange={(e) => setVolunteerForm((prev) => ({ ...prev, name: e.target.value }))}
                    className={`w-full px-3.5 py-2.5 border border-slate-200 rounded-lg text-slate-700 font-medium text-base sm:text-xs focus:outline-none focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] focus:ring-2 focus:ring-[#6B0F1A]/15 ${
                      hasVerifiedName
                        ? 'bg-slate-100 cursor-not-allowed select-none'
                        : 'bg-slate-50 focus:bg-white'
                    }`}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Student ID *
                    </label>
                    <input
                      type="text"
                      readOnly={hasVerifiedStudentId}
                      required
                      placeholder="XX-XXXX-XXX"
                      value={volunteerForm.studentId}
                      onChange={handleStudentIdChange}
                      className={`w-full px-3.5 py-2.5 border border-slate-200 rounded-lg font-mono text-slate-700 font-semibold text-base sm:text-xs focus:outline-none focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] focus:ring-2 focus:ring-[#6B0F1A]/15 ${
                        hasVerifiedStudentId
                          ? 'bg-slate-100 cursor-not-allowed select-none'
                          : 'bg-slate-50 focus:bg-white'
                      }`}
                    />
                    <span className="text-[11px] text-zinc-500 mt-1 block">
                      Format: 22-4102-184
                    </span>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Contact Number *
                    </label>
                    <input
                      type="tel"
                      required
                      placeholder="09171234567"
                      value={volunteerForm.contactNum}
                      onChange={(e) => setVolunteerForm((prev) => ({ ...prev, contactNum: e.target.value }))}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] focus:ring-2 focus:ring-[#6B0F1A]/15 focus:bg-white font-mono text-base sm:text-xs"
                    />
                    <span className="text-[11px] text-zinc-500 mt-1 block">
                      11-digit PH mobile
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Department / Program *
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. BS Information Technology / CCS"
                    value={volunteerForm.program}
                    onChange={(e) => setVolunteerForm((prev) => ({ ...prev, program: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] focus:ring-2 focus:ring-[#6B0F1A]/15 focus:bg-white text-base sm:text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Preferred Role *
                  </label>
                  <select
                    value={volunteerForm.role}
                    onChange={(e) => setVolunteerForm((prev) => ({ ...prev, role: e.target.value }))}
                    className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] focus:ring-2 focus:ring-[#6B0F1A]/15 focus:bg-white text-base sm:text-xs font-medium text-slate-800"
                  >
                    <option value="Feeding Patrol">Campus Daily Feeding Patrol</option>
                    <option value="Clinic Assistant">Clinic &amp; TNR Recovery Assistant</option>
                    <option value="Rescue Marshal">Emergency Sighting &amp; Rescue Marshal</option>
                    <option value="Media & Photography">Pet Photography &amp; Adoption Content</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                    Availability *
                  </label>
                  <textarea
                    rows="2"
                    required
                    placeholder="e.g. MWF after 4:00 PM, or Saturday mornings"
                    value={volunteerForm.availability}
                    onChange={(e) => setVolunteerForm((prev) => ({ ...prev, availability: e.target.value }))}
                    className="w-full p-3 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] focus:ring-2 focus:ring-[#6B0F1A]/15 focus:bg-white text-base sm:text-xs resize-none"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 bg-[#6B0F1A] hover:bg-[#520B13] dark:bg-[#991B2E] dark:hover:bg-[#B02137] disabled:opacity-60 text-white font-semibold rounded-lg transition-colors text-xs"
                >
                  {submitting ? 'Submitting…' : 'Submit Volunteer Application'}
                </button>
              </form>
            )}
          </div>

          {/* Applicant Self-Service Volunteer Status Tracker */}
          {!loadingApps && myApplications.length > 0 && (
            <div className="bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl p-5 space-y-3">
              <div className="flex items-center justify-between border-b border-[#ECE8E1] dark:border-[#24242C] pb-2.5">
                <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-sm">
                  My Volunteer Applications
                </span>
                <span className="text-xs font-mono text-zinc-500 tabular-nums">{myApplications.length}</span>
              </div>

              <div className="space-y-2.5">
                {myApplications.map((app) => {
                  const st = app.status || 'Pending';
                  const dotClass =
                    st === 'Approved' || st === 'Active'
                      ? 'bg-emerald-500'
                      : st === 'Declined' || st === 'Cancelled'
                      ? 'bg-rose-500'
                      : 'bg-amber-500';
                  const textClass =
                    st === 'Approved' || st === 'Active'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : st === 'Declined' || st === 'Cancelled'
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-amber-700 dark:text-amber-400';
                  return (
                    <div
                      key={app.application_id}
                      className="p-3 rounded-lg bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730] flex items-start justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">{app.role}</p>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate">{app.availability}</p>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 shrink-0">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${textClass}`}>
                          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />
                          {st}
                        </span>
                        {st === 'Pending' && (
                          <button
                            type="button"
                            disabled={withdrawingId === app.application_id}
                            onClick={() => handleWithdrawApplication(app.application_id)}
                            className="text-[11px] font-medium text-rose-600 dark:text-rose-400 hover:underline disabled:opacity-50"
                          >
                            {withdrawingId === app.application_id ? 'Withdrawing…' : 'Withdraw'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

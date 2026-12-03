import { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { useDialogFocus } from '../lib/useDialogFocus';

export default function EmergencyProtocolModal({ isOpen, onClose, onNavigateToReport }) {
  const [activeTab, setActiveTab] = useState('first_aid');
  const dialogRef = useDialogFocus(isOpen, { onEscape: onClose });

  useEffect(() => {
    if (!isOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const tabs = [
    { id: 'first_aid', label: 'First-Aid' },
    { id: 'contacts', label: 'Hotlines' },
    { id: 'quarantine', label: '14-Day Protocol' },
    { id: 'faqs', label: 'Exposure & FAQs' },
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="emergency-protocol-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/65 backdrop-blur-sm animate-fade-in"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="bg-white w-full max-w-3xl rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[90dvh] text-left animate-scale-up focus:outline-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Maroon Institutional Header */}
        <div className="bg-[#580B15] dark:bg-[#141113] px-5 sm:px-6 py-4 border-b border-white/10 dark:border-[#24242C] flex items-center justify-between gap-3 text-white shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[11px] font-medium text-[#E5C97B]">
                CIT-U Medical &amp; Dental Clinic
              </span>
              <span className="text-[11px] font-mono text-white/60">RA 9482</span>
            </div>
            <h2 id="emergency-protocol-title" className="text-base sm:text-lg font-bold tracking-tight text-white truncate">
              Bite, Scratch &amp; Rescue Protocol
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Protocol Guide"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-stone-200 hover:text-white transition-colors shrink-0"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Clean 4-Column Tab Navigation (No Horizontal Scrollbar) */}
        <div
          role="tablist"
          aria-label="Emergency protocol sections"
          className="grid grid-cols-2 sm:grid-cols-4 border-b border-slate-200 bg-slate-50 px-3 sm:px-5 pt-2 gap-1 shrink-0 text-xs"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 px-2.5 font-semibold border-b-2 rounded-t-lg transition-colors flex items-center justify-center text-xs ${
                  isActive
                    ? 'border-[#6B0F1A] text-[#6B0F1A] bg-white'
                    : 'border-transparent text-slate-500 hover:text-slate-800 hover:bg-white/60'
                }`}
              >
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Modal Scrollable Content Area */}
        <div className="p-5 sm:p-6 overflow-y-auto overscroll-contain space-y-5 text-slate-700 text-xs leading-relaxed">

          {/* TAB 1: IMMEDIATE FIRST AID */}
          {activeTab === 'first_aid' && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730] rounded-xl space-y-1">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                  <h3 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                    The Critical 15-Minute Rule
                  </h3>
                </div>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed pl-3.5">
                  Immediate wound cleansing with soap and running water for at least{' '}
                  <strong className="text-zinc-900 dark:text-zinc-200 font-semibold">15 continuous minutes</strong> removes up to{' '}
                  <strong className="text-zinc-900 dark:text-zinc-200 font-semibold">90% of the rabies viral load</strong> before it binds to nerve endings.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div className="bg-white dark:bg-[#16161B] p-4 rounded-xl border border-[#E5E1D8] dark:border-[#272730] space-y-2">
                  <span className="text-[11px] font-mono font-semibold text-zinc-400 block">01</span>
                  <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">Flush Immediately</h4>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Hold the bitten or scratched area under gentle running water. Lather thoroughly with antibacterial or laundry soap for a full 15 minutes.
                  </p>
                </div>

                <div className="bg-white dark:bg-[#16161B] p-4 rounded-xl border border-[#E5E1D8] dark:border-[#272730] space-y-2">
                  <span className="text-[11px] font-mono font-semibold text-zinc-400 block">02</span>
                  <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">Apply Antiseptic</h4>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Disinfect with Povidone-Iodine (Betadine) or 70% ethyl/isopropyl alcohol. Leave the wound open to air or loosely covered with sterile gauze.
                  </p>
                </div>

                <div className="bg-white dark:bg-[#16161B] p-4 rounded-xl border border-[#E5E1D8] dark:border-[#272730] space-y-2">
                  <span className="text-[11px] font-mono font-semibold text-zinc-400 block">03</span>
                  <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">Report &amp; Proceed to Clinic</h4>
                  <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Proceed directly to the CIT-U Medical &amp; Dental Clinic (GLE Building) for tetanus toxoid evaluation and anti-rabies vaccine (ARV) referral.
                  </p>
                </div>
              </div>

              {/* Prohibited Actions */}
              <div className="p-4 bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730] rounded-xl space-y-3">
                <div className="flex items-center gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                  <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                    Prohibited Actions (Unsafe Folk Practices)
                  </h4>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-xs text-zinc-600 dark:text-zinc-400">
                  <p>
                    <strong className="text-zinc-900 dark:text-zinc-200 font-medium">Do not suck or squeeze the wound:</strong> Squeezing forces viral particles deeper into capillary beds.
                  </p>
                  <p>
                    <strong className="text-zinc-900 dark:text-zinc-200 font-medium">Do not apply garlic, coins, or battery acid (&ldquo;Tandok&rdquo;):</strong> Scientifically ineffective and risks severe secondary sepsis.
                  </p>
                  <p>
                    <strong className="text-zinc-900 dark:text-zinc-200 font-medium">Do not cauterize or burn tissue:</strong> Damages lymphatic tissue and worsens wound necrosis.
                  </p>
                  <p>
                    <strong className="text-zinc-900 dark:text-zinc-200 font-medium">Do not harm or discard the animal:</strong> Containment is essential for the mandatory 14-day observation period.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: EMERGENCY CONTACTS */}
          {activeTab === 'contacts' && (
            <div className="space-y-4 animate-fade-in">
              <p className="text-xs text-slate-500">
                Contact these institutional units immediately if bitten, scratched, or if you encounter an aggressively disoriented or severely injured animal on campus:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] text-[#5C0612] font-medium block mb-1">
                      Primary Campus Care
                    </span>
                    <h4 className="text-sm font-bold text-slate-900">CIT-U Medical &amp; Dental Clinic (MDC)</h4>
                    <p className="text-[11px] text-slate-500 mt-1">
                      GLE Building — MDC Office. Immediate wound triage, tetanus toxoid, and official hospital referral slips.
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <a
                      href="tel:0322617741"
                      className="text-xs font-mono font-bold text-slate-800 hover:text-[#5C0612] underline underline-offset-2"
                    >
                      (032) 261-7741 / loc. 144
                    </a>
                    <span className="text-[11px] text-slate-500 font-medium">
                      7:30 AM – 6:00 PM
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] text-rose-700 font-medium block mb-1">
                      24/7 Security &amp; Marshals
                    </span>
                    <h4 className="text-sm font-bold text-slate-900">CIT-U Security &amp; Safety Dispatch</h4>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Main Gate 1 &amp; Campus Safety Office. Dispatches officers for immediate animal containment and student escort.
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <a
                      href="tel:0322617741"
                      className="text-xs font-mono font-bold text-slate-800 hover:text-[#5C0612] underline underline-offset-2"
                    >
                      (032) 261-7741
                    </a>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-rose-700 font-medium">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500" aria-hidden="true" />
                      24/7 Active
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] text-slate-500 font-medium block mb-1">
                      City Health Authority
                    </span>
                    <h4 className="text-sm font-bold text-slate-900">Cebu City Animal Bite Center</h4>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Cebu City Health Department / CCMC. Provides anti-rabies post-exposure prophylaxis (PEP) vaccines.
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <a
                      href="tel:0322557140"
                      className="text-xs font-mono font-bold text-slate-800 hover:text-[#5C0612] underline underline-offset-2"
                    >
                      (032) 255-7140
                    </a>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Public ABTC
                    </span>
                  </div>
                </div>

                <div className="p-4 rounded-xl border border-slate-200 bg-white flex flex-col justify-between">
                  <div>
                    <span className="text-[11px] text-slate-500 font-medium block mb-1">
                      Veterinary Care &amp; Rescue
                    </span>
                    <h4 className="text-sm font-bold text-slate-900">MDC Campus Animal Operations</h4>
                    <p className="text-[11px] text-slate-500 mt-1">
                      Task Force Bruno welfare caretakers coordinating isolation kennels, feeding logs, and partner clinics.
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    <a
                      href="mailto:taskforcebruno@cit.edu"
                      className="text-xs font-mono font-bold text-[#5C0612] hover:underline underline-offset-2"
                    >
                      taskforcebruno@cit.edu
                    </a>
                    <span className="text-[11px] text-slate-500 font-medium">
                      Welfare Lead
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: 14-DAY OBSERVATION PROTOCOL */}
          {activeTab === 'quarantine' && (
            <div className="space-y-4 animate-fade-in">
              <div className="p-4 bg-[#FAF9F6] dark:bg-[#121216] rounded-xl border border-[#E5E1D8] dark:border-[#272730] space-y-1.5">
                <span className="text-[11px] font-mono text-zinc-500 dark:text-zinc-400 block">
                  RA 9482 · Anti-Rabies Act of 2007
                </span>
                <h4 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                  Why the 14-Day Observation Period is Mandatory
                </h4>
                <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                  Under the <strong className="text-zinc-900 dark:text-zinc-200 font-medium">Philippine Anti-Rabies Act of 2007 (RA 9482)</strong> and WHO guidelines, an animal shedding the rabies virus in its saliva will exhibit clinical symptoms within 10 to 14 days of transmission.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-4 bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                    <h5 className="font-semibold text-xs text-zinc-900 dark:text-zinc-100">
                      If Animal Remains Healthy after 14 Days
                    </h5>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    The animal did <strong className="text-zinc-900 dark:text-zinc-200 font-medium">not</strong> have communicable rabies at the time of contact. The victim&apos;s subsequent vaccine series may be adjusted per physician guidance.
                  </p>
                </div>

                <div className="p-4 bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl space-y-1.5">
                  <div className="flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                    <h5 className="font-semibold text-xs text-zinc-900 dark:text-zinc-100">
                      If Animal Shows Symptoms or Dies
                    </h5>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    The victim must complete Post-Exposure Prophylaxis (PEP) immediately, including Rabies Immunoglobulin (RIG), and specimens must be submitted for laboratory FAT testing.
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-[#16161B] p-4 rounded-xl border border-[#E5E1D8] dark:border-[#272730]">
                <h5 className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs mb-3">
                  Clinical Warning Signs During 14-Day Confinement
                </h5>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-left font-medium text-xs">
                  <div className="p-3 rounded-lg bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730]">
                    <span className="text-zinc-700 dark:text-zinc-300 leading-snug block">Hydrophobia / Refusing Water</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730]">
                    <span className="text-zinc-700 dark:text-zinc-300 leading-snug block">Excessive Hypersalivation</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730]">
                    <span className="text-zinc-700 dark:text-zinc-300 leading-snug block">Unprovoked Erratic Aggression</span>
                  </div>
                  <div className="p-3 rounded-lg bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730]">
                    <span className="text-zinc-700 dark:text-zinc-300 leading-snug block">Hind Leg Paralysis / Stumbling</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: EXPOSURE CATEGORIES */}
          {activeTab === 'faqs' && (
            <div className="space-y-3 animate-fade-in">
              <h4 className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                WHO / DOH Rabies Exposure Classification Matrix
              </h4>

              <div className="rounded-xl border border-[#E5E1D8] dark:border-[#272730] bg-white dark:bg-[#16161B] divide-y divide-[#ECE8E1] dark:divide-[#24242C]">
                <div className="p-4 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                      Category I · Low / No Risk
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-500 dark:text-zinc-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-zinc-400 shrink-0" aria-hidden="true" />
                      No PEP Required
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Touching or feeding campus pets; licks on intact, unbroken skin without lesions. Wash thoroughly with soap and water.
                  </p>
                </div>

                <div className="p-4 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                      Category II · Moderate Risk
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 shrink-0" aria-hidden="true" />
                      Vaccine Required
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Minor scratches or abrasions without bleeding; nibbling of uncovered skin. Immediate 15-min wash + anti-rabies vaccine regimen.
                  </p>
                </div>

                <div className="p-4 space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100 text-xs">
                      Category III · Severe / High Risk
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                      <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                      RIG + Vaccine Required
                    </span>
                  </div>
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
                    Single or multiple transdermal bites or scratches; licks on broken skin; contamination of mucous membranes. Requires immediate wash, Rabies Immunoglobulin (RIG), and full vaccine schedule.
                  </p>
                </div>
              </div>
            </div>
          )}

        </div>

        {/* Footer Actions */}
        <div className="bg-slate-50 px-5 sm:px-6 py-3.5 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <span className="text-[11px] text-slate-500 text-center sm:text-left">
            CIT-U Task Force Bruno &bull; Official Emergency Reference
          </span>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            {onNavigateToReport && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onNavigateToReport();
                }}
                className="flex-1 sm:flex-initial px-4 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold tfb-press shadow-sm flex items-center justify-center gap-1.5"
              >
                <span>Log Urgent Incident Report</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-xs font-semibold tfb-press"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

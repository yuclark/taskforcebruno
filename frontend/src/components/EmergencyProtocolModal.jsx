import { useState, useEffect } from 'react';
import {
  AlertTriangle,
  X,
} from 'lucide-react';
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
              <div className="p-4 bg-rose-50/80 border border-rose-200 rounded-xl flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                <div>
                  <h3 className="text-sm font-bold text-rose-950">
                    The Critical 15-Minute Rule
                  </h3>
                  <p className="text-xs text-rose-800 mt-0.5 leading-relaxed">
                    Immediate wound cleansing with soap and running water for at least <strong>15 continuous minutes</strong> removes up to <strong>90% of the rabies viral load</strong> before it binds to nerve endings.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                  <span className="text-[11px] font-mono font-semibold text-zinc-400 block">01</span>
                  <h4 className="font-bold text-slate-900 text-xs">Flush Immediately</h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Hold the bitten or scratched area under gentle running water. Lather thoroughly with antibacterial or laundry soap for a full 15 minutes.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                  <span className="text-[11px] font-mono font-semibold text-zinc-400 block">02</span>
                  <h4 className="font-bold text-slate-900 text-xs">Apply Antiseptic</h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Disinfect with Povidone-Iodine (Betadine) or 70% ethyl/isopropyl alcohol. Leave the wound open to air or loosely covered with sterile gauze.
                  </p>
                </div>

                <div className="bg-white p-4 rounded-xl border border-slate-200 space-y-2">
                  <span className="text-[11px] font-mono font-semibold text-zinc-400 block">03</span>
                  <h4 className="font-bold text-slate-900 text-xs">Report &amp; Proceed to Clinic</h4>
                  <p className="text-[11px] text-slate-500 leading-relaxed">
                    Proceed directly to the CIT-U Medical &amp; Dental Clinic (GLE Building) for tetanus toxoid evaluation and anti-rabies vaccine (ARV) referral.
                  </p>
                </div>
              </div>

              {/* Prohibited Actions */}
              <div className="p-4 bg-amber-50/80 border border-amber-200 rounded-xl space-y-3">
                <h4 className="font-bold text-amber-950 text-xs">
                  Strictly Prohibited Actions (Unsafe Folk Practices)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 text-[11px] text-amber-900">
                  <div className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600 mt-1.5 shrink-0" />
                    <p><strong>Do not suck or squeeze the wound:</strong> Squeezing forces viral particles deeper into capillary beds.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600 mt-1.5 shrink-0" />
                    <p><strong>Do not apply garlic, coins, or battery acid (&ldquo;Tandok&rdquo;):</strong> Scientifically ineffective and risks severe secondary sepsis.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600 mt-1.5 shrink-0" />
                    <p><strong>Do not cauterize or burn tissue:</strong> Damages lymphatic tissue and worsens wound necrosis.</p>
                  </div>
                  <div className="flex items-start gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-amber-600 mt-1.5 shrink-0" />
                    <p><strong>Do not harm or discard the animal:</strong> Containment is essential for the mandatory 14-day observation period.</p>
                  </div>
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
              <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200 space-y-2">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-md bg-[#5C0612] text-[#D4AF37] text-[10px] font-bold uppercase tracking-wide">
                    RA 9482 Mandate
                  </span>
                  <h4 className="text-xs font-bold text-slate-900">
                    Why the 14-Day Observation Period is Mandatory
                  </h4>
                </div>
                <p className="text-xs text-slate-600">
                  Under the <strong>Philippine Anti-Rabies Act of 2007 (RA 9482)</strong> and WHO guidelines, an animal shedding the rabies virus in its saliva will exhibit clinical symptoms within 10 to 14 days of transmission.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 bg-emerald-50/70 border border-emerald-200 rounded-xl space-y-1">
                  <div className="flex items-center gap-2 text-emerald-900">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
                    <h5 className="font-bold text-xs">If Animal Remains Healthy after 14 Days</h5>
                  </div>
                  <p className="text-[11px] text-emerald-800">
                    The animal did <strong>not</strong> have communicable rabies at the time of contact. The victim&apos;s subsequent vaccine series may be adjusted per physician guidance.
                  </p>
                </div>

                <div className="p-3.5 bg-rose-50/70 border border-rose-200 rounded-xl space-y-1">
                  <div className="flex items-center gap-2 text-rose-900">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0" aria-hidden="true" />
                    <h5 className="font-bold text-xs">If Animal Shows Symptoms or Dies</h5>
                  </div>
                  <p className="text-[11px] text-rose-800">
                    The victim must complete Post-Exposure Prophylaxis (PEP) immediately, including Rabies Immunoglobulin (RIG), and specimens must be submitted for laboratory FAT testing.
                  </p>
                </div>
              </div>

              <div className="bg-white p-4 rounded-xl border border-slate-200">
                <h5 className="font-bold text-slate-900 text-xs mb-3">Clinical Warning Signs During 14-Day Confinement</h5>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-left font-medium text-[11px]">
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <span className="text-slate-700 leading-snug block">Hydrophobia / Refusing Water</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <span className="text-slate-700 leading-snug block">Excessive Hypersalivation</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <span className="text-slate-700 leading-snug block">Unprovoked Erratic Aggression</span>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 border border-slate-200/80">
                    <span className="text-slate-700 leading-snug block">Hind Leg Paralysis / Stumbling</span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: EXPOSURE CATEGORIES */}
          {activeTab === 'faqs' && (
            <div className="space-y-4 animate-fade-in">
              <h4 className="font-bold text-slate-900 text-xs">
                WHO / DOH Rabies Exposure Classification Matrix
              </h4>

              <div className="space-y-2.5">
                <div className="p-3.5 rounded-2xl border border-slate-200 bg-white">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-slate-900 text-xs">Category I: Low / No Risk</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-slate-100 text-slate-700">
                      No PEP Required
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    Touching or feeding campus pets; licks on intact, unbroken skin without lesions. Wash thoroughly with soap and water.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl border border-amber-200 bg-amber-50/50">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-amber-900 text-xs">Category II: Moderate Risk</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                      Vaccine Required
                    </span>
                  </div>
                  <p className="text-[11px] text-amber-900">
                    Minor scratches or abrasions without bleeding; nibbling of uncovered skin. Immediate 15-min wash + anti-rabies vaccine regimen.
                  </p>
                </div>

                <div className="p-3.5 rounded-2xl border border-rose-200 bg-rose-50/50">
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold text-rose-900 text-xs">Category III: Severe / High Risk</span>
                    <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800 border border-rose-300">
                      RIG + Vaccine Required
                    </span>
                  </div>
                  <p className="text-[11px] text-rose-900">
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

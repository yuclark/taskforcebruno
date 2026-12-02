import { useState, useEffect } from 'react';
import {
  Siren,
  PhoneCall,
  ShieldAlert,
  AlertTriangle,
  Camera,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import EmergencyProtocolModal from './EmergencyProtocolModal';
import CampusMap from './CampusMap';
import { apiPost } from '../lib/api';
import { compressImageFile } from '../lib/imageCompression';
import { SIGHTING_CAMPUS_ZONES } from '../lib/pets';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export default function ReportSightingView({ session, initialZone = '' }) {
  const [animalType, setAnimalType] = useState('Cat');
  const [campusZone, setCampusZone] = useState(
    initialZone && SIGHTING_CAMPUS_ZONES.includes(initialZone)
      ? initialZone
      : SIGHTING_CAMPUS_ZONES[0]
  );
  const [showMapPicker, setShowMapPicker] = useState(true);
  const [locationDetails, setLocationDetails] = useState('');
  const [distinctFeatures, setDistinctFeatures] = useState('');
  const [isEmergency, setIsEmergency] = useState(false);
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [showProtocolModal, setShowProtocolModal] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState({ text: '', isError: false });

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
      setMsg({ text: 'Please select a valid image file (JPG, PNG, WebP, or GIF).', isError: true });
      e.target.value = '';
      return;
    }

    const file = await compressImageFile(rawFile);
    if (file.size > MAX_IMAGE_BYTES) {
      setMsg({ text: 'Photo must be 5 MB or smaller. Please choose a smaller image.', isError: true });
      e.target.value = '';
      return;
    }

    setMsg({ text: '', isError: false });
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!distinctFeatures.trim() || !locationDetails.trim()) {
      setMsg({
        text: 'Please provide both the specific location and distinguishing features.',
        isError: true,
      });
      return;
    }

    setSubmitting(true);
    setMsg({ text: '', isError: false });

    const formData = new FormData();
    formData.append('animal_type', animalType);
    formData.append('campus_zone', campusZone);
    formData.append('is_emergency', isEmergency ? 'true' : 'false');
    formData.append('distinct_features', distinctFeatures.trim());
    formData.append('location_details', locationDetails.trim());
    if (imageFile) {
      formData.append('image', imageFile);
    }

    try {
      const res = await apiPost('/sightings/', formData);

      if (res.ok) {
        setMsg({
          text: isEmergency
            ? 'Urgent rescue alert submitted. Campus responders and MDC staff have been notified.'
            : 'Sighting report submitted. Thank you for helping keep campus animals safe.',
          isError: false,
        });
        setDistinctFeatures('');
        setLocationDetails('');
        setIsEmergency(false);
        setImageFile(null);
        setImagePreview(null);
        if (e.target) e.target.reset();
      } else {
        setMsg({
          text: res.error || 'Unable to submit sighting report. Please check your entries.',
          isError: true,
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-6xl xl:max-w-7xl bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] rounded-xl overflow-hidden mx-auto animate-fade-in text-xs text-zinc-700 dark:text-zinc-300 font-sans">
      <EmergencyProtocolModal
        isOpen={showProtocolModal}
        onClose={() => setShowProtocolModal(false)}
      />

      {/* Clean Header Strip */}
      <div
        className={`px-4 sm:px-6 py-4 border-b flex flex-wrap items-center justify-between gap-3 text-left transition-colors ${
          isEmergency
            ? 'bg-rose-50 dark:bg-rose-500/12 border-rose-200 dark:border-rose-500/30'
            : 'bg-[#FAF9F6] dark:bg-[#121216] border-[#E5E1D8] dark:border-[#272730]'
        }`}
      >
        <div className="min-w-0">
          <h2 className="font-semibold text-zinc-900 dark:text-zinc-100 text-base sm:text-lg tracking-tight">
            {isEmergency ? 'Urgent Rescue Alert' : 'Submit a Sighting Report'}
          </h2>
          <p className="text-xs sm:text-sm text-zinc-600 dark:text-zinc-400 mt-0.5 max-w-2xl">
            Share the location and appearance of a roaming, injured, or unfamiliar animal so MDC responders can assist.
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-lg text-xs font-medium px-3 py-1.5 shrink-0 border ${
            isEmergency
              ? 'bg-rose-700 text-white border-rose-700'
              : 'bg-white dark:bg-[#1B1B21] text-zinc-700 dark:text-zinc-200 border-[#E5E1D8] dark:border-[#2C2C36]'
          }`}
        >
          {isEmergency ? (
            <ShieldAlert className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-3.5 h-3.5 text-[#6B0F1A] dark:text-[#DFBE6F] shrink-0" aria-hidden="true" />
          )}
          <span>{isEmergency ? 'Priority Alert' : 'Standard Report'}</span>
        </span>
      </div>

      {/* Form Body */}
      <div className="p-4 sm:p-6 md:p-8">
        {msg.text && (
          <div
            className={`p-3.5 mb-6 rounded-2xl font-bold text-center border text-xs shadow-sm ${
              msg.isError
                ? 'bg-rose-50 border-rose-300 text-rose-800'
                : 'bg-emerald-50 border-emerald-300 text-emerald-800'
            }`}
          >
            {msg.text}
          </div>
        )}

        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 sm:gap-8 items-start">
          {/* Left Column: Inputs */}
          <div className="lg:col-span-7 space-y-4 text-left">
            <div
              role="button"
              tabIndex={0}
              onClick={() => setIsEmergency(!isEmergency)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  setIsEmergency((prev) => !prev);
                }
              }}
              className={`p-4 rounded-2xl border transition-colors cursor-pointer ${
                isEmergency
                  ? 'bg-rose-50 border-rose-300 shadow-sm'
                  : 'bg-slate-50/80 border-slate-200 hover:bg-slate-100/60'
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isEmergency ? 'bg-rose-600 text-white' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    <Siren className="w-4 h-4" />
                  </span>
                  <div>
                    <h4 className={`text-xs font-bold ${isEmergency ? 'text-rose-900' : 'text-slate-800'}`}>
                      Is this an Emergency / Urgent Rescue?
                    </h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Animal is injured, trapped, severely ill, or in immediate danger.
                    </p>
                  </div>
                </div>

                <input
                  type="checkbox"
                  checked={isEmergency}
                  onChange={(e) => setIsEmergency(e.target.checked)}
                  onClick={(e) => e.stopPropagation()}
                  aria-label="Mark as urgent emergency"
                  className="w-5 h-5 rounded-lg accent-rose-600 cursor-pointer shrink-0"
                />
              </div>

              {isEmergency && (
                <div className="mt-3 pt-3 border-t border-rose-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-rose-800">
                  <span>
                    <strong>First Aid:</strong> If someone was bitten or scratched, wash the wound with soap and running water for <strong>15 minutes</strong> immediately.
                  </span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setShowProtocolModal(true);
                    }}
                    className="underline font-bold text-rose-900 hover:text-rose-950 shrink-0 text-left"
                  >
                    View 4-Step Protocol &rarr;
                  </button>
                </div>
              )}
            </div>

            <div>
              <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Animal Species <span className="text-rose-600">*</span>
              </span>
              <div className="grid grid-cols-3 gap-2 text-xs font-medium">
                {['Cat', 'Dog', 'Others'].map((type) => (
                  <button
                    type="button"
                    key={type}
                    onClick={() => setAnimalType(type)}
                    className={`h-10 rounded-lg transition-colors border ${
                      animalType === type
                        ? 'bg-[#6B0F1A] border-[#6B0F1A] text-white font-semibold dark:bg-[#991B2E] dark:border-[#991B2E]'
                        : 'bg-[#F7F6F3] dark:bg-[#1E1E25] border-[#E5E1D8] dark:border-[#2C2C36] text-zinc-700 dark:text-zinc-300 hover:bg-[#EFECE5]'
                    }`}
                  >
                    {type === 'Others' ? 'Other' : type}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="sighting-campus-zone" className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Campus Building / Zone <span className="text-rose-600">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setShowMapPicker((prev) => !prev)}
                  className="text-xs font-medium text-[#6B0F1A] dark:text-[#DFBE6F] hover:underline shrink-0 whitespace-nowrap"
                >
                  {showMapPicker ? 'Hide Map' : 'Pin on Map'}
                </button>
              </div>
              <select
                id="sighting-campus-zone"
                value={campusZone}
                onChange={(e) => setCampusZone(e.target.value)}
                className="w-full px-3.5 py-2.5 bg-white dark:bg-[#121216] border border-[#D8D3C9] dark:border-[#2C2C36] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6B0F1A]/15 focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] font-medium text-zinc-900 dark:text-zinc-100 transition-colors text-base sm:text-sm"
              >
                {SIGHTING_CAMPUS_ZONES.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </select>

              {showMapPicker && (
                <CampusMap
                  mode="picker"
                  selectedZoneName={campusZone}
                  onSelectZone={(zone) => setCampusZone(zone.name)}
                />
              )}
            </div>

            <div>
              <label htmlFor="sighting-location-details" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Specific Landmark or Nearest Room <span className="text-rose-600">*</span>
              </label>
              <input
                id="sighting-location-details"
                type="text"
                required
                value={locationDetails}
                onChange={(e) => setLocationDetails(e.target.value)}
                placeholder="e.g. Ground floor stairs near Room 108, or behind the canteen…"
                className="w-full px-3.5 py-2.5 bg-white dark:bg-[#121216] border border-[#D8D3C9] dark:border-[#2C2C36] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6B0F1A]/15 focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] text-zinc-900 dark:text-zinc-100 transition-colors placeholder-zinc-400 text-base sm:text-sm"
              />
            </div>

            <div>
              <label htmlFor="sighting-features" className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                Appearance &amp; Distinguishing Features <span className="text-rose-600">*</span>
              </label>
              <textarea
                id="sighting-features"
                rows="4"
                required
                value={distinctFeatures}
                onChange={(e) => setDistinctFeatures(e.target.value)}
                placeholder="Describe coat colors, ear notch, visible injuries, collar, or behavior…"
                className="w-full p-3 bg-white dark:bg-[#121216] border border-[#D8D3C9] dark:border-[#2C2C36] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6B0F1A]/15 focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] leading-relaxed text-zinc-900 dark:text-zinc-100 transition-colors resize-none placeholder-zinc-400 text-base sm:text-sm"
              />
            </div>
          </div>

          {/* Right Column: Photo Upload */}
          <div className="lg:col-span-5 flex flex-col text-left">
            <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
              Photo (Optional, Max 5 MB)
            </span>

            <div className="border border-dashed border-[#D4CEC3] dark:border-[#363642] bg-[#FAF9F6] dark:bg-[#121216] rounded-xl p-5 flex flex-col items-center justify-center min-h-[220px] relative overflow-hidden">
              {imagePreview ? (
                <div className="w-full h-full min-h-[210px] max-h-[280px] rounded-lg overflow-hidden border border-[#E5E1D8] dark:border-[#272730] bg-zinc-900 relative">
                  <img src={imagePreview} alt="Sighting preview" className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => {
                      setImageFile(null);
                      setImagePreview(null);
                    }}
                    className="absolute top-2.5 right-2.5 bg-black/75 hover:bg-black text-white text-xs font-medium py-1.5 px-3 rounded-lg inline-flex items-center gap-1 transition-colors"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                    Remove
                  </button>
                </div>
              ) : (
                <div className="text-center space-y-3 p-2 w-full">
                  <div className="w-11 h-11 bg-white dark:bg-[#1E1E25] border border-[#E5E1D8] dark:border-[#2C2C36] text-zinc-400 rounded-lg flex items-center justify-center mx-auto">
                    <Camera className="w-5 h-5" aria-hidden="true" />
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 justify-center">
                    <label className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 bg-[#6B0F1A] hover:bg-[#520B13] text-white font-medium text-xs rounded-lg cursor-pointer transition-colors">
                      <Camera className="w-4 h-4" aria-hidden="true" />
                      <span>Take Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                    </label>

                    <label className="inline-flex items-center justify-center gap-1.5 h-10 px-3.5 bg-white dark:bg-[#1E1E25] border border-[#D8D3C9] dark:border-[#2C2C36] text-zinc-700 dark:text-zinc-200 font-medium text-xs rounded-lg hover:bg-[#F1EFEA] cursor-pointer transition-colors">
                      <ImageIcon className="w-4 h-4 text-zinc-500" aria-hidden="true" />
                      <span>Upload Photo</span>
                      <input type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
                    </label>
                  </div>

                  <p className="text-xs text-zinc-500 px-2 leading-relaxed">
                    Clear photos help responders match registered pets vs. new strays.
                  </p>
                </div>
              )}
            </div>

            <div className="mt-4 p-4 rounded-xl bg-[#FAF9F6] dark:bg-[#121216] border border-[#E5E1D8] dark:border-[#272730] text-zinc-700 dark:text-zinc-300 space-y-1.5 text-left">
              <p className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                Campus Safety Hotline
              </p>
              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                For severe bites, attacks, or immediate emergencies, call CIT-U Safety &amp; Security directly:
              </p>
              <a
                href="tel:0322617741"
                className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#6B0F1A] dark:text-[#DFBE6F] text-xs pt-0.5 hover:underline"
              >
                <PhoneCall className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>(032) 261-7741 · loc. 144</span>
              </a>
            </div>
          </div>

          {/* Submit */}
          <div className="lg:col-span-12 pt-2 border-t border-[#ECE8E1] dark:border-[#24242C] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-zinc-500">
              Keep a safe distance from distressed animals. Signed in as{' '}
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                {session?.email || 'CIT-U Member'}
              </span>
              .
            </p>
            <button
              type="submit"
              disabled={submitting}
              className={`w-full sm:w-auto h-11 px-6 text-white font-semibold rounded-lg transition-colors text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60 shrink-0 ${
                isEmergency
                  ? 'bg-rose-700 hover:bg-rose-800'
                  : 'bg-[#6B0F1A] hover:bg-[#520B13]'
              }`}
            >
              {submitting ? (
                <>
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Submitting Report…</span>
                </>
              ) : (
                <>
                  {isEmergency && <Siren className="w-4 h-4 shrink-0" aria-hidden="true" />}
                  <span>{isEmergency ? 'Submit Emergency Alert' : 'Submit Sighting Report'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

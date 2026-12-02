import { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import {
  ArrowRight,
  Camera,
  Image as ImageIcon,
  Info,
  MapPin,
  QrCode,
  RotateCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react';
import { apiGet, apiPost } from '../lib/api';
import { DEFAULT_PET_IMAGE, isPetQuarantined, safeImageUrl } from '../lib/pets';
import { extractPetIdFromQr } from '../lib/qr';

const QUICK_PRESETS = [
  'Calico cat near library',
  'Orange tabby near canteen',
  'Tan aspin dog with floppy ears',
  'White stray cat near gym',
];

export default function QRScannerView({ onProfileIdentified }) {
  const [manualId, setManualId] = useState('');
  const [isQrProcessing, setIsQrProcessing] = useState(false);
  const [isActiveCamera, setIsActiveCamera] = useState(false);
  const [qrStatusMessage, setQrStatusMessage] = useState('');
  const [qrErrorMessage, setQrErrorMessage] = useState('');
  const [card1PetData, setCard1PetData] = useState(null);
  const [loadingCard1Profile, setLoadingCard1Profile] = useState(false);

  const [petDescription, setPetDescription] = useState('');
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [aiStatusMessage, setAiStatusMessage] = useState('');
  const [aiErrorMessage, setAiErrorMessage] = useState('');
  const [aiCandidates, setAiCandidates] = useState([]);
  const [card2PetData, setCard2PetData] = useState(null);
  const [loadingCard2Profile, setLoadingCard2Profile] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const animationFrameRef = useRef(null);
  const isMountedRef = useRef(true);

  const stopCameraStream = useCallback(() => {
    setIsActiveCamera(false);
    setQrStatusMessage('');
    if (animationFrameRef.current) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      stopCameraStream();
    };
  }, [stopCameraStream]);

  const resolveCard1Profile = async (rawTarget) => {
    const targetId = extractPetIdFromQr(rawTarget);
    if (!targetId) return;
    setQrErrorMessage('');
    setLoadingCard1Profile(true);

    const res = await apiGet(`/pets/${encodeURIComponent(targetId)}/`);
    if (res.ok && res.data) {
      setCard1PetData(res.data);
      setLoadingCard1Profile(false);
      return;
    }

    const listRes = await apiGet('/pets/');
    if (listRes.ok && Array.isArray(listRes.data)) {
      const cleanTarget = targetId.toLowerCase();
      const matched = listRes.data.find(
        (p) =>
          (p.pet_id && p.pet_id.toLowerCase() === cleanTarget) ||
          (p.name && p.name.toLowerCase() === cleanTarget)
      );
      if (matched) {
        setCard1PetData(matched);
        setLoadingCard1Profile(false);
        return;
      }
    }

    setQrErrorMessage(
      res.status === 0
        ? res.error
        : `Animal ID "${targetId}" was not found in the campus registry.`
    );
    setLoadingCard1Profile(false);
  };

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualId.trim()) return;
    resolveCard1Profile(manualId.trim());
  };

  const lastScanTimeRef = useRef(0);

  const tickScanLoop = (timestamp = 0) => {
    if (!isMountedRef.current) return;
    const video = videoRef.current;
    if (
      !video ||
      video.readyState !== video.HAVE_ENOUGH_DATA ||
      video.videoWidth === 0 ||
      video.videoHeight === 0
    ) {
      animationFrameRef.current = requestAnimationFrame(tickScanLoop);
      return;
    }

    if (timestamp > 0 && lastScanTimeRef.current > 0 && timestamp - lastScanTimeRef.current < 140) {
      animationFrameRef.current = requestAnimationFrame(tickScanLoop);
      return;
    }
    if (timestamp > 0) {
      lastScanTimeRef.current = timestamp;
    }

    let canvas = canvasRef.current;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvasRef.current = canvas;
    }

    const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    context.drawImage(video, 0, 0, canvas.width, canvas.height);

    const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
    const qrCode = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'attemptBoth',
    });

    if (qrCode) {
      const rawDecodedText = qrCode.data.trim();
      stopCameraStream();
      resolveCard1Profile(rawDecodedText);
    } else {
      animationFrameRef.current = requestAnimationFrame(tickScanLoop);
    }
  };

  const startCameraStream = async () => {
    setQrErrorMessage('');
    setIsQrProcessing(true);
    setQrStatusMessage('Requesting camera permission...');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setIsQrProcessing(false);
      setQrErrorMessage(
        'Live camera scanning requires HTTPS or camera support. Use "Take Photo" or "Upload QR Photo" below instead.'
      );
      return;
    }

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 640 }, height: { ideal: 640 } },
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true });
      }

      if (!isMountedRef.current) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.setAttribute('playsinline', 'true');
        videoRef.current.setAttribute('muted', 'true');
        await videoRef.current.play().catch(() => {});
      }

      setIsActiveCamera(true);
      setIsQrProcessing(false);
      setQrStatusMessage('Point camera at the collar QR tag');
      animationFrameRef.current = requestAnimationFrame(tickScanLoop);
    } catch {
      setIsQrProcessing(false);
      setQrErrorMessage(
        'Camera access was blocked or busy. Enable camera permissions or use "Take Photo" / "Upload QR Photo" below.'
      );
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopCameraStream();
    setIsQrProcessing(true);
    setQrStatusMessage('Reading QR code from image...');
    setQrErrorMessage('');

    const reader = new FileReader();
    reader.onload = (event) => {
      const image = new Image();
      image.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const context = canvas.getContext('2d', { willReadFrequently: true });
          const scale = Math.min(1, 1200 / Math.max(image.width, image.height));
          canvas.width = Math.max(1, Math.round(image.width * scale));
          canvas.height = Math.max(1, Math.round(image.height * scale));
          context.drawImage(image, 0, 0, canvas.width, canvas.height);

          const imageData = context.getImageData(0, 0, canvas.width, canvas.height);
          const qrCode = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });

          setIsQrProcessing(false);
          setQrStatusMessage('');

          if (qrCode) {
            resolveCard1Profile(qrCode.data.trim());
          } else {
            setQrErrorMessage(
              'No readable QR code was detected. Please make sure the tag is clear and well-lit.'
            );
          }
        } catch {
          setIsQrProcessing(false);
          setQrErrorMessage('Error reading image file. Please try another photo.');
        }
      };
      image.onerror = () => {
        setIsQrProcessing(false);
        setQrErrorMessage('Could not load the selected image.');
      };
      image.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const resolveCard2Profile = async (targetId) => {
    if (!targetId) return;
    setAiErrorMessage('');
    setLoadingCard2Profile(true);
    const res = await apiGet(`/pets/${encodeURIComponent(targetId)}/`);
    if (res.ok && res.data) {
      setCard2PetData(res.data);
    } else {
      setAiErrorMessage(res.error || 'Could not load profile details for this match.');
    }
    setLoadingCard2Profile(false);
  };

  const handleAISearchSubmit = async (e) => {
    if (e) e.preventDefault();
    if (!petDescription.trim() || isAiProcessing) return;

    stopCameraStream();
    setIsAiProcessing(true);
    setAiStatusMessage('Searching campus animal profiles...');
    setAiErrorMessage('');
    setAiCandidates([]);

    const res = await apiPost('/pets/ai-search/', { description: petDescription.trim() });
    setIsAiProcessing(false);
    setAiStatusMessage('');

    if (res.ok && Array.isArray(res.data) && res.data.length > 0) {
      setAiCandidates(res.data);
    } else if (res.ok && Array.isArray(res.data) && res.data.length === 0) {
      setAiErrorMessage(
        'No matching animals found. Try describing coat color, species, or a nearby campus landmark.'
      );
    } else {
      setAiErrorMessage(res.error || 'Unable to run trait search right now.');
    }
  };

  const renderEmbeddedProfile = (petData, onReset) => (
    <div className="flex flex-col justify-between h-full w-full animate-fade-in text-left gap-4">
      <div className="space-y-3.5 flex-1">
        <div className="w-full h-44 sm:h-48 bg-slate-950 rounded-2xl overflow-hidden relative border border-slate-700/60">
          <img
            src={safeImageUrl(petData.primary_image, DEFAULT_PET_IMAGE)}
            alt={petData.name}
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/30 pointer-events-none" />

          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full text-[10px] font-mono font-bold bg-black/65 text-[#D4AF37] border border-[#D4AF37]/40 backdrop-blur-sm">
            #{petData.pet_id}
          </span>

          <div className="absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5">
            <span
              className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold border uppercase ${
                petData.adoption_status === 'Adopted'
                  ? 'bg-slate-800/90 text-slate-200 border-slate-600'
                  : (petData.pet_type || '').toLowerCase().includes('adoption') ||
                    petData.adoption_status === 'Available'
                  ? 'bg-amber-500 text-slate-950 border-amber-400'
                  : 'bg-[#5C0612]/95 text-[#D4AF37] border-[#D4AF37]/40'
              }`}
            >
              {petData.adoption_status === 'Adopted' ? 'Adopted Alumni' : petData.pet_type || 'Campus Pet'}
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border ${
                petData.vaccination_status?.toLowerCase().includes('fully')
                  ? 'bg-emerald-950/85 text-emerald-300 border-emerald-600/50'
                  : petData.vaccination_status?.toLowerCase().includes('core') ||
                    petData.vaccination_status?.toLowerCase().includes('partial')
                  ? 'bg-amber-950/85 text-amber-300 border-amber-600/50'
                  : 'bg-rose-950/85 text-rose-300 border-rose-600/50'
              }`}
            >
              {petData.vaccination_status || 'Not Vaccinated'}
            </span>
          </div>
        </div>

        {isPetQuarantined(petData) && (
          <div className="p-3 bg-rose-50 dark:bg-rose-500/12 border border-rose-200 dark:border-rose-500/30 rounded-lg text-rose-900 dark:text-rose-200 text-xs space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-rose-800 dark:text-rose-300 text-xs">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>14-Day Health Observation (RA 9482)</span>
            </div>
            <p className="text-xs leading-relaxed">
              Currently under routine 14-day campus observation. Please <strong>do not feed, touch, or handle</strong>.
            </p>
          </div>
        )}

        <div className="border-b border-[#ECE8E1] dark:border-[#24242C] pb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="font-editorial text-xl font-semibold text-zinc-900 dark:text-zinc-100 tracking-tight">
            {petData.name}
          </h3>
          <span className="text-xs font-medium text-zinc-500">
            {petData.species} · {petData.breed || 'Domestic Mix'}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
          <div className="bg-[#FAF9F6] dark:bg-[#1E1E25] p-2 rounded-lg border border-[#E5E1D8] dark:border-[#2C2C36]">
            <span className="text-[11px] text-zinc-500 block">Sex</span>
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{petData.gender || 'Unknown'}</span>
          </div>
          <div className="bg-[#FAF9F6] dark:bg-[#1E1E25] p-2 rounded-lg border border-[#E5E1D8] dark:border-[#2C2C36]">
            <span className="text-[11px] text-zinc-500 block">Age</span>
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{petData.age || 'Adult'}</span>
          </div>
          <div className="bg-[#FAF9F6] dark:bg-[#1E1E25] p-2 rounded-lg border border-[#E5E1D8] dark:border-[#2C2C36]">
            <span className="text-[11px] text-zinc-500 block">Weight</span>
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100 font-mono tabular-nums">
              {petData.weight || 'N/A'}
            </span>
          </div>
          <div className="bg-[#FAF9F6] dark:bg-[#1E1E25] p-2 rounded-lg border border-[#E5E1D8] dark:border-[#2C2C36]">
            <span className="text-[11px] text-zinc-500 block">Size</span>
            <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">{petData.size || 'Medium'}</span>
          </div>
        </div>

        <div className="bg-[#FAF9F6] dark:bg-[#121216] p-3 rounded-lg border border-[#E5E1D8] dark:border-[#272730] space-y-2 text-xs text-zinc-600 dark:text-zinc-300">
          <div className="flex justify-between items-center gap-2">
            <span className="text-zinc-500 inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#6B0F1A] dark:text-[#DFBE6F]" aria-hidden="true" />
              Campus Zone
            </span>
            <strong className="text-zinc-900 dark:text-zinc-100 font-medium truncate">
              {petData.found_near || 'CIT-U Grounds'}
            </strong>
          </div>
          <div className="flex justify-between items-center gap-2 pt-2 border-t border-[#ECE8E1] dark:border-[#24242C]">
            <span className="text-zinc-500 inline-flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
              TNR Sterilized
            </span>
            <span
              className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                petData.spayed_neutered
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : 'bg-[#F1EFEA] text-zinc-600'
              }`}
            >
              {petData.spayed_neutered ? 'Yes' : 'No'}
            </span>
          </div>
        </div>

        {petData.about_text && (
          <p className="text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
            {petData.about_text}
          </p>
        )}
      </div>

      <div className="pt-3 border-t border-[#ECE8E1] dark:border-[#24242C] space-y-2">
        {onProfileIdentified && (
          <button
            type="button"
            onClick={() => onProfileIdentified(petData.pet_id)}
            className="w-full h-10 bg-[#6B0F1A] hover:bg-[#520B13] text-white rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-2"
          >
            <span>Open Full Health &amp; Welfare Profile</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          onClick={onReset}
          className="w-full h-9 bg-[#F7F6F3] dark:bg-[#1E1E25] hover:bg-[#EFECE5] dark:hover:bg-[#272730] text-zinc-700 dark:text-zinc-200 rounded-lg text-xs font-medium border border-[#E5E1D8] dark:border-[#2C2C36] transition-colors flex items-center justify-center gap-1.5"
        >
          <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Scan Another Animal</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="w-full max-w-6xl xl:max-w-7xl mx-auto flex flex-col gap-5 pb-8 text-zinc-900 dark:text-zinc-100">
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        Scan a companion&apos;s collar QR tag, upload a photo, or describe an untagged animal&apos;s appearance to locate its campus record.
      </p>

      {/* Dual Modality Workspace — Surface-Matched Light & Dark Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
        {/* Card 1: QR Scanner */}
        <section className="bg-white dark:bg-[#16161B] rounded-xl border border-[#E5E1D8] dark:border-[#272730] overflow-hidden flex flex-col justify-between p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-[#ECE8E1] dark:border-[#24242C] pb-4 mb-5 gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#6B0F1A]/10 dark:bg-[#DFBE6F]/12 text-[#6B0F1A] dark:text-[#DFBE6F] flex items-center justify-center shrink-0">
                <QrCode className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  Collar QR Scanner
                </h2>
                <p className="text-xs text-zinc-500">Scan collar tag or enter ID</p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-md bg-[#F7F6F3] dark:bg-[#1E1E25] border border-[#E5E1D8] dark:border-[#2C2C36] text-zinc-600 dark:text-zinc-300 shrink-0">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  card1PetData ? 'bg-sky-500' : isActiveCamera ? 'bg-emerald-500' : 'bg-zinc-400'
                }`}
                aria-hidden="true"
              />
              {card1PetData ? 'Loaded' : isActiveCamera ? 'Live' : 'Ready'}
            </span>
          </div>

          {loadingCard1Profile ? (
            <div className="my-auto py-16 text-center space-y-3">
              <div className="w-7 h-7 border-2 border-[#E5E1D8] dark:border-zinc-800 border-t-[#6B0F1A] dark:border-t-[#DFBE6F] rounded-full animate-spin mx-auto" />
              <p className="text-xs text-zinc-500">Loading animal profile…</p>
            </div>
          ) : card1PetData ? (
            renderEmbeddedProfile(card1PetData, () => {
              setCard1PetData(null);
              setManualId('');
            })
          ) : (
            <div className="flex flex-col gap-4 flex-1 justify-between">
              <div className="flex flex-col items-center">
                {/* Dark optical viewfinder strictly for the camera lens */}
                <div className="w-full max-w-[260px] aspect-square rounded-xl bg-zinc-950 border border-zinc-800 relative flex items-center justify-center overflow-hidden">
                  <video
                    ref={videoRef}
                    className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
                      isActiveCamera ? 'opacity-100' : 'opacity-0 pointer-events-none'
                    }`}
                  />

                  <div className="absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-[#DFBE6F] rounded-tl z-20" />
                  <div className="absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-[#DFBE6F] rounded-tr z-20" />
                  <div className="absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-[#DFBE6F] rounded-bl z-20" />
                  <div className="absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-[#DFBE6F] rounded-br z-20" />

                  {isActiveCamera && (
                    <div className="absolute left-3 right-3 h-0.5 bg-gradient-to-r from-transparent via-[#DFBE6F] to-transparent animate-scanline z-20" />
                  )}

                  {isQrProcessing && !isActiveCamera ? (
                    <div className="text-center space-y-2 z-10 px-4">
                      <div className="w-6 h-6 border-2 border-zinc-700 border-t-[#DFBE6F] rounded-full animate-spin mx-auto" />
                      <span className="text-xs text-[#DFBE6F] font-medium block">{qrStatusMessage}</span>
                    </div>
                  ) : !isActiveCamera ? (
                    <div className="flex flex-col items-center justify-center text-center p-4 z-10">
                      <div className="w-11 h-11 rounded-lg bg-zinc-900 border border-zinc-800 flex items-center justify-center text-[#DFBE6F] mb-2.5">
                        <Camera className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <p className="text-xs font-semibold text-white">Camera Viewfinder</p>
                      <p className="text-xs text-zinc-400 mt-0.5">Start live camera or take a photo</p>
                    </div>
                  ) : (
                    <div className="absolute bottom-3 inset-x-0 text-center pointer-events-none z-20">
                      <span className="text-[11px] bg-black/75 text-[#DFBE6F] px-2.5 py-0.5 rounded-md font-medium">
                        Center QR code in frame
                      </span>
                    </div>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap gap-2 justify-center w-full">
                  {!isActiveCamera ? (
                    <>
                      <button
                        type="button"
                        onClick={startCameraStream}
                        disabled={isQrProcessing}
                        className="inline-flex items-center gap-2 bg-[#6B0F1A] hover:bg-[#520B13] text-white h-10 px-4 rounded-lg text-xs font-semibold transition-colors"
                      >
                        <Video className="w-4 h-4" aria-hidden="true" />
                        <span>Start Live Viewfinder</span>
                      </button>

                      <label
                        htmlFor="qr-direct-camera-input"
                        className="inline-flex items-center gap-2 bg-[#F7F6F3] dark:bg-[#1E1E25] hover:bg-[#EFECE5] dark:hover:bg-[#272730] text-zinc-800 dark:text-zinc-200 h-10 px-4 rounded-lg text-xs font-medium border border-[#D8D3C9] dark:border-[#2C2C36] transition-colors cursor-pointer"
                      >
                        <Camera className="w-4 h-4 text-[#6B0F1A] dark:text-[#DFBE6F]" aria-hidden="true" />
                        <span>Take Photo</span>
                        <input
                          type="file"
                          id="qr-direct-camera-input"
                          accept="image/*"
                          capture="environment"
                          onChange={handleFileUpload}
                          disabled={isQrProcessing}
                          className="hidden"
                        />
                      </label>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={stopCameraStream}
                      className="inline-flex items-center gap-1.5 bg-rose-700 hover:bg-rose-800 text-white h-10 px-4 rounded-lg text-xs font-semibold transition-colors"
                    >
                      <X className="w-4 h-4" aria-hidden="true" />
                      <span>Stop Camera</span>
                    </button>
                  )}
                </div>

                {qrErrorMessage && (
                  <div className="mt-3 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-500/12 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2.5 rounded-lg w-full text-center leading-relaxed">
                    {qrErrorMessage}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#ECE8E1] dark:border-[#24242C]">
                <input
                  type="file"
                  id="qr-file-input"
                  accept="image/*"
                  onChange={handleFileUpload}
                  disabled={isQrProcessing}
                  className="hidden"
                />
                <label
                  htmlFor="qr-file-input"
                  className={`w-full flex items-center justify-center gap-2 border border-[#D8D3C9] dark:border-[#2C2C36] hover:border-[#6B0F1A]/40 bg-[#FAF9F6] dark:bg-[#1E1E25] hover:bg-[#F1EFEA] dark:hover:bg-[#272730] h-10 px-4 rounded-lg text-xs font-medium transition-colors cursor-pointer text-zinc-700 dark:text-zinc-200 ${
                    isQrProcessing ? 'opacity-40 pointer-events-none' : ''
                  }`}
                >
                  <ImageIcon className="w-4 h-4 text-[#6B0F1A] dark:text-[#DFBE6F]" aria-hidden="true" />
                  <span>Upload QR Photo from Gallery</span>
                </label>
              </div>

              <div className="pt-3 border-t border-[#ECE8E1] dark:border-[#24242C]">
                <label htmlFor="manual-pet-id" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400 mb-1.5">
                  Or enter a Tag ID directly
                </label>
                <form onSubmit={handleManualSubmit} className="flex gap-2">
                  <input
                    id="manual-pet-id"
                    type="text"
                    spellCheck={false}
                    value={manualId}
                    onChange={(e) => setManualId(e.target.value)}
                    placeholder="e.g. PET-001 or STRAY-004…"
                    className="flex-1 min-w-0 bg-white dark:bg-[#121216] border border-[#D8D3C9] dark:border-[#2C2C36] rounded-lg px-3.5 h-10 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#6B0F1A]/15 focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 font-mono"
                  />
                  <button
                    type="submit"
                    className="shrink-0 bg-[#6B0F1A] hover:bg-[#520B13] h-10 px-4 rounded-lg text-xs font-semibold text-white transition-colors"
                  >
                    Search
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>

        {/* Card 2: Trait Search */}
        <section className="bg-white dark:bg-[#16161B] rounded-xl border border-[#E5E1D8] dark:border-[#272730] overflow-hidden flex flex-col justify-between p-5 sm:p-6">
          <div className="flex items-center justify-between border-b border-[#ECE8E1] dark:border-[#24242C] pb-4 mb-5 gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-[#F1EFEA] dark:bg-[#1E1E25] text-[#A67C1E] dark:text-[#DFBE6F] flex items-center justify-center shrink-0">
                <Search className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100 truncate">
                  Visual Trait Search
                </h2>
                <p className="text-xs text-zinc-500">Find untagged animals by description</p>
              </div>
            </div>

            <span className="inline-flex items-center gap-1.5 text-xs font-mono px-2.5 py-1 rounded-md bg-[#F7F6F3] dark:bg-[#1E1E25] border border-[#E5E1D8] dark:border-[#2C2C36] text-zinc-600 dark:text-zinc-300 shrink-0">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  card2PetData ? 'bg-sky-500' : aiCandidates.length > 0 ? 'bg-emerald-500' : 'bg-zinc-400'
                }`}
                aria-hidden="true"
              />
              {card2PetData ? 'Loaded' : aiCandidates.length > 0 ? `${aiCandidates.length} Matches` : 'Ready'}
            </span>
          </div>

          {loadingCard2Profile ? (
            <div className="my-auto py-16 text-center space-y-3">
              <div className="w-7 h-7 border-2 border-[#E5E1D8] dark:border-zinc-800 border-t-[#6B0F1A] dark:border-t-[#DFBE6F] rounded-full animate-spin mx-auto" />
              <p className="text-xs text-zinc-500">Loading matched profile…</p>
            </div>
          ) : card2PetData ? (
            renderEmbeddedProfile(card2PetData, () => {
              setCard2PetData(null);
              setAiCandidates([]);
              setPetDescription('');
            })
          ) : (
            <div className="flex flex-col gap-4 flex-1 justify-between">
              <div>
                <span className="text-xs font-medium text-zinc-500 block mb-2">
                  Quick search examples
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setPetDescription(preset)}
                      className="text-xs bg-[#F7F6F3] dark:bg-[#1E1E25] hover:bg-[#EFECE5] dark:hover:bg-[#272730] text-zinc-700 dark:text-zinc-200 px-2.5 py-1.5 rounded-lg border border-[#E5E1D8] dark:border-[#2C2C36] transition-colors"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 flex flex-col justify-center min-h-[160px]">
                {aiCandidates.length > 0 ? (
                  <div className="space-y-2 animate-fade-in">
                    <div className="flex justify-between items-center px-1">
                      <span className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                        Top Matches ({aiCandidates.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAiCandidates([]);
                          setPetDescription('');
                        }}
                        className="text-xs text-rose-700 dark:text-rose-400 hover:underline font-medium"
                      >
                        Clear
                      </button>
                    </div>

                    <div className="space-y-2 max-h-[240px] overflow-y-auto overscroll-contain pr-1">
                      {aiCandidates.map((candidate, idx) => (
                        <div
                          key={candidate.pet_id}
                          className="p-2.5 border border-[#E5E1D8] dark:border-[#272730] bg-[#FAF9F6] dark:bg-[#121216] rounded-lg flex items-center justify-between gap-3"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <img
                              src={safeImageUrl(candidate.primary_image, DEFAULT_PET_IMAGE)}
                              alt={candidate.name}
                              className="w-11 h-11 object-cover rounded-lg border border-[#E5E1D8] dark:border-[#2C2C36] shrink-0"
                            />
                            <div className="min-w-0 text-xs">
                              <div className="font-semibold text-zinc-900 dark:text-zinc-100 truncate flex items-center gap-1.5">
                                <span className="truncate">{candidate.name}</span>
                                <span className="text-[11px] bg-[#F1EFEA] dark:bg-[#24242C] text-zinc-600 dark:text-zinc-300 px-1.5 py-0.5 rounded font-mono shrink-0">
                                  #{idx + 1}
                                </span>
                              </div>
                              <div className="text-xs text-zinc-500 truncate mt-0.5">
                                {candidate.species} · {candidate.breed || 'Mixed'} ·{' '}
                                {candidate.found_near || 'Campus'}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => resolveCard2Profile(candidate.pet_id)}
                            className="px-3 py-1.5 bg-[#6B0F1A] hover:bg-[#520B13] text-white text-xs font-medium rounded-lg shrink-0 transition-colors"
                          >
                            View
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center p-5 border border-dashed border-[#D8D3C9] dark:border-[#2C2C36] rounded-xl bg-[#FAF9F6] dark:bg-[#121216] text-zinc-500">
                    {isAiProcessing ? (
                      <div className="space-y-2 py-4">
                        <div className="w-6 h-6 border-2 border-[#E5E1D8] dark:border-zinc-700 border-t-[#6B0F1A] dark:border-t-[#DFBE6F] rounded-full animate-spin mx-auto" />
                        <span className="text-xs text-zinc-700 dark:text-zinc-300 block font-medium">
                          {aiStatusMessage}
                        </span>
                      </div>
                    ) : (
                      <>
                        <div className="w-10 h-10 rounded-lg bg-white dark:bg-[#1E1E25] border border-[#E5E1D8] dark:border-[#2C2C36] flex items-center justify-center text-zinc-400 mb-2.5">
                          <Search className="w-4 h-4" aria-hidden="true" />
                        </div>
                        <p className="text-xs font-semibold text-zinc-800 dark:text-zinc-200">
                          Describe an animal to search
                        </p>
                        <p className="text-xs text-zinc-500 mt-0.5 max-w-xs leading-relaxed">
                          Include coat color, species (aspin, puspin), or the campus building where you saw it.
                        </p>
                      </>
                    )}
                  </div>
                )}

                {aiErrorMessage && (
                  <div className="mt-2 text-xs text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-500/12 border border-rose-200 dark:border-rose-500/30 px-3.5 py-2 rounded-lg text-center">
                    {aiErrorMessage}
                  </div>
                )}
              </div>

              <div className="pt-3 border-t border-[#ECE8E1] dark:border-[#24242C] space-y-2">
                <label htmlFor="trait-search-input" className="block text-xs font-medium text-zinc-600 dark:text-zinc-400">
                  Appearance &amp; location description
                </label>
                <form onSubmit={handleAISearchSubmit} className="space-y-2.5">
                  <textarea
                    id="trait-search-input"
                    rows="2"
                    maxLength={300}
                    value={petDescription}
                    onChange={(e) => setPetDescription(e.target.value)}
                    placeholder="e.g. Orange tabby cat with white paws near the canteen…"
                    className="w-full bg-white dark:bg-[#121216] border border-[#D8D3C9] dark:border-[#2C2C36] rounded-lg p-3 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#6B0F1A]/15 focus:border-[#6B0F1A] dark:focus:border-[#DFBE6F] text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 resize-none leading-relaxed"
                  />
                  <button
                    type="submit"
                    disabled={isAiProcessing || !petDescription.trim()}
                    className="w-full bg-[#6B0F1A] hover:bg-[#520B13] text-white h-10 rounded-lg text-xs font-semibold transition-colors disabled:opacity-40 flex items-center justify-center gap-2"
                  >
                    <Search className="w-4 h-4" aria-hidden="true" />
                    <span>{isAiProcessing ? 'Searching…' : 'Search by Description'}</span>
                  </button>
                </form>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Quiet Footer Note (replaces noisy 1-2-3-4 numbered tips card) */}
      <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl bg-white dark:bg-[#16161B] border border-[#E5E1D8] dark:border-[#272730] text-xs text-zinc-600 dark:text-zinc-400 leading-relaxed">
        <Info className="w-4 h-4 text-[#6B0F1A] dark:text-[#DFBE6F] shrink-0 mt-0.5" aria-hidden="true" />
        <p>
          QR scanning runs locally on your device—live camera video is never uploaded. Hold the collar tag 4–6 inches from your lens in clear lighting, or use Visual Trait Search for untagged campus animals.
        </p>
      </div>
    </div>
  );
}

import { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import { Camera, Image as ImageIcon, Search, X } from 'lucide-react';
import { extractPetIdFromQr } from '../lib/qr';
import { useDialogFocus } from '../lib/useDialogFocus';

export default function CollarQRScanner({ onScanSuccess, onClose }) {
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Starting camera…');
  const [errorMessage, setErrorMessage] = useState('');
  const [manualTagId, setManualTagId] = useState('');

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const animationFrameRef = useRef(null);
  const isMountedRef = useRef(true);

  const stopCamera = useCallback(() => {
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

  const handleDetected = useCallback(
    (rawResult) => {
      const petId = extractPetIdFromQr(rawResult);
      if (!petId) return;

      setStatusMessage(`Tag detected: ${petId}`);
      stopCamera();

      try {
        window.history.pushState(null, '', `/passport/${encodeURIComponent(petId)}`);
      } catch {
        // Ignore restricted history API contexts
      }

      if (onScanSuccess) {
        onScanSuccess(petId);
      }
    },
    [onScanSuccess, stopCamera]
  );

  // Close on Escape key
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && onClose) {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, stopCamera]);

  useEffect(() => {
    isMountedRef.current = true;

    let lastScanAt = 0;
    const scanLoop = (timestamp = 0) => {
      if (!isMountedRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState !== video.HAVE_ENOUGH_DATA || video.videoWidth === 0 || video.videoHeight === 0) {
        animationFrameRef.current = requestAnimationFrame(scanLoop);
        return;
      }

      // Throttle QR decode to ~7 FPS and downscale to 640px max for smooth mobile performance
      if (timestamp && timestamp - lastScanAt < 140) {
        animationFrameRef.current = requestAnimationFrame(scanLoop);
        return;
      }
      lastScanAt = timestamp || performance.now();

      let canvas = canvasRef.current;
      if (!canvas) {
        canvas = document.createElement('canvas');
        canvasRef.current = canvas;
      }

      const scale = Math.min(1, 640 / Math.max(video.videoWidth, video.videoHeight));
      canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
      canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(imgData.data, imgData.width, imgData.height, {
        inversionAttempts: 'attemptBoth',
      });

      if (code && code.data) {
        handleDetected(code.data);
      } else {
        animationFrameRef.current = requestAnimationFrame(scanLoop);
      }
    };

    const startCamera = async () => {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (isMountedRef.current) {
          setIsProcessing(false);
          setStatusMessage('Camera unavailable');
          setErrorMessage('Live camera scanning is unavailable here. Upload a QR photo or enter the tag ID below.');
        }
        return;
      }

      if (isMountedRef.current) {
        setErrorMessage('');
        setIsProcessing(true);
        setStatusMessage('Requesting camera permission...');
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

        if (isMountedRef.current) {
          setIsProcessing(false);
          setStatusMessage('Point your camera at the collar QR tag');
          animationFrameRef.current = requestAnimationFrame(scanLoop);
        }
      } catch {
        if (isMountedRef.current) {
          setIsProcessing(false);
          setStatusMessage('Camera access blocked');
          setErrorMessage('Camera access blocked. Please upload a photo or enable permissions.');
        }
      }
    };

    startCamera();
    return () => {
      isMountedRef.current = false;
      stopCamera();
    };
  }, [handleDetected, stopCamera]);

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopCamera();
    setErrorMessage('');
    setIsProcessing(true);
    setStatusMessage('Reading QR code from image...');

    const reader = new FileReader();
    reader.onload = (event) => {
      const img = new Image();
      img.onload = () => {
        try {
          const canvas = document.createElement('canvas');
          const scale = Math.min(1, 1200 / Math.max(img.width, img.height));
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const code = jsQR(imageData.data, imageData.width, imageData.height, {
            inversionAttempts: 'attemptBoth',
          });
          setIsProcessing(false);
          if (code && code.data) {
            handleDetected(code.data);
          } else {
            setStatusMessage('No QR code found');
            setErrorMessage('Could not detect a valid QR code in this photo. Please try a clearer image.');
          }
        } catch {
          setIsProcessing(false);
          setErrorMessage('Failed to process the selected image.');
        }
      };
      img.onerror = () => {
        setIsProcessing(false);
        setErrorMessage('Unsupported or unreadable image file.');
      };
      img.src = event.target.result;
    };
    reader.readAsDataURL(file);
  };

  const dialogRef = useDialogFocus(true, {
    onEscape: () => {
      stopCamera();
      if (onClose) onClose();
    },
  });

  const handleManualLookup = (e) => {
    e.preventDefault();
    if (!manualTagId.trim()) return;
    handleDetected(manualTagId.trim());
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="collar-scanner-title"
      onClick={() => {
        stopCamera();
        if (onClose) onClose();
      }}
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 animate-fade-in"
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-2xl max-w-md w-full max-h-[92dvh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 animate-scale-up focus:outline-none"
      >
        {/* Header */}
        <div className="bg-[#580B15] dark:bg-[#141113] text-white px-4 py-3.5 sm:px-5 sm:py-4 flex items-center justify-between border-b border-white/10 dark:border-[#24242C] shrink-0">
          <div className="min-w-0">
            <span className="text-[11px] font-medium text-[#E5C97B] block">
              Public Passport Lookup
            </span>
            <h3 id="collar-scanner-title" className="text-sm font-semibold truncate">
              Scan Collar QR Tag
            </h3>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={() => {
                stopCamera();
                onClose();
              }}
              aria-label="Close scanner"
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 space-y-4 overflow-y-auto overscroll-contain">
          <div className="relative aspect-square max-w-[260px] mx-auto rounded-2xl overflow-hidden bg-slate-900 border-2 border-slate-800 shadow-inner flex items-center justify-center">
            <video ref={videoRef} className="w-full h-full object-cover" />
            <div className="absolute top-3 left-3 w-5 h-5 border-t-2 border-l-2 border-[#D4AF37] rounded-tl pointer-events-none" />
            <div className="absolute top-3 right-3 w-5 h-5 border-t-2 border-r-2 border-[#D4AF37] rounded-tr pointer-events-none" />
            <div className="absolute bottom-3 left-3 w-5 h-5 border-b-2 border-l-2 border-[#D4AF37] rounded-bl pointer-events-none" />
            <div className="absolute bottom-3 right-3 w-5 h-5 border-b-2 border-r-2 border-[#D4AF37] rounded-br pointer-events-none" />

            {isProcessing && (
              <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center gap-2 text-white text-xs font-medium">
                <span className="w-5 h-5 border-2 border-white/30 border-t-[#D4AF37] rounded-full animate-spin" />
                <span>{statusMessage}</span>
              </div>
            )}
          </div>

          <div className="text-center space-y-2.5">
            {!isProcessing && <p className="text-xs text-slate-600 font-medium">{statusMessage}</p>}
            {errorMessage && (
              <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded-xl border border-rose-200 leading-relaxed">
                {errorMessage}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <label className="inline-flex items-center justify-center gap-2 h-10 px-3.5 bg-[#6B0F1A] hover:bg-[#520B13] dark:bg-[#991B2E] dark:hover:bg-[#B02137] text-white rounded-lg text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap">
                <Camera className="w-4 h-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Take Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>

              <label className="inline-flex items-center justify-center gap-2 h-10 px-3.5 bg-white dark:bg-[#1B1B21] hover:bg-[#F1EFEA] dark:hover:bg-[#23232B] text-zinc-800 dark:text-zinc-100 border border-[#E5E1D8] dark:border-[#2C2C36] rounded-lg text-xs font-medium cursor-pointer transition-colors whitespace-nowrap">
                <ImageIcon className="w-4 h-4 text-zinc-500 dark:text-zinc-400 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Upload from Gallery</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {/* Manual Tag Lookup */}
          <form onSubmit={handleManualLookup} className="pt-3 border-t border-[#ECE8E1] dark:border-[#24242C] flex gap-2">
            <input
              type="text"
              value={manualTagId}
              onChange={(e) => setManualTagId(e.target.value)}
              placeholder="Tag ID (e.g. PET-001)"
              className="flex-1 min-w-0 px-3.5 py-2.5 text-base sm:text-xs rounded-lg border border-slate-200 uppercase placeholder:normal-case font-mono focus:outline-none focus:ring-2 focus:ring-[#5C0612]/25 focus:border-[#5C0612]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-[#6B0F1A] hover:bg-[#520B13] dark:bg-[#991B2E] dark:hover:bg-[#B02137] text-white text-xs font-semibold rounded-lg transition-colors shrink-0"
            >
              <Search className="w-3.5 h-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Lookup</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

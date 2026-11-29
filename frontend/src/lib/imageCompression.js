/**
 * Client-side image compression and downscaling utility.
 * Resizes oversized mobile camera photos (often 6–14 MB) to a clean web-ready
 * JPEG/WebP under the 5 MB backend limit without blocking normal GIF animations.
 */
const DEFAULT_MAX_DIMENSION = 1600;
const DEFAULT_MAX_BYTES = 4.5 * 1024 * 1024;
const COMPRESS_THRESHOLD_BYTES = 900 * 1024;

function loadFileAsImage(file) {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = (err) => {
      URL.revokeObjectURL(objectUrl);
      reject(err);
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas, mimeType, quality) {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function compressImageFile(
  file,
  {
    maxDimension = DEFAULT_MAX_DIMENSION,
    maxBytes = DEFAULT_MAX_BYTES,
    quality = 0.84,
  } = {}
) {
  if (!file || typeof file.type !== 'string' || !file.type.startsWith('image/')) {
    return file;
  }
  // Keep animated GIFs intact if already within limit
  if (file.type === 'image/gif') {
    return file;
  }
  // Fast path: already small JPEG/WebP
  if (file.size <= COMPRESS_THRESHOLD_BYTES && (file.type === 'image/jpeg' || file.type === 'image/webp')) {
    return file;
  }

  try {
    const img = await loadFileAsImage(file);
    const srcWidth = img.naturalWidth || img.width;
    const srcHeight = img.naturalHeight || img.height;
    if (!srcWidth || !srcHeight) return file;

    const scale = Math.min(1, maxDimension / Math.max(srcWidth, srcHeight));
    const targetWidth = Math.max(1, Math.round(srcWidth * scale));
    const targetHeight = Math.max(1, Math.round(srcHeight * scale));

    // Skip re-encoding if no resize is needed and file is already small
    if (scale === 1 && file.size <= COMPRESS_THRESHOLD_BYTES) {
      return file;
    }

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    // Preserve white background when converting PNG transparency to JPEG
    const outputMime = file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    if (outputMime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
    }
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    let currentQuality = quality;
    let blob = await canvasToBlob(canvas, outputMime, currentQuality);
    while (blob && blob.size > maxBytes && currentQuality > 0.45) {
      currentQuality -= 0.12;
      blob = await canvasToBlob(canvas, outputMime, currentQuality);
    }

    if (!blob || (blob.size >= file.size && file.size <= maxBytes)) {
      return file;
    }

    const baseName = (file.name || 'photo').replace(/\.[^.]+$/, '');
    const ext = outputMime === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], `${baseName}.${ext}`, {
      type: outputMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}

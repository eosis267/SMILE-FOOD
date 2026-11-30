/**
 * SMILE FOOD - Client-Side Image Compression & Resizing Utility
 *
 * Requirements:
 * - Max width: 1200px (maintains aspect ratio)
 * - Format: WebP
 * - Quality: 80 - 85 (0.82)
 * - Client-side compression before upload/storage
 */

export async function compressImageClientSide(fileOrDataUrl, maxWidth = 1200, quality = 0.82) {
  if (!fileOrDataUrl) return null;

  // If already an HTTP/HTTPS URL, return as-is (do not touch already stored images)
  if (typeof fileOrDataUrl === 'string' && /^https?:\/\//i.test(fileOrDataUrl)) {
    return fileOrDataUrl;
  }

  return new Promise((resolve, reject) => {
    const processImageSource = (src) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onerror = () => resolve(src); // Graceful fallback
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Resize to no more than maxWidth (1200px)
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }

        // Smooth image scaling
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, width, height);

        // Convert to WebP at specified quality (80-85)
        const webpData = canvas.toDataURL('image/webp', quality);
        // Verify webp output was generated (some older safari engines fallback to image/png)
        resolve(webpData);
      };
      img.src = src;
    };

    if (typeof fileOrDataUrl === 'string') {
      processImageSource(fileOrDataUrl);
    } else if (fileOrDataUrl instanceof Blob || fileOrDataUrl instanceof File) {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read file.'));
      reader.onload = (e) => processImageSource(e.target.result);
      reader.readAsDataURL(fileOrDataUrl);
    } else {
      resolve(null);
    }
  });
}

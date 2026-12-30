export interface CompressImageOptions {
  maxWidth?: number;
  maxChars?: number;
}

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Fotoğraf okunamadı. Lütfen geçerli bir görsel (JPG, PNG, WebP) seçiniz.'));
    };
    img.src = objectUrl;
  });
}

/**
 * Compresses an image selected from the user's device gallery into a compact JPEG data URL
 * so it can be saved directly inside Firestore without paid Storage/Blaze billing.
 */
export async function compressImageFileToDataUrl(
  file: File,
  options: CompressImageOptions = {}
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Lütfen yalnızca fotoğraf dosyası seçiniz (JPG, PNG, WebP).');
  }
  if (file.size > 20 * 1024 * 1024) {
    throw new Error('Seçilen fotoğraf 20 MB sınırını aşıyor. Daha küçük bir görsel seçiniz.');
  }

  const maxWidth = options.maxWidth ?? 1200;
  const maxChars = options.maxChars ?? 380_000;

  const img = await loadImageFromFile(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Tarayıcı görsel işleme desteği bulunamadı.');
  }

  const attemptScales = [1, 0.85, 0.7, 0.55];
  const attemptQualities = [0.82, 0.72, 0.62, 0.52, 0.42];

  for (const scaleFactor of attemptScales) {
    const targetMaxWidth = Math.max(360, Math.round(maxWidth * scaleFactor));
    const ratio = img.width > targetMaxWidth ? targetMaxWidth / img.width : 1;
    const width = Math.max(1, Math.round(img.width * ratio));
    const height = Math.max(1, Math.round(img.height * ratio));

    canvas.width = width;
    canvas.height = height;
    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    for (const quality of attemptQualities) {
      const dataUrl = canvas.toDataURL('image/jpeg', quality);
      if (dataUrl.length <= maxChars) {
        return dataUrl;
      }
    }
  }

  throw new Error(
    'Fotoğraf sıkıştırılmasına rağmen veritabanı sınırını aşıyor. Lütfen daha düşük çözünürlüklü bir fotoğraf seçiniz.'
  );
}

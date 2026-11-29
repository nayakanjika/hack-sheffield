const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.8;

type Decoded = {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
};

async function decodeWithBitmap(file: File): Promise<Decoded> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  return {
    source: bitmap,
    width: bitmap.width,
    height: bitmap.height,
    cleanup: () => bitmap.close(),
  };
}

function decodeWithImageElement(file: File): Promise<Decoded> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () =>
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        cleanup: () => URL.revokeObjectURL(url),
      });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not read this photo. Please try a different image."));
    };
    img.src = url;
  });
}

async function decode(file: File): Promise<Decoded> {
  if (typeof createImageBitmap === "function") {
    try {
      return await decodeWithBitmap(file);
    } catch {
      // Fall through to the <img> route (e.g. older Safari, HEIC quirks).
    }
  }
  return decodeWithImageElement(file);
}

/** Shrinks a photo so its longest edge is at most 1600px and re-encodes it as JPEG. */
export async function compressImage(file: File): Promise<Blob> {
  const decoded = await decode(file);
  try {
    const { width, height } = decoded;
    if (!width || !height) {
      throw new Error("Could not read this photo. Please try a different image.");
    }

    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    const targetWidth = Math.round(width * scale);
    const targetHeight = Math.round(height * scale);

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Could not prepare this photo.");
    ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight);

    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(new Error("Could not compress this photo.")),
        "image/jpeg",
        JPEG_QUALITY,
      );
    });
  } finally {
    decoded.cleanup();
  }
}

export const MAX_PDF_BYTES = 15 * 1024 * 1024;

export function isPdf(file: Blob): boolean {
  return file.type === "application/pdf" || (file instanceof File && /\.pdf$/i.test(file.name));
}

/**
 * Ready a scan for upload: photos are shrunk to a JPEG (compressImage); PDFs are sent as they are
 * (Gemini reads them directly, every page). Throws a readable message if a PDF is too big.
 */
export async function prepareUpload(file: File): Promise<Blob> {
  if (!isPdf(file)) return compressImage(file);
  if (file.size > MAX_PDF_BYTES) throw new Error("That PDF is too big. Please use one under 15 MB.");
  return file.type === "application/pdf" ? file : new Blob([file], { type: "application/pdf" });
}

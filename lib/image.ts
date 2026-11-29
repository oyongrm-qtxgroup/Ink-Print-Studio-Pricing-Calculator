// Client-side resize before upload: smaller photos upload faster on mobile
// data and cost fewer model tokens. 1280px on the long side is plenty to
// recognise parts, binding and color.
export const MAX_EDGE = 1280;
export const JPEG_QUALITY = 0.82;

function drawToBlob(source: CanvasImageSource, w: number, h: number): Promise<Blob> {
  const scale = Math.min(1, MAX_EDGE / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) return Promise.reject(new Error("Canvas not available"));
  ctx.drawImage(source, 0, 0, cw, ch);
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Could not encode photo"))), "image/jpeg", JPEG_QUALITY),
  );
}

/** Resize a picked or captured file, honouring its EXIF orientation. */
export async function resizeFile(file: Blob): Promise<Blob> {
  if ("createImageBitmap" in window) {
    try {
      const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
      const out = await drawToBlob(bmp, bmp.width, bmp.height);
      bmp.close();
      return out;
    } catch {
      // fall through to <img> decoding (older Safari, unusual formats)
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    await img.decode();
    return await drawToBlob(img, img.naturalWidth, img.naturalHeight);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Grab the current frame of the live camera. */
export function captureFrame(video: HTMLVideoElement): Promise<Blob> {
  return drawToBlob(video, video.videoWidth, video.videoHeight);
}

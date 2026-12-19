// Invitations stay local. QR pixels contain exactly the caller's payload.
// The game disables the camera, so the reader accepts a user-chosen image only.
import { qrCode } from './qr.js';

/** @param {string} payload @param {AbortSignal} [signal] @returns {Promise<void>} */
export async function saveInviteQr(payload,signal) {
  if (signal?.aborted) return;
  const code = qrCode(payload);
  const border = 4;
  const scale = Math.max(4, Math.floor(640 / (code.size + 2 * border)));
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = (code.size + 2 * border) * scale;
  const ink = canvas.getContext('2d');
  if (!ink) throw Error('QR drawing unavailable');
  ink.fillStyle = '#fff';
  ink.fillRect(0, 0, canvas.width, canvas.height);
  ink.fillStyle = '#000';
  for (let y = 0; y < code.size; y++) for (let x = 0; x < code.size; x++) {
    if (code.dark(x, y)) ink.fillRect((x + border) * scale, (y + border) * scale, scale, scale);
  }

  /** @type {Blob | null} */
  const png = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
  if (signal?.aborted) return;
  if (!png) throw Error('QR image unavailable');
  const link = document.createElement('a');
  const url = URL.createObjectURL(png);
  try {
    link.href = url;
    link.download = 'pip-invitation.png';
    document.body.append(link);
    link.click();
  } finally {
    link.remove();
    // Give the browser a turn to start saving before releasing the blob.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

/** @typedef {{
 * new(options:{formats:string[]}): {detect:(source:ImageBitmap) => Promise<{rawValue:string}[]>},
 * getSupportedFormats?: () => Promise<string[]>
 * }} Detector */
const detector = () => /** @type {{BarcodeDetector?: Detector}} */ (globalThis).BarcodeDetector;

export function canScanInvite() {
  return typeof detector() === 'function' && typeof createImageBitmap === 'function';
}

const MAX_EDGE = 4096;
const MAX_BYTES = 8 * 1024 * 1024;

/** @param {number} w @param {number} h */
const fits = (w, h) => w > 0 && h > 0 && w <= MAX_EDGE && h <= MAX_EDGE;

// A small compressed file can still describe a very large image. Check the
// declared dimensions before decoding and verify the resulting bitmap too.
/** @param {File} file */
async function boundedImage(file) {
  if (!file.size || file.size > MAX_BYTES || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return false;
  const b = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
  if (b.byteLength < 24) return false;
  if (file.type === 'image/png') {
    return b.getUint32(0) === 0x89504e47 && b.getUint32(12) === 0x49484452 && fits(b.getUint32(16), b.getUint32(20));
  }
  if (file.type === 'image/webp') {
    if (b.getUint32(0) !== 0x52494646 || b.getUint32(8) !== 0x57454250 || b.byteLength < 30) return false;
    switch (b.getUint32(12)) {
      case 0x56503820: return fits(b.getUint16(26, true) & 0x3fff, b.getUint16(28, true) & 0x3fff); // VP8
      case 0x5650384c: { // VP8L
        const packed = b.getUint32(21, true);
        return fits(1 + (packed & 0x3fff), 1 + ((packed >>> 14) & 0x3fff));
      }
      case 0x56503858: return fits(1 + (b.getUint32(24, true) & 0xffffff), 1 + (b.getUint32(26, true) >>> 8)); // VP8X
      default: return false;
    }
  }
  // Skip JPEG metadata segments up to the first start-of-frame marker.
  if (b.getUint16(0) !== 0xffd8) return false;
  for (let i = 2; i + 8 < b.byteLength;) {
    if (b.getUint8(i) !== 0xff) return false;
    const marker = b.getUint8(i + 1);
    if (marker === 0xff) { i++; continue; }
    if (marker >= 0xc0 && marker <= 0xc3) return fits(b.getUint16(i + 7), b.getUint16(i + 5));
    const length = b.getUint16(i + 2);
    if (length < 2) return false;
    i += 2 + length;
  }
  return false;
}

/** The caller must parse the text as an invitation before displaying or using it.
 * @param {File} file @param {AbortSignal} signal
 * @param {(value:string)=>void} read @param {()=>void} failure */
export function scanInvite(file, signal, read, failure) {
  if (signal.aborted || document.hidden) return;
  const scope = new AbortController();
  const options = {signal: scope.signal};
  /** @type {ImageBitmap | undefined} */
  let active;
  function stop() {
    scope.abort();
    active?.close();
    active = undefined;
  }
  signal.addEventListener('abort', stop, options);
  window.addEventListener('pagehide', stop, options);
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); }, options);

  async function decode() {
    const Native = detector();
    if (!Native || !canScanInvite() || !await boundedImage(file) || scope.signal.aborted) return;
    if (Native.getSupportedFormats && !(await Native.getSupportedFormats()).includes('qr_code')) return;
    if (scope.signal.aborted) return;
    const reader = new Native({formats: ['qr_code']});
    const bitmap = await createImageBitmap(file);
    if (scope.signal.aborted) { bitmap.close(); return; }
    active = bitmap;
    if (!fits(bitmap.width, bitmap.height)) return;
    const [first] = await reader.detect(bitmap);
    return first?.rawValue;
  }
  function finish(/** @type {string | undefined} */ value) {
    if (scope.signal.aborted) return;
    stop();
    if (typeof value === 'string' && value) read(value);
    else failure();
  }
  void decode().then(finish, () => finish(undefined));
}

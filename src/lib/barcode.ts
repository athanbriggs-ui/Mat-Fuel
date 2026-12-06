// Reads food barcodes (UPC/EAN) from the camera: the browser's own BarcodeDetector where it has one
// (Android Chrome), else the ZXing reader, loaded only when the scanner opens.
import { validBarcode } from './pantry';

export interface Reader { kind: 'native' | 'zxing'; read: (v: HTMLVideoElement) => Promise<string | null> }

/** UPC-E (the short 8-digit code on small packages) → the 12-digit UPC-A that USDA lists. */
export function upcEtoA(e: string): string | null {
  if (!/^[01]\d{7}$/.test(e)) return null;
  const [n, s1, s2, s3, s4, s5, s6, c] = e.split('');
  const mid = s6 <= '2' ? `${s1}${s2}${s6}0000${s3}${s4}${s5}`
    : s6 === '3' ? `${s1}${s2}${s3}00000${s4}${s5}`
    : s6 === '4' ? `${s1}${s2}${s3}${s4}00000${s5}`
    : `${s1}${s2}${s3}${s4}${s5}0000${s6}`;
  const a = `${n}${mid}${c}`;
  return validBarcode(a) ? a : null;
}

/** A code as read → the number to look up, or null for a misread. */
export function cleanCode(raw: string, format = ''): string | null {
  const d = raw.replace(/\D/g, '');
  if (/upc_?e/i.test(format)) return upcEtoA(d.padStart(8, '0'));
  return validBarcode(d) ? d : null;
}

type Detector = { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string; format: string }[]> };
const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];

export async function makeReader(): Promise<Reader> {
  const BD = (window as unknown as { BarcodeDetector?: { new (o: { formats: string[] }): Detector; getSupportedFormats(): Promise<string[]> } }).BarcodeDetector;
  if (BD) {
    try {
      const have = await BD.getSupportedFormats();
      const formats = FORMATS.filter(f => have.includes(f));
      if (formats.length) {
        const d = new BD({ formats });
        return { kind: 'native', read: async v => { const r = (await d.detect(v))[0]; return r ? cleanCode(r.rawValue, r.format) : null; } };
      }
    } catch { /* fall back to ZXing */ }
  }
  const z = await import('./zxing');
  const reader = new z.MultiFormatReader();
  reader.setHints(new Map<number, unknown>([
    [z.DecodeHintType.POSSIBLE_FORMATS, [z.BarcodeFormat.EAN_13, z.BarcodeFormat.EAN_8, z.BarcodeFormat.UPC_A, z.BarcodeFormat.UPC_E]],
    [z.DecodeHintType.TRY_HARDER, true],
  ]) as never);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  return {
    kind: 'zxing',
    read: async v => {
      const w = v.videoWidth, h = v.videoHeight;
      if (!w || !h) return null;
      const s = Math.min(1, 1024 / w);
      const W = canvas.width = Math.round(w * s), H = canvas.height = Math.round(h * s);
      ctx.drawImage(v, 0, 0, W, H);
      const px = ctx.getImageData(0, 0, W, H).data;
      const lum = new Uint8ClampedArray(W * H);
      for (let i = 0, j = 0; j < lum.length; i += 4, j++) lum[j] = (px[i] * 77 + px[i + 1] * 150 + px[i + 2] * 29) >> 8;
      try {
        const r = reader.decodeWithState(new z.BinaryBitmap(new z.HybridBinarizer(new z.RGBLuminanceSource(lum, W, H))));
        return cleanCode(r.getText(), r.getBarcodeFormat() === z.BarcodeFormat.UPC_E ? 'upc_e' : '');
      } catch {
        return null;   // nothing readable in this frame
      }
    },
  };
}

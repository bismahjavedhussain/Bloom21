/**
 * Scanned PDFs: a scan has no text, only a picture of each page. The picture is taken out of the PDF (PDF.js
 * decodes JPEG, fax-style CCITT/JBIG2 and JPEG 2000 scans), shrunk to the size the vision model reads well
 * (1600 px, like photos from the phone), and encoded as PNG. No native image library is needed.
 * Server only (node:zlib).
 */
import { deflateSync } from "node:zlib";
import { extractImages, getDocumentProxy } from "unpdf";

export const SCAN_MAX_PAGES = 3;
const MAX_SIDE = 1600;
const MIN_PIXELS = 250_000; // smaller pictures are logos or stamps, not a page

export interface PageImage { page: number; width: number; height: number; dataUrl: string }

/** RGBA → RGB on a white background (fax-style scans come out as black ink on transparent). */
export function rgbaToRgbOnWhite(rgba: Uint8Array, w: number, h: number): Uint8Array {
  const rgb = new Uint8Array(w * h * 3);
  for (let i = 0, j = 0; i < w * h; i++, j += 3) {
    const a = rgba[i * 4 + 3] / 255;
    rgb[j] = Math.round(rgba[i * 4] * a + 255 * (1 - a));
    rgb[j + 1] = Math.round(rgba[i * 4 + 1] * a + 255 * (1 - a));
    rgb[j + 2] = Math.round(rgba[i * 4 + 2] * a + 255 * (1 - a));
  }
  return rgb;
}

/** Averages k×k blocks: a clean, fast way to halve or quarter a big scan without losing thin print. */
function boxDown(src: Uint8Array, w: number, h: number, k: number) {
  const tw = Math.floor(w / k), th = Math.floor(h / k);
  const out = new Uint8Array(tw * th * 3);
  const n = k * k;
  for (let y = 0; y < th; y++) {
    for (let x = 0; x < tw; x++) {
      let r = 0, g = 0, b = 0;
      for (let dy = 0; dy < k; dy++) {
        let s = ((y * k + dy) * w + x * k) * 3;
        for (let dx = 0; dx < k; dx++, s += 3) { r += src[s]; g += src[s + 1]; b += src[s + 2]; }
      }
      const o = (y * tw + x) * 3;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n;
    }
  }
  return { data: out, w: tw, h: th };
}

/** Bilinear resize for the last small step (less than 2×). */
function bilinear(src: Uint8Array, w: number, h: number, tw: number, th: number) {
  const out = new Uint8Array(tw * th * 3);
  const sx = w / tw, sy = h / th;
  for (let y = 0; y < th; y++) {
    const fy = Math.min(h - 1, Math.max(0, (y + 0.5) * sy - 0.5));
    const y0 = Math.floor(fy), y1 = Math.min(h - 1, y0 + 1), wy = fy - y0;
    for (let x = 0; x < tw; x++) {
      const fx = Math.min(w - 1, Math.max(0, (x + 0.5) * sx - 0.5));
      const x0 = Math.floor(fx), x1 = Math.min(w - 1, x0 + 1), wx = fx - x0;
      for (let c = 0; c < 3; c++) {
        const a = src[(y0 * w + x0) * 3 + c], b = src[(y0 * w + x1) * 3 + c];
        const d = src[(y1 * w + x0) * 3 + c], e = src[(y1 * w + x1) * 3 + c];
        out[(y * tw + x) * 3 + c] = Math.round((a * (1 - wx) + b * wx) * (1 - wy) + (d * (1 - wx) + e * wx) * wy);
      }
    }
  }
  return { data: out, w: tw, h: th };
}

/** Shrinks an RGB image so its longer side is at most maxSide (never enlarges). */
export function shrinkRgb(rgb: Uint8Array, w: number, h: number, maxSide = MAX_SIDE) {
  let img = { data: rgb, w, h };
  const scale = maxSide / Math.max(w, h);
  if (scale >= 1) return img;
  const k = Math.floor(1 / scale);
  if (k >= 2) img = boxDown(img.data, img.w, img.h, k);
  const s2 = maxSide / Math.max(img.w, img.h);
  if (s2 < 1) img = bilinear(img.data, img.w, img.h, Math.max(1, Math.round(img.w * s2)), Math.max(1, Math.round(img.h * s2)));
  return img;
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (buf: Uint8Array) => { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type: string, data: Uint8Array) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  Buffer.from(data).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** A plain 8-bit RGB PNG (grey when every pixel is grey, a third of the size for black-and-white scans). */
export function encodePng(rgb: Uint8Array, w: number, h: number): Buffer {
  let grey = true;
  for (let i = 0; i < rgb.length && grey; i += 3) grey = rgb[i] === rgb[i + 1] && rgb[i] === rgb[i + 2];
  const ch = grey ? 1 : 3;
  const raw = Buffer.alloc((w * ch + 1) * h);
  for (let y = 0; y < h; y++) {
    const row = y * (w * ch + 1);
    raw[row] = 0; // no filter
    for (let x = 0; x < w; x++) {
      const s = (y * w + x) * 3;
      if (grey) raw[row + 1 + x] = rgb[s];
      else { raw[row + 1 + x * 3] = rgb[s]; raw[row + 2 + x * 3] = rgb[s + 1]; raw[row + 3 + x * 3] = rgb[s + 2]; }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = grey ? 0 : 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 6 })), chunk("IEND", new Uint8Array(0))]);
}

/**
 * The picture of each page of a scanned PDF (the largest image on the page), ready for the vision model.
 * Only the first SCAN_MAX_PAGES pages; `pages` is the PDF's real page count.
 */
export async function scanPageImages(bytes: Uint8Array, maxPages = SCAN_MAX_PAGES): Promise<{ pages: number; images: PageImage[] }> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const images: PageImage[] = [];
  for (let p = 1; p <= Math.min(pdf.numPages, maxPages); p++) {
    const found = await extractImages(pdf, p).catch(() => []);
    const big = found.filter((i) => i.width * i.height >= MIN_PIXELS).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (!big) continue;
    const small = shrinkRgb(rgbaToRgbOnWhite(big.data, big.width, big.height), big.width, big.height);
    images.push({ page: p, width: small.w, height: small.h, dataUrl: `data:image/png;base64,${encodePng(small.data, small.w, small.h).toString("base64")}` });
  }
  return { pages: pdf.numPages, images };
}

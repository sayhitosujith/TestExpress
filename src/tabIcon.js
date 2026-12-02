// Turns an uploaded logo into a browser-tab icon: background removed, margins
// cropped, the mark filling a square.
//
// A logo is designed for a header, where padding and a white card look fine. At
// the 16px a tab gives it, the same padding shrinks the mark to a speck inside a
// white square. Only the tab copy is altered; the uploaded logo is untouched.

const SIZE = 64; // drawn larger than any tab, so high-DPI tabs stay sharp
const MAX_SCAN = 256; // logos are scanned at most this big; enough for a crop

/** Background: transparent, or near-white with no real colour. */
const isBackground = (d, i) => {
  if (d[i + 3] < 24) return true;
  const r = d[i];
  const g = d[i + 1];
  const b = d[i + 2];
  return Math.min(r, g, b) > 232 && Math.max(r, g, b) - Math.min(r, g, b) < 18;
};

/**
 * Clears the background reachable from the image's edges (a flood fill), so a
 * white area inside the mark, such as white lettering, is kept.
 *
 * @param {Uint8ClampedArray} d RGBA pixels, edited in place.
 * @returns {{x0: number, y0: number, x1: number, y1: number}|null} the mark's
 *   bounding box, or null when nothing but background remains.
 */
function clearBackground(d, w, h) {
  const seen = new Uint8Array(w * h);
  const stack = [];
  const push = (x, y) => {
    const p = y * w + x;
    if (!seen[p] && isBackground(d, p * 4)) {
      seen[p] = 1;
      stack.push(p);
    }
  };
  for (let x = 0; x < w; x += 1) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y += 1) {
    push(0, y);
    push(w - 1, y);
  }
  while (stack.length) {
    const p = stack.pop();
    d[p * 4 + 3] = 0;
    const x = p % w;
    const y = (p - x) / w;
    if (x > 0) push(x - 1, y);
    if (x < w - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < h - 1) push(x, y + 1);
  }

  let box = null;
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      if (d[(y * w + x) * 4 + 3] < 24) continue;
      if (!box) box = { x0: x, y0: y, x1: x, y1: y };
      else {
        box.x0 = Math.min(box.x0, x);
        box.x1 = Math.max(box.x1, x);
        box.y0 = Math.min(box.y0, y);
        box.y1 = Math.max(box.y1, y);
      }
    }
  }
  return box;
}

const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The logo could not be read as an image."));
    img.src = src;
  });

/**
 * A square, transparent PNG of the logo's mark, for <link rel="icon">.
 *
 * @param {string} logo the uploaded logo as a data URL.
 * @returns {Promise<string>} a PNG data URL; rejects if the logo cannot be drawn,
 *   in which case the caller should fall back to the logo as it is.
 */
export async function tabIconFromLogo(logo) {
  const img = await loadImage(logo);
  // An SVG without width/height reports 0; draw it at a sensible size instead.
  const nw = img.naturalWidth || MAX_SCAN;
  const nh = img.naturalHeight || MAX_SCAN;
  const scale = Math.min(1, MAX_SCAN / Math.max(nw, nh));
  const w = Math.max(1, Math.round(nw * scale));
  const h = Math.max(1, Math.round(nh * scale));

  const scan = document.createElement("canvas");
  scan.width = w;
  scan.height = h;
  const sctx = scan.getContext("2d", { willReadFrequently: true });
  sctx.drawImage(img, 0, 0, w, h);
  const pixels = sctx.getImageData(0, 0, w, h);
  const box = clearBackground(pixels.data, w, h);
  if (!box) return logo; // all background: nothing better to offer
  sctx.putImageData(pixels, 0, 0);

  const bw = box.x1 - box.x0 + 1;
  const bh = box.y1 - box.y0 + 1;
  const side = Math.max(bw, bh);
  const out = document.createElement("canvas");
  out.width = SIZE;
  out.height = SIZE;
  const octx = out.getContext("2d");
  octx.imageSmoothingQuality = "high";
  // Fit the longer side to the whole square and centre the shorter one.
  const k = SIZE / side;
  octx.drawImage(scan, box.x0, box.y0, bw, bh, ((side - bw) / 2) * k, ((side - bh) / 2) * k, bw * k, bh * k);
  return out.toDataURL("image/png");
}

export { clearBackground };

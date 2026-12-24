/**
 * visionService.js
 * 100% Offline Pure-JS Computer Vision Pipeline for Braille Dot Detection
 *
 * Works natively inside React Native & Expo Go (zero native C++ OpenCV dependency, zero internet).
 * Supports both printed Braille (dark dots on white) and embossed Braille (raking-light shadows/highlights).
 *
 * Pipeline:
 *  1. Decode JPEG / PNG / BMP / raw RGBA buffer
 *  2. Grayscale conversion (ITU-R BT.601) + percentile contrast stretch
 *  3. 3x3 Gaussian smoothing to suppress paper fiber noise
 *  4. Bradley-Roth integral-image adaptive thresholding (handles uneven lighting)
 *  5. Auto-polarity scoring (dark-on-light vs light-on-dark)
 *  6. Connected-component BFS blob extraction + circularity & fill-ratio filtering
 *  7. Median/MAD dot-area outlier removal
 *  8. Nearest-neighbor skew estimation & centroid deskewing
 */

let jpegJs = null;
let upngJs = null;
try { jpegJs = require('jpeg-js'); } catch (_) {}
try { upngJs = require('upng-js'); } catch (_) {}

/**
 * Decode an image buffer (JPEG, PNG, BMP) or pass-through { width, height, data } RGBA object.
 * @param {Uint8Array|Buffer|Object} input
 * @returns {{ width: number, height: number, data: Uint8Array }}
 */
function decodeImageBuffer(input) {
  if (input && input.width && input.height && input.data) {
    return {
      width: input.width,
      height: input.height,
      data: input.data instanceof Uint8Array ? input.data : new Uint8Array(input.data),
    };
  }

  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.length < 4) {
    throw new Error('Invalid or empty image buffer.');
  }

  // PNG magic: 89 50 4E 47
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) {
    if (!upngJs) throw new Error('upng-js is required to decode PNG images.');
    const png = upngJs.decode(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
    const rgba = new Uint8Array(upngJs.toRGBA8(png)[0]);
    return { width: png.width, height: png.height, data: rgba };
  }

  // JPEG magic: FF D8
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    if (!jpegJs) throw new Error('jpeg-js is required to decode JPEG images.');
    const decoded = jpegJs.decode(bytes, { useTArray: true, formatAsRGBA: true });
    return { width: decoded.width, height: decoded.height, data: decoded.data };
  }

  // BMP magic: 42 4D ('BM')
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) {
    return decodeBMP(bytes);
  }

  throw new Error('Unsupported image format. Please use JPEG, PNG, or BMP.');
}

/** Minimal 24/32-bit uncompressed BMP decoder (useful for zero-dependency tests) */
function decodeBMP(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const pixelOffset = view.getUint32(10, true);
  const width = view.getInt32(18, true);
  const rawHeight = view.getInt32(22, true);
  const height = Math.abs(rawHeight);
  const bpp = view.getUint16(28, true);
  const bytesPerPixel = bpp / 8;
  const rowStride = Math.floor((bpp * width + 31) / 32) * 4;
  const rgba = new Uint8Array(width * height * 4);

  for (let y = 0; y < height; y++) {
    const srcRow = rawHeight > 0 ? height - 1 - y : y;
    const rowStart = pixelOffset + srcRow * rowStride;
    for (let x = 0; x < width; x++) {
      const srcIdx = rowStart + x * bytesPerPixel;
      const dstIdx = (y * width + x) * 4;
      rgba[dstIdx] = bytes[srcIdx + 2];     // R
      rgba[dstIdx + 1] = bytes[srcIdx + 1]; // G
      rgba[dstIdx + 2] = bytes[srcIdx];     // B
      rgba[dstIdx + 3] = 255;               // A
    }
  }
  return { width, height, data: rgba };
}

/** Step 1: Convert RGBA to grayscale (ITU-R BT.601) with percentile contrast stretching */
function toGrayscaleAndStretch(rgba, width, height) {
  const total = width * height;
  const gray = new Uint8Array(total);
  const hist = new Uint32Array(256);

  for (let i = 0, p = 0; i < total; i++, p += 4) {
    const lum = (77 * rgba[p] + 150 * rgba[p + 1] + 29 * rgba[p + 2]) >> 8;
    gray[i] = lum;
    hist[lum]++;
  }

  // 2% and 98% percentile stretch (boosts faint embossed Braille shadows)
  const lowThresh = Math.floor(total * 0.02);
  const highThresh = Math.floor(total * 0.98);
  let acc = 0;
  let minV = 0;
  let maxV = 255;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= lowThresh) { minV = v; break; }
  }
  acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v];
    if (acc >= highThresh) { maxV = v; break; }
  }

  if (maxV - minV >= 15 && (minV > 5 || maxV < 250)) {
    const scale = 255 / (maxV - minV);
    for (let i = 0; i < total; i++) {
      const stretched = Math.round((gray[i] - minV) * scale);
      gray[i] = stretched < 0 ? 0 : stretched > 255 ? 255 : stretched;
    }
  }

  return gray;
}

/** Step 2: Fast separable 3x3 Gaussian blur [1 2 1] / 16 */
function gaussianBlur3x3(gray, width, height) {
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y < height - 1 ? y + 1 : height - 1;
    const rowM = ym1 * width;
    const row0 = y * width;
    const rowP = yp1 * width;
    for (let x = 0; x < width; x++) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x < width - 1 ? x + 1 : width - 1;
      const sum =
        gray[rowM + xm1] + 2 * gray[rowM + x] + gray[rowM + xp1] +
        2 * gray[row0 + xm1] + 4 * gray[row0 + x] + 2 * gray[row0 + xp1] +
        gray[rowP + xm1] + 2 * gray[rowP + x] + gray[rowP + xp1];
      out[row0 + x] = sum >> 4;
    }
  }
  return out;
}

/** Step 3: Bradley-Roth Integral-Image Adaptive Thresholding */
function adaptiveThresholdBradley(gray, width, height, windowRadius, tPercent, invert = false) {
  const integral = new Float64Array((width + 1) * (height + 1));
  const stride = width + 1;

  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const gRow = y * width;
    const iRow = (y + 1) * stride;
    const iPrev = y * stride;
    for (let x = 0; x < width; x++) {
      rowSum += gray[gRow + x];
      integral[iRow + x + 1] = integral[iPrev + x + 1] + rowSum;
    }
  }

  const binary = new Uint8Array(width * height);
  const darkFactor = 1.0 - tPercent;
  const lightFactor = 1.0 + tPercent;

  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - windowRadius);
    const y2 = Math.min(height - 1, y + windowRadius);
    const r1 = y1 * stride;
    const r2 = (y2 + 1) * stride;
    const rowOffset = y * width;

    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - windowRadius);
      const x2 = Math.min(width - 1, x + windowRadius);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum = integral[r2 + x2 + 1] - integral[r1 + x2 + 1] - integral[r2 + x1] + integral[r1 + x1];
      const mean = sum / count;
      const val = gray[rowOffset + x];

      if (!invert) {
        // Dark dots on lighter paper
        binary[rowOffset + x] = val < mean * darkFactor ? 1 : 0;
      } else {
        // Bright dots on darker surface
        binary[rowOffset + x] = val > mean * lightFactor ? 1 : 0;
      }
    }
  }

  return binary;
}

/** Step 4: Connected-component BFS blob extraction with geometric Braille dot filtering */
function extractDotBlobs(binary, width, height) {
  const visited = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  const candidates = [];

  const minDim = Math.min(width, height);
  // Reasonable dot area bounds relative to image resolution
  const minArea = Math.max(4, Math.floor((minDim * 0.004) ** 2));
  const maxArea = Math.max(600, Math.floor((minDim * 0.08) ** 2));

  for (let y = 1; y < height - 1; y++) {
    const row = y * width;
    for (let x = 1; x < width - 1; x++) {
      const idx = row + x;
      if (binary[idx] === 1 && visited[idx] === 0) {
        let head = 0;
        let tail = 0;
        queue[tail++] = idx;
        visited[idx] = 1;

        let area = 0;
        let sumX = 0;
        let sumY = 0;
        let minX = x, maxX = x, minY = y, maxY = y;

        while (head < tail) {
          const cur = queue[head++];
          const cy = Math.floor(cur / width);
          const cx = cur - cy * width;

          area++;
          sumX += cx;
          sumY += cy;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          // 4-connected neighbors
          if (cx > 0) {
            const n = cur - 1;
            if (binary[n] === 1 && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
          }
          if (cx < width - 1) {
            const n = cur + 1;
            if (binary[n] === 1 && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
          }
          if (cy > 0) {
            const n = cur - width;
            if (binary[n] === 1 && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
          }
          if (cy < height - 1) {
            const n = cur + width;
            if (binary[n] === 1 && !visited[n]) { visited[n] = 1; queue[tail++] = n; }
          }
        }

        if (area < minArea || area > maxArea) continue;

        const bw = maxX - minX + 1;
        const bh = maxY - minY + 1;
        const aspect = bw / bh;
        const fillRatio = area / (bw * bh);

        // Braille dots are roughly circular/oval (circle fill ratio ≈ π/4 ≈ 0.785)
        if (aspect >= 0.45 && aspect <= 2.2 && fillRatio >= 0.40) {
          candidates.push({
            x: sumX / area,
            y: sumY / area,
            area,
            width: bw,
            height: bh,
            radius: Math.sqrt(area / Math.PI),
            circularity: Math.min(aspect, 1 / aspect) * fillRatio,
          });
        }
      }
    }
  }

  return filterOutlierDotAreas(candidates);
}

/** Step 5: Remove non-dot smudges/specks using median dot area consistency */
function filterOutlierDotAreas(blobs) {
  if (blobs.length < 4) return blobs;
  const areas = blobs.map((b) => b.area).sort((a, b) => a - b);
  const medianArea = areas[Math.floor(areas.length / 2)];
  const lower = medianArea * 0.30;
  const upper = medianArea * 2.8;
  return blobs.filter((b) => b.area >= lower && b.area <= upper);
}

/** Step 6: Estimate page tilt angle (-15° to +15°) from nearest-neighbor dot vectors & deskew */
function deskewDots(dots) {
  if (dots.length < 6) return { dots, skewAngleDeg: 0 };

  const angles = [];
  for (let i = 0; i < dots.length; i++) {
    let bestD2 = Infinity;
    let bestDx = 0;
    let bestDy = 0;
    for (let j = 0; j < dots.length; j++) {
      if (i === j) continue;
      const dx = dots[j].x - dots[i].x;
      const dy = dots[j].y - dots[i].y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD2 && d2 > 4) {
        bestD2 = d2;
        bestDx = dx;
        bestDy = dy;
      }
    }
    if (bestD2 < Infinity) {
      let ang = (Math.atan2(bestDy, bestDx) * 180) / Math.PI;
      // Fold angle to nearest cardinal axis (0° or 90°)
      while (ang > 45) ang -= 90;
      while (ang < -45) ang += 90;
      if (Math.abs(ang) <= 18) angles.push(ang);
    }
  }

  if (angles.length < 4) return { dots, skewAngleDeg: 0 };
  angles.sort((a, b) => a - b);
  const medianAngle = angles[Math.floor(angles.length / 2)];

  if (Math.abs(medianAngle) < 0.6) {
    return { dots, skewAngleDeg: 0 };
  }

  // Rotate centroids around center of mass
  let cx = 0, cy = 0;
  for (const d of dots) { cx += d.x; cy += d.y; }
  cx /= dots.length;
  cy /= dots.length;

  const rad = (-medianAngle * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotated = dots.map((d) => {
    const dx = d.x - cx;
    const dy = d.y - cy;
    return {
      ...d,
      rawX: d.x,
      rawY: d.y,
      x: cx + dx * cos - dy * sin,
      y: cy + dx * sin + dy * cos,
    };
  });

  return { dots: rotated, skewAngleDeg: Number(medianAngle.toFixed(2)) };
}

/**
 * Main entry point: detect Braille dots from an image buffer or RGBA object.
 * Automatically tries dark-on-light and light-on-dark polarities and picks the higher-quality dot field.
 */
function detectBrailleDots(imageInput, options = {}) {
  const { width, height, data } = decodeImageBuffer(imageInput);
  const gray = toGrayscaleAndStretch(data, width, height);
  const blurred = gaussianBlur3x3(gray, width, height);

  const windowRadius = options.windowRadius || Math.max(10, Math.round(Math.min(width, height) * 0.045));
  const threshold = options.threshold || 0.12;

  // Evaluate both polarities (dark dots on light paper vs bright embossed highlights on dark)
  const binDark = adaptiveThresholdBradley(blurred, width, height, windowRadius, threshold, false);
  const blobsDark = extractDotBlobs(binDark, width, height);

  const binLight = adaptiveThresholdBradley(blurred, width, height, windowRadius, threshold, true);
  const blobsLight = extractDotBlobs(binLight, width, height);

  const scoreBlobs = (blobs) => {
    if (blobs.length === 0) return 0;
    const avgCirc = blobs.reduce((s, b) => s + b.circularity, 0) / blobs.length;
    return blobs.length * avgCirc;
  };

  let chosenPolarity = 'dark-on-light';
  let chosenBlobs = blobsDark;
  if (scoreBlobs(blobsLight) > scoreBlobs(blobsDark) * 1.15) {
    chosenPolarity = 'light-on-dark';
    chosenBlobs = blobsLight;
  }

  const { dots, skewAngleDeg } = deskewDots(chosenBlobs);

  return {
    width,
    height,
    polarity: chosenPolarity,
    skewAngleDeg,
    dotCount: dots.length,
    dots,
  };
}

module.exports = {
  decodeImageBuffer,
  toGrayscaleAndStretch,
  gaussianBlur3x3,
  adaptiveThresholdBradley,
  extractDotBlobs,
  deskewDots,
  detectBrailleDots,
};

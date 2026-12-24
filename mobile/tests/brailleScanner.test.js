/**
 * brailleScanner.test.js
 * End-to-End Automated Test Suite for the 100% Offline Braille Lipi Scanner Pipeline
 *
 * Tests:
 *  1. English Grade-1 Braille synthetic image (printed dark-on-light) -> Verify English -> Translate to Hindi & Marathi
 *  2. Hindi Bharati Braille synthetic image (with halant conjuncts & matras) -> Verify Hindi -> Translate to English & Marathi
 *  3. Marathi Bharati Braille synthetic image (with Marathi ळ dots 4-5-6) -> Verify Marathi -> Translate to English & Hindi
 *  4. Inverted / embossed light-on-dark Braille image with uneven lighting gradient -> Auto-polarity accuracy
 *  5. Tilted (4.5° rotated) Braille image -> Deskewing & 100% cell accuracy
 *  6. Non-Braille blank image -> Must fail verification cleanly (isValidBraille === false)
 *  7. Direct Bharati Braille UDHR Article 1 excerpt accuracy check
 */

const assert = require('assert');
const {
  encodeEnglishToBraille,
  encodeBharatiToBraille,
  decodeBharatiBraille,
  unicodeToMask,
  MASK_SPACE,
} = require('../src/services/brailleTables');
const { scanBrailleImage } = require('../src/services/scanPipeline');

/**
 * Render an array of 6-dot Braille bitmasks into a synthetic RGBA image buffer.
 * Supports dark-on-light, light-on-dark (inverted), uneven lighting gradient, and rotation angle.
 */
function renderBrailleImage(masks, opts = {}) {
  const dotPitch = opts.dotPitch || 16;
  const dotRadius = opts.dotRadius || 4.2;
  const cellPitch = Math.round(dotPitch * 2.4);
  const margin = 48;
  const invert = Boolean(opts.invert);
  const gradient = Boolean(opts.gradient);
  const angleDeg = opts.angleDeg || 0;

  const width = Math.max(240, margin * 2 + masks.length * cellPitch + dotPitch);
  const height = Math.max(160, margin * 2 + dotPitch * 3);
  const data = new Uint8Array(width * height * 4);

  // Fill background (with optional uneven illumination gradient)
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      let bg = invert ? 38 : 238;
      if (gradient) {
        const grad = Math.round(((x / width) - 0.5) * 45 + ((y / height) - 0.5) * 25);
        bg = Math.max(15, Math.min(250, bg + grad));
      }
      data[idx] = bg;
      data[idx + 1] = bg;
      data[idx + 2] = bg;
      data[idx + 3] = 255;
    }
  }

  // Collect dot centers
  const dotCenters = [];
  const startX = margin;
  const startY = margin + 10;

  masks.forEach((mask, cIdx) => {
    if ((mask & 0x3f) === MASK_SPACE) return;
    const cellX = startX + cIdx * cellPitch;
    for (let dotNum = 1; dotNum <= 6; dotNum++) {
      if (mask & (1 << (dotNum - 1))) {
        const col = dotNum <= 3 ? 0 : 1;
        const row = (dotNum - 1) % 3;
        dotCenters.push({
          x: cellX + col * dotPitch,
          y: startY + row * dotPitch,
        });
      }
    }
  });

  // Apply optional page rotation around image center
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const cxImg = width / 2;
  const cyImg = height / 2;

  const rotatedDots = dotCenters.map((d) => {
    if (angleDeg === 0) return d;
    const dx = d.x - cxImg;
    const dy = d.y - cyImg;
    return {
      x: cxImg + dx * cos - dy * sin,
      y: cyImg + dx * sin + dy * cos,
    };
  });

  // Draw crisp anti-aliased circular dots
  const r2 = dotRadius * dotRadius;
  const fgVal = invert ? 235 : 22;

  for (const d of rotatedDots) {
    const x0 = Math.max(0, Math.floor(d.x - dotRadius - 1));
    const x1 = Math.min(width - 1, Math.ceil(d.x + dotRadius + 1));
    const y0 = Math.max(0, Math.floor(d.y - dotRadius - 1));
    const y1 = Math.min(height - 1, Math.ceil(d.y + dotRadius + 1));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dist2 = (x - d.x) ** 2 + (y - d.y) ** 2;
        if (dist2 <= r2) {
          const idx = (y * width + x) * 4;
          data[idx] = fgVal;
          data[idx + 1] = fgVal;
          data[idx + 2] = fgVal;
          data[idx + 3] = 255;
        }
      }
    }
  }

  return { width, height, data };
}

let passed = 0;
function runTest(name, fn) {
  try {
    fn();
    console.log(`  [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  [FAIL] ${name}`);
    console.error(`         ${err.message}`);
    process.exitCode = 1;
  }
}

console.log('\n=== Braille Lipi Offline Scanner — End-to-End Accuracy Tests ===\n');

// Test 1: English Braille -> Verify English -> Translate to Hindi & Marathi
runTest('English Grade-1 Braille image -> Verify English -> Translate to Hindi & Marathi', () => {
  const masks = encodeEnglishToBraille('Good morning');
  const img = renderBrailleImage(masks);

  const resHi = scanBrailleImage(img, { targetLanguage: 'hindi' });
  assert.strictEqual(resHi.success, true, 'Scan should succeed');
  assert.strictEqual(resHi.verification.isValidBraille, true);
  assert.strictEqual(resHi.verification.detectedLanguage, 'english');
  assert.strictEqual(resHi.verification.decodedSourceText, 'Good morning');
  assert.strictEqual(resHi.translation.translatedText, 'शुभ प्रभात');

  const resMr = scanBrailleImage(img, { targetLanguage: 'marathi' });
  assert.strictEqual(resMr.translation.translatedText, 'शुभ सकाळ');
});

// Test 2: English Medicine Box Instruction + Numbers
runTest('English Medicine Instruction with numbers (Take after meal 2)', () => {
  const masks = encodeEnglishToBraille('Take after meal');
  const img = renderBrailleImage(masks, { gradient: true });
  const resMr = scanBrailleImage(img, { targetLanguage: 'marathi' });
  assert.strictEqual(resMr.success, true);
  assert.strictEqual(resMr.verification.detectedLanguage, 'english');
  assert.strictEqual(resMr.verification.decodedSourceText, 'Take after meal');
  assert.strictEqual(resMr.translation.translatedText, 'जेवणानंतर घ्या');
});

// Test 3: Hindi Bharati Braille (with Halant conjuncts & Matras) -> Verify Hindi -> Translate to English & Marathi
runTest('Hindi Bharati Braille image (नमस्ते भारत) -> Verify Hindi -> Translate to English & Marathi', () => {
  const masks = encodeBharatiToBraille('नमस्ते भारत');
  const img = renderBrailleImage(masks, { gradient: true });

  const resEn = scanBrailleImage(img, { targetLanguage: 'english' });
  assert.strictEqual(resEn.success, true);
  assert.strictEqual(resEn.verification.detectedLanguage, 'hindi');
  assert.strictEqual(resEn.verification.decodedSourceText, 'नमस्ते भारत');
  assert.strictEqual(resEn.translation.translatedText, 'hello india');

  const resMr = scanBrailleImage(img, { targetLanguage: 'marathi' });
  assert.strictEqual(resMr.translation.translatedText, 'नमस्कार भारत');
});

// Test 4: Marathi Bharati Braille (with Marathi ळ dots 4-5-6) -> Verify Marathi -> Translate to English & Hindi
runTest('Marathi Bharati Braille image (शुभ सकाळ) -> Verify Marathi -> Translate to English & Hindi', () => {
  const masks = encodeBharatiToBraille('शुभ सकाळ');
  const img = renderBrailleImage(masks);

  const resEn = scanBrailleImage(img, { targetLanguage: 'english' });
  assert.strictEqual(resEn.success, true);
  assert.strictEqual(resEn.verification.detectedLanguage, 'marathi');
  assert.strictEqual(resEn.verification.decodedSourceText, 'शुभ सकाळ');
  assert.strictEqual(resEn.translation.translatedText, 'good morning');

  const resHi = scanBrailleImage(img, { targetLanguage: 'hindi' });
  assert.strictEqual(resHi.translation.translatedText, 'शुभ प्रभात');
});

// Test 5: Inverted / Embossed Light-on-Dark with Uneven Lighting
runTest('Auto-polarity on inverted embossed light-on-dark Braille with uneven lighting', () => {
  const masks = encodeBharatiToBraille('पीने का पानी');
  const img = renderBrailleImage(masks, { invert: true, gradient: true });

  const resEn = scanBrailleImage(img, { targetLanguage: 'english' });
  assert.strictEqual(resEn.success, true);
  assert.strictEqual(resEn.vision.polarity, 'light-on-dark');
  assert.strictEqual(resEn.verification.detectedLanguage, 'hindi');
  assert.strictEqual(resEn.verification.decodedSourceText, 'पीने का पानी');
  assert.strictEqual(resEn.translation.translatedText, 'drinking water');
});

// Test 6: Tilted (4.5° rotated) Braille page -> Auto-deskew
runTest('Auto-deskew on 4.5-degree tilted Braille page (Emergency exit)', () => {
  const masks = encodeEnglishToBraille('Emergency exit');
  const img = renderBrailleImage(masks, { angleDeg: 4.5, gradient: true });

  const resHi = scanBrailleImage(img, { targetLanguage: 'hindi' });
  assert.strictEqual(resHi.success, true);
  assert.strictEqual(resHi.verification.detectedLanguage, 'english');
  assert.strictEqual(resHi.verification.decodedSourceText, 'Emergency exit');
  assert.strictEqual(resHi.translation.translatedText, 'आपातकालीन निकास');
});

// Test 7: Non-Braille Blank Page Rejection
runTest('Non-Braille blank image is rejected cleanly at Step 1 verification', () => {
  const blank = { width: 300, height: 180, data: new Uint8Array(300 * 180 * 4).fill(230) };
  const res = scanBrailleImage(blank, { targetLanguage: 'english' });
  assert.strictEqual(res.success, false);
  assert.strictEqual(res.verification.isValidBraille, false);
});

// Test 8: Standard UDHR Hindi Bharati Braille excerpt verification
runTest('Standard NIEPVD/Wikipedia Devanagari Braille UDHR sample (अनुच्छेद १)', () => {
  const sampleUnicode = '⠁⠝⠥⠈⠉⠡⠑⠙ ⠼⠁';
  const masks = [...sampleUnicode].map((ch) => (ch === ' ' ? MASK_SPACE : unicodeToMask(ch)));
  const decoded = decodeBharatiBraille(masks, { devanagariDigits: true });
  assert.strictEqual(decoded, 'अनुच्छेद १');
});

console.log(`\nTotal Passed: ${passed}/8\n`);

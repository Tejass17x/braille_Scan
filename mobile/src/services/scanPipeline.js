/**
 * scanPipeline.js
 * Unified End-to-End 100% Offline Braille Scan, Verification & Translation Pipeline
 *
 * Stage 1: Vision Dot Detection (visionService)
 * Stage 2: 2x3 Braille Grid Reconstruction (brailleDecoder)
 * Stage 3: Braille Validity & Language Verification — English / Hindi / Marathi (brailleLanguageVerifier)
 * Stage 4: Offline Translation to User's Chosen Target Language (offlineTranslator)
 */

const { detectBrailleDots } = require('./visionService');
const { reconstructBrailleGrid } = require('./brailleDecoder');
const { verifyAndDetectBrailleLanguage } = require('./brailleLanguageVerifier');
const { translateOffline, LANGUAGES } = require('./offlineTranslator');
const { maskToUnicode, MASK_SPACE } = require('./brailleTables');

/**
 * Process a raw image buffer (JPEG, PNG, BMP) or RGBA object completely offline.
 * @param {Uint8Array|Buffer|Object} imageInput
 * @param {{ targetLanguage?: 'english'|'hindi'|'marathi', sourceLanguageHint?: 'auto'|'english'|'hindi'|'marathi' }} options
 */
function scanBrailleImage(imageInput, options = {}) {
  const startMs = Date.now();
  const targetLanguage = options.targetLanguage || 'english';
  const sourceLanguageHint = options.sourceLanguageHint || 'auto';

  // 1. Detect Braille dots from image
  const vision = detectBrailleDots(imageInput, options.visionOptions);

  // 2. Reconstruct 2x3 Braille cell grid
  const grid = reconstructBrailleGrid(vision.dots);

  // 3. First verify Braille structure & detect Braille language (English / Hindi / Marathi)
  const verification = verifyAndDetectBrailleLanguage(
    grid.masks,
    grid.gridQuality,
    sourceLanguageHint
  );

  if (!verification.isValidBraille) {
    return {
      success: false,
      elapsedMs: Date.now() - startMs,
      vision,
      grid,
      verification,
      translation: null,
      targetLanguage,
    };
  }

  // 4. Translate verified decoded text into user's chosen language
  const translation = translateOffline(
    verification.decodedSourceText,
    verification.detectedLanguage,
    targetLanguage
  );

  return {
    success: true,
    elapsedMs: Date.now() - startMs,
    vision,
    grid,
    verification,
    translation,
    targetLanguage,
    speechLocale: LANGUAGES[targetLanguage]?.speechLocale || 'en-IN',
  };
}

/**
 * Re-translate or verify an already-scanned array of 6-dot masks (e.g., when switching target language
 * or using the Interactive 6-Dot Braille Pad).
 */
function processMasksOffline(masks, targetLanguage = 'english', sourceLanguageHint = 'auto') {
  const brailleUnicode = masks.map((m) => ((m & 0x3f) === MASK_SPACE ? ' ' : maskToUnicode(m))).join('');
  const verification = verifyAndDetectBrailleLanguage(masks, 1.0, sourceLanguageHint);

  if (!verification.isValidBraille) {
    return {
      success: false,
      brailleUnicode,
      verification,
      translation: null,
      targetLanguage,
    };
  }

  const translation = translateOffline(
    verification.decodedSourceText,
    verification.detectedLanguage,
    targetLanguage
  );

  return {
    success: true,
    brailleUnicode,
    verification,
    translation,
    targetLanguage,
    speechLocale: LANGUAGES[targetLanguage]?.speechLocale || 'en-IN',
  };
}

module.exports = {
  scanBrailleImage,
  processMasksOffline,
};

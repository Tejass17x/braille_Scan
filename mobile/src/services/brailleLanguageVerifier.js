/**
 * brailleLanguageVerifier.js
 * Step 1: Offline Braille Validity & Script/Language Auto-Verifier
 *
 * Before translating, this module verifies:
 *  1. Whether the scanned dots form a genuine Braille cell grid (rejects random noise/non-Braille photos).
 *  2. Which Braille script & language the dots represent:
 *       - 'english' (English Grade-1 Braille)
 *       - 'hindi'   (Bharati Braille — Hindi Devanagari)
 *       - 'marathi' (Bharati Braille — Marathi Devanagari)
 *
 * Uses both structural Braille cell signatures (halant ⠈, anusvara ⠰, Bharati vowels/consonants,
 * Marathi ळ ⠸, English capital sign ⠠) and offline linguistic/word scoring.
 */

const {
  dotsToMask,
  decodeEnglishBraille,
  decodeBharatiBraille,
  MASK_SPACE,
  MASK_CAPITAL,
  BHARATI_HALANT,
  BHARATI_ANUSVARA,
  BHARATI_POINT,
} = require('./brailleTables');

// Cells that are common in Bharati Braille (Hindi/Marathi) but NOT standard letters in English Grade-1
const BHARATI_STRONG_MASKS = new Set([
  BHARATI_HALANT,                  // ⠈ dot 4 (halant)
  BHARATI_ANUSVARA,                // ⠰ dots 56 (anusvara)
  BHARATI_POINT,                   // ⠐ dot 5 (Bharati point)
  dotsToMask([3, 4, 5]),           // ⠜ आ / ा
  dotsToMask([3, 5]),              // ⠔ ई / ी
  dotsToMask([1, 2, 5, 6]),        // ⠳ ऊ / ू
  dotsToMask([2, 4, 6]),           // ⠪ औ / ौ
  dotsToMask([4, 6]),              // ⠨ ख
  dotsToMask([1, 2, 6]),           // ⠣ घ
  dotsToMask([1, 6]),              // ⠡ छ
  dotsToMask([2, 3, 4, 5, 6]),     // ⠾ ट
  dotsToMask([1, 2, 4, 6]),        // ⠫ ड
  dotsToMask([1, 2, 3, 4, 5, 6]),  // ⠿ ढ
  dotsToMask([1, 4, 5, 6]),        // ⠹ थ
  dotsToMask([2, 3, 4, 6]),        // ⠮ ध
  dotsToMask([4, 5]),              // ⠘ भ
  dotsToMask([1, 4, 6]),           // ⠩ श
  dotsToMask([1, 2, 3, 4, 6]),     // ⠯ ष
  dotsToMask([4, 5, 6]),           // ⠸ ळ (Marathi)
  dotsToMask([1, 5, 6]),           // ⠱ ज्ञ
  dotsToMask([1, 2, 4, 5, 6]),     // ⠻ ड़
]);

const MARATHI_LLA_MASK = dotsToMask([4, 5, 6]); // ⠸ ळ

const ENGLISH_COMMON_WORDS = new Set([
  'the', 'and', 'for', 'you', 'are', 'with', 'this', 'that', 'from', 'have',
  'hello', 'world', 'good', 'morning', 'evening', 'night', 'thank', 'thanks',
  'please', 'help', 'water', 'food', 'medicine', 'hospital', 'doctor', 'school',
  'station', 'bus', 'train', 'home', 'house', 'room', 'door', 'open', 'close',
  'exit', 'enter', 'toilet', 'washroom', 'floor', 'lift', 'elevator', 'push', 'pull',
  'stop', 'go', 'left', 'right', 'up', 'down', 'yes', 'no', 'name', 'my', 'is',
  'i', 'am', 'we', 'in', 'on', 'at', 'to', 'of', 'a', 'an', 'it', 'be', 'do',
  'not', 'can', 'will', 'how', 'what', 'where', 'when', 'who', 'why', 'today',
  'tomorrow', 'day', 'time', 'number', 'phone', 'call', 'money', 'price', 'rupees',
  'welcome', 'sorry', 'excuse', 'me', 'friend', 'family', 'mother', 'father',
  'book', 'read', 'write', 'braille', 'scanner', 'offline', 'india', 'pune', 'mumbai',
  'tablet', 'dose', 'take', 'after', 'before', 'meal', 'daily', 'twice', 'once',
  'danger', 'caution', 'warning', 'emergency', 'police', 'fire', 'ambulance',
]);

const HINDI_MARKERS = new Set([
  'है', 'हैं', 'हूँ', 'था', 'थी', 'थे', 'नहीं', 'और', 'या', 'लेकिन', 'कि',
  'में', 'पर', 'से', 'को', 'का', 'की', 'के', 'ने', 'लिए', 'साथ',
  'मैं', 'हम', 'तुम', 'आप', 'यह', 'वह', 'मेरा', 'मेरी', 'मेरे', 'आपका', 'आपकी',
  'नमस्ते', 'नमस्कार', 'धन्यवाद', 'कृपया', 'माफ़', 'हाँ', 'नहीं', 'ठीक',
  'पानी', 'खाना', 'दवा', 'दवाई', 'अस्पताल', 'डॉक्टर', 'स्कूल', 'घर', 'कमरा',
  'दरवाज़ा', 'बाहर', 'अंदर', 'रुकिए', 'आगे', 'पीछे', 'बाएँ', 'दाएँ', 'मदद',
  'नाम', 'क्या', 'कहाँ', 'कब', 'कौन', 'कैसे', 'आज', 'कल', 'सुबह', 'शाम', 'रात',
  'शुभ', 'प्रभात', 'रात्रि', 'स्वागत', 'भारत', 'हिंदी', 'हिन्दी', 'ब्रेल', 'लिपि',
  'सभी', 'प्राप्त', 'करना', 'चाहिये', 'चाहिए', 'अनुच्छेद', 'अधिकारों',
]);

const MARATHI_MARKERS = new Set([
  'आहे', 'आहेत', 'नाही', 'नाहीत', 'होता', 'होती', 'होते', 'आणि', 'किंवा', 'पण', 'परंतु',
  'मध्ये', 'वर', 'पासून', 'ला', 'चा', 'ची', 'चे', 'च्या', 'ने', 'साठी', 'सोबत',
  'मी', 'आम्ही', 'तू', 'तुम्ही', 'तो', 'ती', 'ते', 'हा', 'ही', 'हे',
  'माझा', 'माझी', 'माझे', 'तुमचा', 'तुमची', 'तुमचे', 'आपला', 'आपली', 'आपले',
  'नमस्कार', 'धन्यवाद', 'कृपया', 'माफ', 'होय', 'नाही', 'बरे', 'छान',
  'पाणी', 'जेवण', 'औषध', 'रुग्णालय', 'दवाखाना', 'डॉक्टर', 'शाळा', 'घर', 'खोली',
  'दरवाजा', 'बाहेर', 'आत', 'थांबा', 'पुढे', 'मागे', 'डावीकडे', 'उजवीकडे', 'मदत',
  'नाव', 'काय', 'कुठे', 'केव्हा', 'कोण', 'कसे', 'आज', 'उद्या', 'सकाळ', 'संध्याकाळ', 'रात्र',
  'शुभ', 'सकाळ', 'स्वागत', 'भारत', 'मराठी', 'पुणे', 'मुंबई', 'ब्रेल', 'लिपी',
  'मला', 'तुला', 'त्याला', 'तिला', 'येथे', 'तिथे', 'करा', 'घ्या', 'द्या',
]);

/**
 * Verify Braille grid validity and detect the Braille language (English / Hindi / Marathi).
 * @param {number[]} masks - 6-dot bitmasks from brailleDecoder
 * @param {number} gridQuality - 0..1 grid regularity score from brailleDecoder
 * @param {string} [languageHint='auto'] - 'auto' | 'english' | 'hindi' | 'marathi'
 */
function verifyAndDetectBrailleLanguage(masks, gridQuality = 1.0, languageHint = 'auto') {
  const nonSpace = masks.filter((m) => (m & 0x3f) !== MASK_SPACE);

  if (nonSpace.length === 0) {
    return {
      isValidBraille: false,
      detectedLanguage: null,
      detectedScript: 'Not Detected',
      confidence: 0,
      decodedSourceText: '',
      verificationReasons: ['No Braille dots were detected in the scan area.'],
      suggestion: 'Align Braille dots horizontally inside the guide box, hold phone 15 cm away, and turn on Torch.',
    };
  }

  if (gridQuality < 0.45 && nonSpace.length < 3) {
    return {
      isValidBraille: false,
      detectedLanguage: null,
      detectedScript: 'Invalid / Unclear Pattern',
      confidence: Math.round(gridQuality * 100),
      decodedSourceText: '',
      verificationReasons: ['Detected dots do not align to a valid 2×3 Braille cell grid.'],
      suggestion: 'Keep camera parallel to the page and ensure clear dot contrast.',
    };
  }

  // Decode simultaneously under English Grade-1 and Bharati (Devanagari)
  const englishDecoded = decodeEnglishBraille(masks);
  const bharatiDecoded = decodeBharatiBraille(masks);

  // If user explicitly forced a source language (manual override), respect it while still reporting validity
  if (languageHint === 'english' || languageHint === 'hindi' || languageHint === 'marathi') {
    const isEn = languageHint === 'english';
    return {
      isValidBraille: true,
      detectedLanguage: languageHint,
      detectedScript: isEn
        ? 'English Grade-1 Braille'
        : languageHint === 'marathi'
          ? 'Bharati Braille (Marathi)'
          : 'Bharati Braille (Hindi)',
      confidence: Math.min(99, Math.round(gridQuality * 95 + 4)),
      decodedSourceText: isEn ? englishDecoded : bharatiDecoded,
      candidates: { english: englishDecoded, bharati: bharatiDecoded },
      verificationReasons: [`Verified valid ${nonSpace.length}-cell Braille grid (manual source: ${languageHint}).`],
    };
  }

  // --- Score English vs Bharati ---
  let englishScore = 0;
  let bharatiScore = 0;
  const reasons = [];

  // 1. Structural Braille cell signatures
  let bharatiOnlyCount = 0;
  let englishUnknownCount = 0;
  let bharatiUnknownCount = 0;
  let hasMarathiLla = false;
  let hasEnglishCapPattern = false;

  for (let i = 0; i < masks.length; i++) {
    const m = masks[i] & 0x3f;
    if (m === MASK_SPACE) continue;
    if (BHARATI_STRONG_MASKS.has(m)) bharatiOnlyCount++;
    if (m === MARATHI_LLA_MASK) hasMarathiLla = true;
    // English capital sign (dot 6) at start of word followed by an English letter
    if (m === MASK_CAPITAL && (i === 0 || (masks[i - 1] & 0x3f) === MASK_SPACE) && i + 1 < masks.length) {
      hasEnglishCapPattern = true;
    }
  }

  englishUnknownCount = (englishDecoded.match(/\?/g) || []).length;
  bharatiUnknownCount = (bharatiDecoded.match(/\?/g) || []).length;

  bharatiScore += bharatiOnlyCount * 4.5;
  englishScore -= englishUnknownCount * 5.0;
  bharatiScore -= bharatiUnknownCount * 5.0;

  if (hasEnglishCapPattern && bharatiOnlyCount === 0) {
    englishScore += 5.0;
  }

  // 2. Lexicon & word validity scoring
  const enWords = englishDecoded.toLowerCase().replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(Boolean);
  let enWordHits = 0;
  for (const w of enWords) {
    if (ENGLISH_COMMON_WORDS.has(w)) {
      enWordHits++;
      englishScore += 6.5;
    } else if (/^[a-z]+$/.test(w) && /[aeiouy]/.test(w) && w.length >= 2) {
      // Plausible English phonetic word (has a vowel, no illegal '?' markers)
      englishScore += 1.2;
    }
  }

  const devWords = bharatiDecoded.replace(/[।,?!—\-\(\)]/g, '').split(/\s+/).filter(Boolean);
  let hiHits = 0;
  let mrHits = 0;

  for (const w of devWords) {
    if (HINDI_MARKERS.has(w)) {
      hiHits++;
      bharatiScore += 6.5;
    }
    if (MARATHI_MARKERS.has(w)) {
      mrHits++;
      bharatiScore += 6.5;
    }
    // Check Marathi-specific suffixes and character 'ळ'
    if (w.includes('ळ')) {
      mrHits += 2;
      bharatiScore += 5.0;
    }
    if (/(आहे|नाही|मध्ये|साठी|मुळे|कडे|पासून|पर्यंत)$/.test(w)) {
      mrHits += 1.5;
      bharatiScore += 3.0;
    }
    if (/(हैं|नहीं|चाहिए|चाहिये|अनुसार|द्वारा|क्योंकि)$/.test(w)) {
      hiHits += 1.5;
      bharatiScore += 3.0;
    }
  }

  // Decide script
  let detectedLanguage = 'english';
  let detectedScript = 'English Grade-1 Braille';
  let decodedSourceText = englishDecoded;

  if (bharatiScore > englishScore) {
    decodedSourceText = bharatiDecoded;
    if (hasMarathiLla || mrHits > hiHits) {
      detectedLanguage = 'marathi';
      detectedScript = 'Bharati Braille (Marathi)';
      reasons.push(
        hasMarathiLla
          ? 'Detected Marathi-specific Bharati Braille character ळ (dots 4-5-6).'
          : `Matched ${Math.round(mrHits)} Marathi linguistic markers in Bharati Braille.`
      );
    } else {
      detectedLanguage = 'hindi';
      detectedScript = 'Bharati Braille (Hindi)';
      reasons.push(
        bharatiOnlyCount > 0
          ? `Detected ${bharatiOnlyCount} Bharati Braille Devanagari cell signatures (halant/matra/consonants).`
          : `Matched ${Math.round(hiHits)} Hindi linguistic markers in Bharati Braille.`
      );
    }
  } else {
    detectedLanguage = 'english';
    detectedScript = 'English Grade-1 Braille';
    decodedSourceText = englishDecoded;
    reasons.push(
      enWordHits > 0
        ? `Verified English Grade-1 Braille (${enWordHits} English dictionary word matches).`
        : 'Verified standard English Grade-1 6-dot Braille patterns.'
    );
  }

  const scoreMargin = Math.abs(bharatiScore - englishScore);
  const langConfidence = Math.min(0.99, 0.72 + Math.min(0.27, scoreMargin / 25));
  const combinedConfidence = Math.round((gridQuality * 0.45 + langConfidence * 0.55) * 100);

  return {
    isValidBraille: true,
    detectedLanguage,
    detectedScript,
    confidence: Math.max(55, Math.min(99, combinedConfidence)),
    decodedSourceText,
    candidates: {
      english: englishDecoded,
      bharati: bharatiDecoded,
    },
    verificationReasons: reasons,
  };
}

module.exports = {
  verifyAndDetectBrailleLanguage,
};

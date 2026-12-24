/**
 * brailleTables.js
 * 100% Offline Braille Mapping Tables & Encoders/Decoders
 *
 * Covers:
 *  1. English Grade-1 Braille (UEB / Standard 6-dot)
 *  2. Bharati Braille (Devanagari) for Hindi & Marathi
 *     Reference: NIEPVD Standard Bharati Braille Codes & Devanagari Braille specification
 *     (https://en.wikipedia.org/wiki/Devanagari_Braille)
 *
 * Bitmask convention (Standard Unicode Braille U+2800 + mask):
 *   Dot 1 (top-left)     = 1  (bit 0)
 *   Dot 2 (mid-left)     = 2  (bit 1)
 *   Dot 3 (bottom-left)  = 4  (bit 2)
 *   Dot 4 (top-right)    = 8  (bit 3)
 *   Dot 5 (mid-right)    = 16 (bit 4)
 *   Dot 6 (bottom-right) = 32 (bit 5)
 */

/** Convert array of 1-based dot numbers [1, 3, 4] to 6-bit mask (0..63) */
function dotsToMask(dots) {
  let mask = 0;
  for (const d of dots) {
    if (d >= 1 && d <= 6) {
      mask |= 1 << (d - 1);
    }
  }
  return mask;
}

/** Convert 6-bit mask (0..63) to sorted array of dot numbers [1..6] */
function maskToDots(mask) {
  const dots = [];
  for (let i = 0; i < 6; i++) {
    if (mask & (1 << i)) dots.push(i + 1);
  }
  return dots;
}

/** Convert 6-bit mask (0..63) to Unicode Braille Pattern character (U+2800..U+283F) */
function maskToUnicode(mask) {
  return String.fromCharCode(0x2800 + (mask & 0x3f));
}

/** Convert Unicode Braille Pattern character to 6-bit mask */
function unicodeToMask(ch) {
  const code = ch.charCodeAt(0);
  if (code >= 0x2800 && code <= 0x283f) return code - 0x2800;
  return 0;
}

// ============================================================================
// 1. ENGLISH GRADE-1 BRAILLE
// ============================================================================
const ENGLISH_LETTERS = {
  [dotsToMask([1])]: 'a',
  [dotsToMask([1, 2])]: 'b',
  [dotsToMask([1, 4])]: 'c',
  [dotsToMask([1, 4, 5])]: 'd',
  [dotsToMask([1, 5])]: 'e',
  [dotsToMask([1, 2, 4])]: 'f',
  [dotsToMask([1, 2, 4, 5])]: 'g',
  [dotsToMask([1, 2, 5])]: 'h',
  [dotsToMask([2, 4])]: 'i',
  [dotsToMask([2, 4, 5])]: 'j',
  [dotsToMask([1, 3])]: 'k',
  [dotsToMask([1, 2, 3])]: 'l',
  [dotsToMask([1, 3, 4])]: 'm',
  [dotsToMask([1, 3, 4, 5])]: 'n',
  [dotsToMask([1, 3, 5])]: 'o',
  [dotsToMask([1, 2, 3, 4])]: 'p',
  [dotsToMask([1, 2, 3, 4, 5])]: 'q',
  [dotsToMask([1, 2, 3, 5])]: 'r',
  [dotsToMask([2, 3, 4])]: 's',
  [dotsToMask([2, 3, 4, 5])]: 't',
  [dotsToMask([1, 3, 6])]: 'u',
  [dotsToMask([1, 2, 3, 6])]: 'v',
  [dotsToMask([2, 4, 5, 6])]: 'w',
  [dotsToMask([1, 3, 4, 6])]: 'x',
  [dotsToMask([1, 3, 4, 5, 6])]: 'y',
  [dotsToMask([1, 3, 5, 6])]: 'z',
};

const ENGLISH_NUMBERS = {
  [dotsToMask([1])]: '1',
  [dotsToMask([1, 2])]: '2',
  [dotsToMask([1, 4])]: '3',
  [dotsToMask([1, 4, 5])]: '4',
  [dotsToMask([1, 5])]: '5',
  [dotsToMask([1, 2, 4])]: '6',
  [dotsToMask([1, 2, 4, 5])]: '7',
  [dotsToMask([1, 2, 5])]: '8',
  [dotsToMask([2, 4])]: '9',
  [dotsToMask([2, 4, 5])]: '0',
};

const ENGLISH_PUNCTUATION = {
  [dotsToMask([2])]: ',',
  [dotsToMask([2, 3])]: ';',
  [dotsToMask([2, 5])]: ':',
  [dotsToMask([2, 5, 6])]: '.',
  [dotsToMask([2, 3, 5])]: '!',
  [dotsToMask([2, 3, 6])]: '?',
  [dotsToMask([3])]: "'",
  [dotsToMask([3, 6])]: '-',
  [dotsToMask([3, 4])]: '/',
  [dotsToMask([2, 3, 5, 6])]: '(',
  [dotsToMask([3, 5, 6])]: '"',
};

const MASK_SPACE = 0;
const MASK_CAPITAL = dotsToMask([6]);         // ⠠
const MASK_NUMBER = dotsToMask([3, 4, 5, 6]); // ⠼

// Reverse English map for encoding/testing
const ENGLISH_CHAR_TO_MASK = {};
for (const [m, ch] of Object.entries(ENGLISH_LETTERS)) {
  ENGLISH_CHAR_TO_MASK[ch] = Number(m);
}
for (const [m, ch] of Object.entries(ENGLISH_PUNCTUATION)) {
  if (!(ch in ENGLISH_CHAR_TO_MASK)) ENGLISH_CHAR_TO_MASK[ch] = Number(m);
}

/**
 * Decode an array of 6-dot bitmasks into English Grade-1 text.
 * Supports capital sign (dot 6), double-capital (all-caps word), number sign (dots 3456), and punctuation.
 */
function decodeEnglishBraille(masks) {
  let out = '';
  let capNext = false;
  let capWord = false;
  let numMode = false;

  for (let i = 0; i < masks.length; i++) {
    const mask = masks[i] & 0x3f;

    if (mask === MASK_SPACE) {
      out += ' ';
      capNext = false;
      capWord = false;
      numMode = false;
      continue;
    }

    if (mask === MASK_NUMBER) {
      numMode = true;
      capNext = false;
      capWord = false;
      continue;
    }

    if (mask === MASK_CAPITAL) {
      if (capNext) {
        capWord = true;
        capNext = false;
      } else {
        capNext = true;
      }
      continue;
    }

    if (numMode) {
      if (ENGLISH_NUMBERS[mask]) {
        out += ENGLISH_NUMBERS[mask];
        continue;
      } else if (mask === dotsToMask([2, 5, 6])) {
        out += '.';
        continue;
      } else if (mask === dotsToMask([2])) {
        out += ',';
        continue;
      } else {
        numMode = false;
      }
    }

    if (ENGLISH_LETTERS[mask]) {
      let ch = ENGLISH_LETTERS[mask];
      if (capWord || capNext) {
        ch = ch.toUpperCase();
        capNext = false;
      }
      out += ch;
    } else if (ENGLISH_PUNCTUATION[mask]) {
      out += ENGLISH_PUNCTUATION[mask];
      capWord = false;
    } else {
      // Unknown symbol in English Grade-1
      out += '?';
      capNext = false;
      capWord = false;
    }
  }

  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Encode English plain text into an array of 6-dot bitmasks (for testing & interactive Braille pad).
 */
function encodeEnglishToBraille(text) {
  const masks = [];
  let inNumber = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === ' ' || ch === '\n' || ch === '\t') {
      masks.push(MASK_SPACE);
      inNumber = false;
      continue;
    }
    if (ch >= '0' && ch <= '9') {
      if (!inNumber) {
        masks.push(MASK_NUMBER);
        inNumber = true;
      }
      const numEntry = Object.entries(ENGLISH_NUMBERS).find(([, v]) => v === ch);
      if (numEntry) masks.push(Number(numEntry[0]));
      continue;
    }
    inNumber = false;
    const lower = ch.toLowerCase();
    if (ch >= 'A' && ch <= 'Z') {
      masks.push(MASK_CAPITAL);
    }
    if (ENGLISH_CHAR_TO_MASK[lower] !== undefined) {
      masks.push(ENGLISH_CHAR_TO_MASK[lower]);
    }
  }
  return masks;
}

// ============================================================================
// 2. BHARATI BRAILLE (DEVANAGARI — HINDI & MARATHI)
// ============================================================================
const BHARATI_HALANT = dotsToMask([4]);          // ⠈ (vowel killer prefix before consonant)
const BHARATI_POINT = dotsToMask([5]);           // ⠐ (nukta / syllabic prefix: ऋ, क़, ख़, ग़, ढ़)
const BHARATI_VISARGA = dotsToMask([6]);         // ⠠ (ः visarga, also long ऋ prefix)
const BHARATI_ANUSVARA = dotsToMask([5, 6]);     // ⠰ (ं anusvara)
const BHARATI_CHANDRABINDU = dotsToMask([3]);    // ⠄ (ँ chandrabindu)
const BHARATI_AVAGRAHA = dotsToMask([2]);        // ⠂ (ऽ avagraha / comma)
const BHARATI_DANDA = dotsToMask([2, 5, 6]);     // ⠲ (। purna viram)

/**
 * Bharati Braille Vowels:
 * Each entry has { indep: standalone vowel, matra: dependent vowel sign after consonant }
 */
const BHARATI_VOWELS = {
  [dotsToMask([1])]: { indep: 'अ', matra: '' },
  [dotsToMask([3, 4, 5])]: { indep: 'आ', matra: 'ा' },
  [dotsToMask([2, 4])]: { indep: 'इ', matra: 'ि' },
  [dotsToMask([3, 5])]: { indep: 'ई', matra: 'ी' },
  [dotsToMask([1, 3, 6])]: { indep: 'उ', matra: 'ु' },
  [dotsToMask([1, 2, 5, 6])]: { indep: 'ऊ', matra: 'ू' },
  [dotsToMask([2, 6])]: { indep: 'ऎ', matra: 'ॆ' },
  [dotsToMask([1, 5])]: { indep: 'ए', matra: 'े' },
  [dotsToMask([3, 4])]: { indep: 'ऐ', matra: 'ै' },
  [dotsToMask([1, 3, 4, 6])]: { indep: 'ऒ', matra: 'ॊ' },
  [dotsToMask([1, 3, 5])]: { indep: 'ओ', matra: 'ो' },
  [dotsToMask([2, 4, 6])]: { indep: 'औ', matra: 'ौ' },
};

/** Bharati Braille Consonants (Hindi + Marathi including ळ, क्ष, ज्ञ, ड़, फ़, ज़) */
const BHARATI_CONSONANTS = {
  // Velars
  [dotsToMask([1, 3])]: 'क',
  [dotsToMask([4, 6])]: 'ख',
  [dotsToMask([1, 2, 4, 5])]: 'ग',
  [dotsToMask([1, 2, 6])]: 'घ',
  [dotsToMask([3, 4, 6])]: 'ङ',
  // Palatals
  [dotsToMask([1, 4])]: 'च',
  [dotsToMask([1, 6])]: 'छ',
  [dotsToMask([2, 4, 5])]: 'ज',
  [dotsToMask([3, 5, 6])]: 'झ',
  [dotsToMask([2, 5])]: 'ञ',
  // Retroflex
  [dotsToMask([2, 3, 4, 5, 6])]: 'ट',
  [dotsToMask([2, 4, 5, 6])]: 'ठ',
  [dotsToMask([1, 2, 4, 6])]: 'ड',
  [dotsToMask([1, 2, 3, 4, 5, 6])]: 'ढ',
  [dotsToMask([3, 4, 5, 6])]: 'ण',
  // Dentals
  [dotsToMask([2, 3, 4, 5])]: 'त',
  [dotsToMask([1, 4, 5, 6])]: 'थ',
  [dotsToMask([1, 4, 5])]: 'द',
  [dotsToMask([2, 3, 4, 6])]: 'ध',
  [dotsToMask([1, 3, 4, 5])]: 'न',
  // Labials
  [dotsToMask([1, 2, 3, 4])]: 'प',
  [dotsToMask([2, 3, 5])]: 'फ',
  [dotsToMask([1, 2])]: 'ब',
  [dotsToMask([4, 5])]: 'भ',
  [dotsToMask([1, 3, 4])]: 'म',
  // Sonorants & Sibilants
  [dotsToMask([1, 3, 4, 5, 6])]: 'य',
  [dotsToMask([1, 2, 3, 5])]: 'र',
  [dotsToMask([1, 2, 3])]: 'ल',
  [dotsToMask([1, 2, 3, 6])]: 'व',
  [dotsToMask([1, 4, 6])]: 'श',
  [dotsToMask([1, 2, 3, 4, 6])]: 'ष',
  [dotsToMask([2, 3, 4])]: 'स',
  [dotsToMask([1, 2, 5])]: 'ह',
  // Marathi retroflex L + special conjuncts & nukta letters
  [dotsToMask([4, 5, 6])]: 'ळ',
  [dotsToMask([1, 2, 3, 4, 5])]: 'क्ष',
  [dotsToMask([1, 5, 6])]: 'ज्ञ',
  [dotsToMask([1, 2, 4, 5, 6])]: 'ड़',
  [dotsToMask([1, 2, 4])]: 'फ़',
  [dotsToMask([1, 3, 5, 6])]: 'ज़',
};

/** Bharati Point (dot 5 = ⠐) derived characters */
const BHARATI_POINT_PREFIXED = {
  [dotsToMask([1, 2, 3, 5])]: { type: 'vowel', indep: 'ऋ', matra: 'ृ' },
  [dotsToMask([1, 2, 3])]: { type: 'vowel', indep: 'ऌ', matra: 'ॢ' },
  [dotsToMask([1, 3])]: { type: 'consonant', char: 'क़' },
  [dotsToMask([4, 6])]: { type: 'consonant', char: 'ख़' },
  [dotsToMask([1, 2, 4, 5])]: { type: 'consonant', char: 'ग़' },
  [dotsToMask([1, 2, 4, 5, 6])]: { type: 'consonant', char: 'ढ़' },
  [dotsToMask([3, 5, 6])]: { type: 'consonant', char: 'झ़' },
};

const DEVANAGARI_DIGITS = {
  [dotsToMask([1])]: '१',
  [dotsToMask([1, 2])]: '२',
  [dotsToMask([1, 4])]: '३',
  [dotsToMask([1, 4, 5])]: '४',
  [dotsToMask([1, 5])]: '५',
  [dotsToMask([1, 2, 4])]: '६',
  [dotsToMask([1, 2, 4, 5])]: '७',
  [dotsToMask([1, 2, 5])]: '८',
  [dotsToMask([2, 4])]: '९',
  [dotsToMask([2, 4, 5])]: '०',
};

const BHARATI_PUNCTUATION = {
  [dotsToMask([2, 5, 6])]: '।',
  [dotsToMask([2, 3, 6])]: '?',
  [dotsToMask([2, 3])]: ';',
  [dotsToMask([3, 6])]: '-',
  [dotsToMask([2, 3, 5, 6])]: '(',
};

/**
 * Decode an array of 6-dot bitmasks into Devanagari text (Hindi / Marathi)
 * following Bharati Braille state-machine rules:
 * - Standalone consonant carries inherent 'अ' (e.g. ⠅ = क).
 * - Vowel immediately following a consonant attaches as matra (e.g. ⠅⠊ = कि).
 * - Halant (dot 4 = ⠈) precedes a consonant to suppress inherent 'अ' (e.g. ⠈⠅⠇ = क्ल).
 * - Explicit 'अ' (dot 1) after a consonant breaks matra attachment so a subsequent vowel is standalone (e.g. ⠅⠁⠊ = कइ).
 * - Number sign (⠼ = dots 3456) when followed by digits (1..0) enters number mode;
 *   when inside a Devanagari word not followed by a digit-only token, dots 3456 is 'ण'.
 */
function decodeBharatiBraille(masks, options = {}) {
  const useDevanagariDigits = options.devanagariDigits === true;
  let out = '';
  let prevWasConsonant = false;
  let pendingHalant = false;
  let pendingPoint = false;
  let numMode = false;

  for (let i = 0; i < masks.length; i++) {
    const mask = masks[i] & 0x3f;
    const nextMask = i + 1 < masks.length ? masks[i + 1] & 0x3f : MASK_SPACE;

    if (mask === MASK_SPACE) {
      out += ' ';
      prevWasConsonant = false;
      pendingHalant = false;
      pendingPoint = false;
      numMode = false;
      continue;
    }

    // Disambiguate ⠼ (dots 3456): Number sign vs consonant ण
    // In Bharati Braille, ⠼ at start of a token followed by a-j (1-0) is number sign.
    if (
      mask === MASK_NUMBER &&
      !pendingHalant &&
      !pendingPoint &&
      !prevWasConsonant &&
      (i === 0 || (masks[i - 1] & 0x3f) === MASK_SPACE) &&
      ENGLISH_NUMBERS[nextMask]
    ) {
      numMode = true;
      continue;
    }

    if (numMode) {
      if (ENGLISH_NUMBERS[mask]) {
        out += useDevanagariDigits ? DEVANAGARI_DIGITS[mask] : ENGLISH_NUMBERS[mask];
        continue;
      } else if (mask === dotsToMask([2, 5, 6])) {
        out += '.';
        continue;
      } else {
        numMode = false;
      }
    }

    // Double hyphen ⠤⠤ -> em-dash
    if (mask === dotsToMask([3, 6]) && nextMask === dotsToMask([3, 6])) {
      out += '—';
      i++;
      prevWasConsonant = false;
      continue;
    }

    // Halant prefix (dot 4)
    if (mask === BHARATI_HALANT) {
      pendingHalant = true;
      prevWasConsonant = false;
      continue;
    }

    // Bharati point prefix (dot 5)
    if (mask === BHARATI_POINT) {
      pendingPoint = true;
      continue;
    }

    // Handle point-prefixed character (ऋ, क़, ख़, ग़, ढ़)
    if (pendingPoint) {
      pendingPoint = false;
      const derived = BHARATI_POINT_PREFIXED[mask];
      if (derived) {
        if (derived.type === 'vowel') {
          out += prevWasConsonant ? derived.matra : derived.indep;
          prevWasConsonant = false;
        } else {
          out += derived.char;
          if (pendingHalant) {
            out += '्';
            pendingHalant = false;
            prevWasConsonant = false;
          } else {
            prevWasConsonant = true;
          }
        }
        continue;
      }
    }

    // Codas (Anusvara, Visarga, Chandrabindu, Avagraha/comma)
    if (mask === BHARATI_ANUSVARA) {
      out += 'ं';
      prevWasConsonant = false;
      continue;
    }
    if (mask === BHARATI_VISARGA) {
      out += 'ः';
      prevWasConsonant = false;
      continue;
    }
    if (mask === BHARATI_CHANDRABINDU) {
      out += 'ँ';
      prevWasConsonant = false;
      continue;
    }
    if (mask === BHARATI_AVAGRAHA) {
      // Comma at end of word or space after, otherwise avagraha
      out += nextMask === MASK_SPACE ? ',' : 'ऽ';
      prevWasConsonant = false;
      continue;
    }

    // Vowels
    if (BHARATI_VOWELS[mask]) {
      const v = BHARATI_VOWELS[mask];
      if (prevWasConsonant) {
        // Explicit 'अ' (dot 1) after consonant keeps inherent 'अ' and resets prevWasConsonant
        // so any immediately following vowel becomes independent (e.g. कइ = ⠅⠁⠊)
        out += v.matra;
      } else {
        out += v.indep;
      }
      prevWasConsonant = false;
      pendingHalant = false;
      continue;
    }

    // Consonants
    if (BHARATI_CONSONANTS[mask]) {
      out += BHARATI_CONSONANTS[mask];
      if (pendingHalant) {
        out += '्';
        pendingHalant = false;
        prevWasConsonant = false;
      } else {
        prevWasConsonant = true;
      }
      continue;
    }

    // Punctuation
    if (BHARATI_PUNCTUATION[mask]) {
      out += BHARATI_PUNCTUATION[mask];
      prevWasConsonant = false;
      pendingHalant = false;
      continue;
    }

    out += '?';
    prevWasConsonant = false;
    pendingHalant = false;
  }

  return out.replace(/\s+/g, ' ').trim();
}

/**
 * Encode Devanagari (Hindi / Marathi) text into Bharati Braille bitmasks (for testing & interactive pad).
 */
function encodeBharatiToBraille(text) {
  const masks = [];
  const indepToMask = {};
  const matraToMask = {};
  for (const [m, v] of Object.entries(BHARATI_VOWELS)) {
    indepToMask[v.indep] = Number(m);
    if (v.matra) matraToMask[v.matra] = Number(m);
  }
  const consToMask = {};
  for (const [m, c] of Object.entries(BHARATI_CONSONANTS)) {
    consToMask[c] = Number(m);
  }

  let inNumber = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1] || '';
    const next2 = text[i + 2] || '';

    if (ch === ' ' || ch === '\n' || ch === '\t') {
      masks.push(MASK_SPACE);
      inNumber = false;
      i++;
      continue;
    }

    // Digits (ASCII or Devanagari)
    const devDigits = '०१२३४५६७८९';
    const devIdx = devDigits.indexOf(ch);
    if ((ch >= '0' && ch <= '9') || devIdx !== -1) {
      const digit = devIdx !== -1 ? String(devIdx) : ch;
      if (!inNumber) {
        masks.push(MASK_NUMBER);
        inNumber = true;
      }
      const entry = Object.entries(ENGLISH_NUMBERS).find(([, v]) => v === digit);
      if (entry) masks.push(Number(entry[0]));
      i++;
      continue;
    }
    inNumber = false;

    // Special 3-char conjuncts: क्ष, ज्ञ
    const tri = text.slice(i, i + 3);
    if (tri === 'क्ष' || tri === 'ज्ञ') {
      if (text[i + 3] === '्') {
        masks.push(BHARATI_HALANT);
        masks.push(consToMask[tri]);
        i += 4;
      } else {
        masks.push(consToMask[tri]);
        i += 3;
      }
      continue;
    }

    // Nukta letters (2-char: क+़, ख+़, ग+़, ड+़, ढ+़, फ+़, ज+़)
    const di = ch + next;
    if (di === 'ड़' || di === 'फ़' || di === 'ज़') {
      if (next2 === '्') {
        masks.push(BHARATI_HALANT);
        masks.push(consToMask[di]);
        i += 3;
      } else {
        masks.push(consToMask[di]);
        i += 2;
      }
      continue;
    }
    const pointMap = { 'क़': dotsToMask([1, 3]), 'ख़': dotsToMask([4, 6]), 'ग़': dotsToMask([1, 2, 4, 5]), 'ढ़': dotsToMask([1, 2, 4, 5, 6]) };
    if (pointMap[di] !== undefined) {
      if (next2 === '्') {
        masks.push(BHARATI_HALANT, BHARATI_POINT, pointMap[di]);
        i += 3;
      } else {
        masks.push(BHARATI_POINT, pointMap[di]);
        i += 2;
      }
      continue;
    }

    // Syllabic ऋ / ृ
    if (ch === 'ऋ' || ch === 'ृ') {
      masks.push(BHARATI_POINT, dotsToMask([1, 2, 3, 5]));
      i++;
      continue;
    }

    // Consonants (check if followed by halant '्')
    if (consToMask[ch] !== undefined) {
      if (next === '्') {
        masks.push(BHARATI_HALANT);
        masks.push(consToMask[ch]);
        i += 2;
      } else {
        masks.push(consToMask[ch]);
        i++;
      }
      continue;
    }

    // Matras
    if (matraToMask[ch] !== undefined) {
      masks.push(matraToMask[ch]);
      i++;
      continue;
    }

    // Independent vowels
    if (indepToMask[ch] !== undefined) {
      // If an independent vowel follows a consonant without matra, emit 'अ' separator if needed
      masks.push(indepToMask[ch]);
      i++;
      continue;
    }

    // Codas & punctuation
    if (ch === 'ं') { masks.push(BHARATI_ANUSVARA); i++; continue; }
    if (ch === 'ः') { masks.push(BHARATI_VISARGA); i++; continue; }
    if (ch === 'ँ') { masks.push(BHARATI_CHANDRABINDU); i++; continue; }
    if (ch === 'ऽ') { masks.push(BHARATI_AVAGRAHA); i++; continue; }
    if (ch === '।' || ch === '.') { masks.push(BHARATI_DANDA); i++; continue; }
    if (ch === ',') { masks.push(BHARATI_AVAGRAHA); i++; continue; }
    if (ch === '?') { masks.push(dotsToMask([2, 3, 6])); i++; continue; }
    if (ch === '-') { masks.push(dotsToMask([3, 6])); i++; continue; }

    i++;
  }

  return masks;
}

module.exports = {
  dotsToMask,
  maskToDots,
  maskToUnicode,
  unicodeToMask,
  MASK_SPACE,
  MASK_CAPITAL,
  MASK_NUMBER,
  ENGLISH_LETTERS,
  ENGLISH_NUMBERS,
  ENGLISH_PUNCTUATION,
  BHARATI_VOWELS,
  BHARATI_CONSONANTS,
  BHARATI_HALANT,
  BHARATI_POINT,
  BHARATI_ANUSVARA,
  BHARATI_VISARGA,
  BHARATI_CHANDRABINDU,
  BHARATI_DANDA,
  decodeEnglishBraille,
  encodeEnglishToBraille,
  decodeBharatiBraille,
  encodeBharatiToBraille,
};

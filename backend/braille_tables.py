"""
braille_tables.py
100% Offline Braille Mapping Tables & Encoders/Decoders (Python)

Supports:
  1. English Grade-1 Braille (UEB / Standard 6-dot)
  2. Bharati Braille (Devanagari) for Hindi & Marathi
     Reference: NIEPVD Standard Bharati Braille Codes & Devanagari Braille specification
     (https://en.wikipedia.org/wiki/Devanagari_Braille)
"""

from typing import Dict, List


def dots_to_mask(dots: List[int]) -> int:
    mask = 0
    for d in dots:
        if 1 <= d <= 6:
            mask |= 1 << (d - 1)
    return mask


def mask_to_dots(mask: int) -> List[int]:
    return [i + 1 for i in range(6) if mask & (1 << i)]


def mask_to_unicode(mask: int) -> str:
    return chr(0x2800 + (mask & 0x3F))


def unicode_to_mask(ch: str) -> int:
    code = ord(ch)
    if 0x2800 <= code <= 0x283F:
        return code - 0x2800
    return 0


MASK_SPACE = 0
MASK_CAPITAL = dots_to_mask([6])
MASK_NUMBER = dots_to_mask([3, 4, 5, 6])

# ============================================================================
# 1. ENGLISH GRADE-1 BRAILLE
# ============================================================================
ENGLISH_LETTERS: Dict[int, str] = {
    dots_to_mask([1]): "a",
    dots_to_mask([1, 2]): "b",
    dots_to_mask([1, 4]): "c",
    dots_to_mask([1, 4, 5]): "d",
    dots_to_mask([1, 5]): "e",
    dots_to_mask([1, 2, 4]): "f",
    dots_to_mask([1, 2, 4, 5]): "g",
    dots_to_mask([1, 2, 5]): "h",
    dots_to_mask([2, 4]): "i",
    dots_to_mask([2, 4, 5]): "j",
    dots_to_mask([1, 3]): "k",
    dots_to_mask([1, 2, 3]): "l",
    dots_to_mask([1, 3, 4]): "m",
    dots_to_mask([1, 3, 4, 5]): "n",
    dots_to_mask([1, 3, 5]): "o",
    dots_to_mask([1, 2, 3, 4]): "p",
    dots_to_mask([1, 2, 3, 4, 5]): "q",
    dots_to_mask([1, 2, 3, 5]): "r",
    dots_to_mask([2, 3, 4]): "s",
    dots_to_mask([2, 3, 4, 5]): "t",
    dots_to_mask([1, 3, 6]): "u",
    dots_to_mask([1, 2, 3, 6]): "v",
    dots_to_mask([2, 4, 5, 6]): "w",
    dots_to_mask([1, 3, 4, 6]): "x",
    dots_to_mask([1, 3, 4, 5, 6]): "y",
    dots_to_mask([1, 3, 5, 6]): "z",
}

ENGLISH_NUMBERS: Dict[int, str] = {
    dots_to_mask([1]): "1",
    dots_to_mask([1, 2]): "2",
    dots_to_mask([1, 4]): "3",
    dots_to_mask([1, 4, 5]): "4",
    dots_to_mask([1, 5]): "5",
    dots_to_mask([1, 2, 4]): "6",
    dots_to_mask([1, 2, 4, 5]): "7",
    dots_to_mask([1, 2, 5]): "8",
    dots_to_mask([2, 4]): "9",
    dots_to_mask([2, 4, 5]): "0",
}

ENGLISH_PUNCTUATION: Dict[int, str] = {
    dots_to_mask([2]): ",",
    dots_to_mask([2, 3]): ";",
    dots_to_mask([2, 5]): ":",
    dots_to_mask([2, 5, 6]): ".",
    dots_to_mask([2, 3, 5]): "!",
    dots_to_mask([2, 3, 6]): "?",
    dots_to_mask([3]): "'",
    dots_to_mask([3, 6]): "-",
    dots_to_mask([3, 4]): "/",
    dots_to_mask([2, 3, 5, 6]): "(",
    dots_to_mask([3, 5, 6]): '"',
}

ENGLISH_CHAR_TO_MASK: Dict[str, int] = {v: k for k, v in ENGLISH_LETTERS.items()}
for k, v in ENGLISH_PUNCTUATION.items():
    if v not in ENGLISH_CHAR_TO_MASK:
        ENGLISH_CHAR_TO_MASK[v] = k


def decode_english_braille(masks: List[int]) -> str:
    out: List[str] = []
    cap_next = False
    cap_word = False
    num_mode = False

    for raw_m in masks:
        mask = raw_m & 0x3F
        if mask == MASK_SPACE:
            out.append(" ")
            cap_next = False
            cap_word = False
            num_mode = False
            continue

        if mask == MASK_NUMBER:
            num_mode = True
            cap_next = False
            cap_word = False
            continue

        if mask == MASK_CAPITAL:
            if cap_next:
                cap_word = True
                cap_next = False
            else:
                cap_next = True
            continue

        if num_mode:
            if mask in ENGLISH_NUMBERS:
                out.append(ENGLISH_NUMBERS[mask])
                continue
            elif mask == dots_to_mask([2, 5, 6]):
                out.append(".")
                continue
            elif mask == dots_to_mask([2]):
                out.append(",")
                continue
            else:
                num_mode = False

        if mask in ENGLISH_LETTERS:
            ch = ENGLISH_LETTERS[mask]
            if cap_word or cap_next:
                ch = ch.upper()
                cap_next = False
            out.append(ch)
        elif mask in ENGLISH_PUNCTUATION:
            out.append(ENGLISH_PUNCTUATION[mask])
            cap_word = False
        else:
            out.append("?")
            cap_next = False
            cap_word = False

    return " ".join("".join(out).split())


def encode_english_to_braille(text: str) -> List[int]:
    masks: List[int] = []
    in_number = False
    for ch in text:
        if ch in (" ", "\n", "\t"):
            masks.append(MASK_SPACE)
            in_number = False
            continue
        if "0" <= ch <= "9":
            if not in_number:
                masks.append(MASK_NUMBER)
                in_number = True
            for m, digit in ENGLISH_NUMBERS.items():
                if digit == ch:
                    masks.append(m)
                    break
            continue
        in_number = False
        if "A" <= ch <= "Z":
            masks.append(MASK_CAPITAL)
        lower = ch.lower()
        if lower in ENGLISH_CHAR_TO_MASK:
            masks.append(ENGLISH_CHAR_TO_MASK[lower])
    return masks


# ============================================================================
# 2. BHARATI BRAILLE (DEVANAGARI — HINDI & MARATHI)
# ============================================================================
BHARATI_HALANT = dots_to_mask([4])
BHARATI_POINT = dots_to_mask([5])
BHARATI_VISARGA = dots_to_mask([6])
BHARATI_ANUSVARA = dots_to_mask([5, 6])
BHARATI_CHANDRABINDU = dots_to_mask([3])
BHARATI_AVAGRAHA = dots_to_mask([2])
BHARATI_DANDA = dots_to_mask([2, 5, 6])

BHARATI_VOWELS = {
    dots_to_mask([1]): ("अ", ""),
    dots_to_mask([3, 4, 5]): ("आ", "ा"),
    dots_to_mask([2, 4]): ("इ", "ि"),
    dots_to_mask([3, 5]): ("ई", "ी"),
    dots_to_mask([1, 3, 6]): ("उ", "ु"),
    dots_to_mask([1, 2, 5, 6]): ("ऊ", "ू"),
    dots_to_mask([2, 6]): ("ऎ", "ॆ"),
    dots_to_mask([1, 5]): ("ए", "े"),
    dots_to_mask([3, 4]): ("ऐ", "ै"),
    dots_to_mask([1, 3, 4, 6]): ("ऒ", "ॊ"),
    dots_to_mask([1, 3, 5]): ("ओ", "ो"),
    dots_to_mask([2, 4, 6]): ("औ", "ौ"),
}

BHARATI_CONSONANTS = {
    dots_to_mask([1, 3]): "क",
    dots_to_mask([4, 6]): "ख",
    dots_to_mask([1, 2, 4, 5]): "ग",
    dots_to_mask([1, 2, 6]): "घ",
    dots_to_mask([3, 4, 6]): "ङ",
    dots_to_mask([1, 4]): "च",
    dots_to_mask([1, 6]): "छ",
    dots_to_mask([2, 4, 5]): "ज",
    dots_to_mask([3, 5, 6]): "झ",
    dots_to_mask([2, 5]): "ञ",
    dots_to_mask([2, 3, 4, 5, 6]): "ट",
    dots_to_mask([2, 4, 5, 6]): "ठ",
    dots_to_mask([1, 2, 4, 6]): "ड",
    dots_to_mask([1, 2, 3, 4, 5, 6]): "ढ",
    dots_to_mask([3, 4, 5, 6]): "ण",
    dots_to_mask([2, 3, 4, 5]): "त",
    dots_to_mask([1, 4, 5, 6]): "थ",
    dots_to_mask([1, 4, 5]): "द",
    dots_to_mask([2, 3, 4, 6]): "ध",
    dots_to_mask([1, 3, 4, 5]): "न",
    dots_to_mask([1, 2, 3, 4]): "प",
    dots_to_mask([2, 3, 5]): "फ",
    dots_to_mask([1, 2]): "ब",
    dots_to_mask([4, 5]): "भ",
    dots_to_mask([1, 3, 4]): "म",
    dots_to_mask([1, 3, 4, 5, 6]): "य",
    dots_to_mask([1, 2, 3, 5]): "र",
    dots_to_mask([1, 2, 3]): "ल",
    dots_to_mask([1, 2, 3, 6]): "व",
    dots_to_mask([1, 4, 6]): "श",
    dots_to_mask([1, 2, 3, 4, 6]): "ष",
    dots_to_mask([2, 3, 4]): "स",
    dots_to_mask([1, 2, 5]): "ह",
    dots_to_mask([4, 5, 6]): "ळ",
    dots_to_mask([1, 2, 3, 4, 5]): "क्ष",
    dots_to_mask([1, 5, 6]): "ज्ञ",
    dots_to_mask([1, 2, 4, 5, 6]): "ड़",
    dots_to_mask([1, 2, 4]): "फ़",
    dots_to_mask([1, 3, 5, 6]): "ज़",
}

BHARATI_POINT_PREFIXED = {
    dots_to_mask([1, 2, 3, 5]): ("vowel", "ऋ", "ृ"),
    dots_to_mask([1, 2, 3]): ("vowel", "ऌ", "ॢ"),
    dots_to_mask([1, 3]): ("consonant", "क़", ""),
    dots_to_mask([4, 6]): ("consonant", "ख़", ""),
    dots_to_mask([1, 2, 4, 5]): ("consonant", "ग़", ""),
    dots_to_mask([1, 2, 4, 5, 6]): ("consonant", "ढ़", ""),
    dots_to_mask([3, 5, 6]): ("consonant", "झ़", ""),
}

DEVANAGARI_DIGITS = {
    dots_to_mask([1]): "१",
    dots_to_mask([1, 2]): "२",
    dots_to_mask([1, 4]): "३",
    dots_to_mask([1, 4, 5]): "४",
    dots_to_mask([1, 5]): "५",
    dots_to_mask([1, 2, 4]): "६",
    dots_to_mask([1, 2, 4, 5]): "७",
    dots_to_mask([1, 2, 5]): "८",
    dots_to_mask([2, 4]): "९",
    dots_to_mask([2, 4, 5]): "०",
}

BHARATI_PUNCTUATION = {
    dots_to_mask([2, 5, 6]): "।",
    dots_to_mask([2, 3, 6]): "?",
    dots_to_mask([2, 3]): ";",
    dots_to_mask([3, 6]): "-",
    dots_to_mask([2, 3, 5, 6]): "(",
}


def decode_bharati_braille(masks: List[int], devanagari_digits: bool = False) -> str:
    out: List[str] = []
    prev_was_consonant = False
    pending_halant = False
    pending_point = False
    num_mode = False

    n = len(masks)
    i = 0
    while i < n:
        mask = masks[i] & 0x3F
        next_mask = (masks[i + 1] & 0x3F) if i + 1 < n else MASK_SPACE

        if mask == MASK_SPACE:
            out.append(" ")
            prev_was_consonant = False
            pending_halant = False
            pending_point = False
            num_mode = False
            i += 1
            continue

        if (
            mask == MASK_NUMBER
            and not pending_halant
            and not pending_point
            and not prev_was_consonant
            and (i == 0 or (masks[i - 1] & 0x3F) == MASK_SPACE)
            and next_mask in ENGLISH_NUMBERS
        ):
            num_mode = True
            i += 1
            continue

        if num_mode:
            if mask in ENGLISH_NUMBERS:
                out.append(DEVANAGARI_DIGITS[mask] if devanagari_digits else ENGLISH_NUMBERS[mask])
                i += 1
                continue
            elif mask == dots_to_mask([2, 5, 6]):
                out.append(".")
                i += 1
                continue
            else:
                num_mode = False

        if mask == dots_to_mask([3, 6]) and next_mask == dots_to_mask([3, 6]):
            out.append("—")
            i += 2
            prev_was_consonant = False
            continue

        if mask == BHARATI_HALANT:
            pending_halant = True
            prev_was_consonant = False
            i += 1
            continue

        if mask == BHARATI_POINT:
            pending_point = True
            i += 1
            continue

        if pending_point:
            pending_point = False
            if mask in BHARATI_POINT_PREFIXED:
                kind, primary, matra = BHARATI_POINT_PREFIXED[mask]
                if kind == "vowel":
                    out.append(matra if prev_was_consonant else primary)
                    prev_was_consonant = False
                else:
                    out.append(primary)
                    if pending_halant:
                        out.append("्")
                        pending_halant = False
                        prev_was_consonant = False
                    else:
                        prev_was_consonant = True
                i += 1
                continue

        if mask == BHARATI_ANUSVARA:
            out.append("ं")
            prev_was_consonant = False
            i += 1
            continue
        if mask == BHARATI_VISARGA:
            out.append("ः")
            prev_was_consonant = False
            i += 1
            continue
        if mask == BHARATI_CHANDRABINDU:
            out.append("ँ")
            prev_was_consonant = False
            i += 1
            continue
        if mask == BHARATI_AVAGRAHA:
            out.append("," if next_mask == MASK_SPACE else "ऽ")
            prev_was_consonant = False
            i += 1
            continue

        if mask in BHARATI_VOWELS:
            indep, matra = BHARATI_VOWELS[mask]
            out.append(matra if prev_was_consonant else indep)
            prev_was_consonant = False
            pending_halant = False
            i += 1
            continue

        if mask in BHARATI_CONSONANTS:
            out.append(BHARATI_CONSONANTS[mask])
            if pending_halant:
                out.append("्")
                pending_halant = False
                prev_was_consonant = False
            else:
                prev_was_consonant = True
            i += 1
            continue

        if mask in BHARATI_PUNCTUATION:
            out.append(BHARATI_PUNCTUATION[mask])
            prev_was_consonant = False
            pending_halant = False
            i += 1
            continue

        out.append("?")
        prev_was_consonant = False
        pending_halant = False
        i += 1

    return " ".join("".join(out).split())


def encode_bharati_to_braille(text: str) -> List[int]:
    masks: List[int] = []
    indep_to_mask = {v[0]: m for m, v in BHARATI_VOWELS.items()}
    matra_to_mask = {v[1]: m for m, v in BHARATI_VOWELS.items() if v[1]}
    cons_to_mask = {c: m for m, c in BHARATI_CONSONANTS.items()}

    in_number = False
    i = 0
    n = len(text)
    dev_digits = "०१२३४५६७८९"

    while i < n:
        ch = text[i]
        nxt = text[i + 1] if i + 1 < n else ""
        nxt2 = text[i + 2] if i + 2 < n else ""

        if ch in (" ", "\n", "\t"):
            masks.append(MASK_SPACE)
            in_number = False
            i += 1
            continue

        dev_idx = dev_digits.find(ch)
        if ("0" <= ch <= "9") or dev_idx != -1:
            digit = str(dev_idx) if dev_idx != -1 else ch
            if not in_number:
                masks.append(MASK_NUMBER)
                in_number = True
            for m, d in ENGLISH_NUMBERS.items():
                if d == digit:
                    masks.append(m)
                    break
            i += 1
            continue
        in_number = False

        tri = text[i : i + 3]
        if tri in ("क्ष", "ज्ञ"):
            if i + 3 < n and text[i + 3] == "्":
                masks.extend([BHARATI_HALANT, cons_to_mask[tri]])
                i += 4
            else:
                masks.append(cons_to_mask[tri])
                i += 3
            continue

        di = ch + nxt
        if di in ("ड़", "फ़", "ज़"):
            if nxt2 == "्":
                masks.extend([BHARATI_HALANT, cons_to_mask[di]])
                i += 3
            else:
                masks.append(cons_to_mask[di])
                i += 2
            continue

        point_map = {
            "क़": dots_to_mask([1, 3]),
            "ख़": dots_to_mask([4, 6]),
            "ग़": dots_to_mask([1, 2, 4, 5]),
            "ढ़": dots_to_mask([1, 2, 4, 5, 6]),
        }
        if di in point_map:
            if nxt2 == "्":
                masks.extend([BHARATI_HALANT, BHARATI_POINT, point_map[di]])
                i += 3
            else:
                masks.extend([BHARATI_POINT, point_map[di]])
                i += 2
            continue

        if ch in ("ऋ", "ृ"):
            masks.extend([BHARATI_POINT, dots_to_mask([1, 2, 3, 5])])
            i += 1
            continue

        if ch in cons_to_mask:
            if nxt == "्":
                masks.extend([BHARATI_HALANT, cons_to_mask[ch]])
                i += 2
            else:
                masks.append(cons_to_mask[ch])
                i += 1
            continue

        if ch in matra_to_mask:
            masks.append(matra_to_mask[ch])
            i += 1
            continue

        if ch in indep_to_mask:
            masks.append(indep_to_mask[ch])
            i += 1
            continue

        if ch == "ं":
            masks.append(BHARATI_ANUSVARA)
        elif ch == "ः":
            masks.append(BHARATI_VISARGA)
        elif ch == "ँ":
            masks.append(BHARATI_CHANDRABINDU)
        elif ch == "ऽ" or ch == ",":
            masks.append(BHARATI_AVAGRAHA)
        elif ch in ("।", "."):
            masks.append(BHARATI_DANDA)
        elif ch == "?":
            masks.append(dots_to_mask([2, 3, 6]))
        elif ch == "-":
            masks.append(dots_to_mask([3, 6]))
        i += 1

    return masks

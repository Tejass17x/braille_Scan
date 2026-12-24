"""
language_verifier.py
Step-1 Braille Validity & Script/Language Auto-Verifier (Python)
Verifies 2x3 grid validity and detects English Grade-1 vs Hindi Bharati vs Marathi Bharati.
"""

import re
from typing import Any, Dict, List

from braille_tables import (
    BHARATI_ANUSVARA,
    BHARATI_HALANT,
    BHARATI_POINT,
    MASK_CAPITAL,
    MASK_SPACE,
    decode_bharati_braille,
    decode_english_braille,
    dots_to_mask,
)

BHARATI_STRONG_MASKS = {
    BHARATI_HALANT,
    BHARATI_ANUSVARA,
    BHARATI_POINT,
    dots_to_mask([3, 4, 5]),
    dots_to_mask([3, 5]),
    dots_to_mask([1, 2, 5, 6]),
    dots_to_mask([2, 4, 6]),
    dots_to_mask([4, 6]),
    dots_to_mask([1, 2, 6]),
    dots_to_mask([1, 6]),
    dots_to_mask([2, 3, 4, 5, 6]),
    dots_to_mask([1, 2, 4, 6]),
    dots_to_mask([1, 2, 3, 4, 5, 6]),
    dots_to_mask([1, 4, 5, 6]),
    dots_to_mask([2, 3, 4, 6]),
    dots_to_mask([4, 5]),
    dots_to_mask([1, 4, 6]),
    dots_to_mask([1, 2, 3, 4, 6]),
    dots_to_mask([4, 5, 6]),
    dots_to_mask([1, 5, 6]),
    dots_to_mask([1, 2, 4, 5, 6]),
}

MARATHI_LLA_MASK = dots_to_mask([4, 5, 6])

ENGLISH_COMMON_WORDS = {
    "the", "and", "for", "you", "are", "with", "this", "that", "from", "have",
    "hello", "world", "good", "morning", "evening", "night", "thank", "thanks",
    "please", "help", "water", "food", "medicine", "hospital", "doctor", "school",
    "station", "bus", "train", "home", "house", "room", "door", "open", "close",
    "exit", "enter", "toilet", "washroom", "floor", "lift", "elevator", "push", "pull",
    "stop", "go", "left", "right", "up", "down", "yes", "no", "name", "my", "is",
    "i", "am", "we", "in", "on", "at", "to", "of", "a", "an", "it", "be", "do",
    "not", "can", "will", "how", "what", "where", "when", "who", "why", "today",
    "tomorrow", "day", "time", "number", "phone", "call", "money", "price", "rupees",
    "welcome", "sorry", "excuse", "me", "friend", "family", "mother", "father",
    "book", "read", "write", "braille", "scanner", "offline", "india", "pune", "mumbai",
    "tablet", "dose", "take", "after", "before", "meal", "daily", "twice", "once",
    "danger", "caution", "warning", "emergency", "police", "fire", "ambulance",
}

HINDI_MARKERS = {
    "है", "हैं", "हूँ", "था", "थी", "थे", "नहीं", "और", "या", "लेकिन", "कि",
    "में", "पर", "से", "को", "का", "की", "के", "ने", "लिए", "साथ",
    "मैं", "हम", "तुम", "आप", "यह", "वह", "मेरा", "मेरी", "मेरे", "आपका", "आपकी",
    "नमस्ते", "नमस्कार", "धन्यवाद", "कृपया", "माफ़", "हाँ", "ठीक",
    "पानी", "खाना", "दवा", "दवाई", "अस्पताल", "डॉक्टर", "स्कूल", "घर", "कमरा",
    "दरवाज़ा", "बाहर", "अंदर", "रुकिए", "आगे", "पीछे", "बाएँ", "दाएँ", "मदद",
    "नाम", "क्या", "कहाँ", "कब", "कौन", "कैसे", "आज", "कल", "सुबह", "शाम", "रात",
    "शुभ", "प्रभात", "रात्रि", "स्वागत", "भारत", "हिंदी", "हिन्दी", "ब्रेल", "लिपि",
    "अनुच्छेद", "अधिकारों",
}

MARATHI_MARKERS = {
    "आहे", "आहेत", "नाही", "नाहीत", "होता", "होती", "होते", "आणि", "किंवा", "पण", "परंतु",
    "मध्ये", "वर", "पासून", "ला", "चा", "ची", "चे", "च्या", "ने", "साठी", "सोबत",
    "मी", "आम्ही", "तू", "तुम्ही", "तो", "ती", "ते", "हा", "ही", "हे",
    "माझा", "माझी", "माझे", "तुमचा", "तुमची", "तुमचे", "आपला", "आपली", "आपले",
    "नमस्कार", "धन्यवाद", "कृपया", "माफ", "होय", "बरे", "छान",
    "पाणी", "जेवण", "औषध", "रुग्णालय", "दवाखाना", "डॉक्टर", "शाळा", "घर", "खोली",
    "दरवाजा", "बाहेर", "आत", "थांबा", "पुढे", "मागे", "डावीकडे", "उजवीकडे", "मदत",
    "नाव", "काय", "कुठे", "केव्हा", "कोण", "कसे", "आज", "उद्या", "सकाळ", "संध्याकाळ", "रात्र",
    "शुभ", "स्वागत", "भारत", "मराठी", "पुणे", "मुंबई", "ब्रेल", "लिपी",
    "मला", "तुला", "त्याला", "तिला", "येथे", "तिथे", "करा", "घ्या", "द्या",
}


def verify_and_detect_language(
    masks: List[int], grid_quality: float = 1.0, language_hint: str = "auto"
) -> Dict[str, Any]:
    non_space = [m for m in masks if (m & 0x3F) != MASK_SPACE]

    if not non_space:
        return {
            "isValidBraille": False,
            "detectedLanguage": None,
            "detectedScript": "Not Detected",
            "confidence": 0,
            "decodedSourceText": "",
            "verificationReasons": ["No Braille dots were detected in the cropped area."],
            "suggestion": "Crop tightly around the Braille lines, keep camera parallel, and turn on Torch.",
        }

    if grid_quality < 0.45 and len(non_space) < 3:
        return {
            "isValidBraille": False,
            "detectedLanguage": None,
            "detectedScript": "Invalid / Unclear Pattern",
            "confidence": round(grid_quality * 100),
            "decodedSourceText": "",
            "verificationReasons": ["Detected dots do not align to a valid 2x3 Braille cell grid."],
            "suggestion": "Keep phone parallel to the paper and crop out background clutter.",
        }

    english_decoded = decode_english_braille(masks)
    bharati_decoded = decode_bharati_braille(masks)

    if language_hint in ("english", "hindi", "marathi"):
        is_en = language_hint == "english"
        script_name = (
            "English Grade-1 Braille"
            if is_en
            else ("Bharati Braille (Marathi)" if language_hint == "marathi" else "Bharati Braille (Hindi)")
        )
        return {
            "isValidBraille": True,
            "detectedLanguage": language_hint,
            "detectedScript": script_name,
            "confidence": min(99, round(grid_quality * 95 + 4)),
            "decodedSourceText": english_decoded if is_en else bharati_decoded,
            "candidates": {"english": english_decoded, "bharati": bharati_decoded},
            "verificationReasons": [f"Verified valid {len(non_space)}-cell Braille grid (source: {language_hint})."],
        }

    english_score = 0.0
    bharati_score = 0.0
    reasons: List[str] = []

    bharati_only_count = 0
    has_marathi_lla = False
    has_en_cap = False

    for idx, raw_m in enumerate(masks):
        m = raw_m & 0x3F
        if m == MASK_SPACE:
            continue
        if m in BHARATI_STRONG_MASKS:
            bharati_only_count += 1
        if m == MARATHI_LLA_MASK:
            has_marathi_lla = True
        if m == MASK_CAPITAL and (idx == 0 or (masks[idx - 1] & 0x3F) == MASK_SPACE) and idx + 1 < len(masks):
            has_en_cap = True

    en_unknown = english_decoded.count("?")
    bh_unknown = bharati_decoded.count("?")

    bharati_score += bharati_only_count * 4.5
    english_score -= en_unknown * 5.0
    bharati_score -= bh_unknown * 5.0
    if has_en_cap and bharati_only_count == 0:
        english_score += 5.0

    en_words = [w for w in re.sub(r"[^a-z0-9\s]", "", english_decoded.lower()).split() if w]
    en_hits = 0
    for w in en_words:
        if w in ENGLISH_COMMON_WORDS:
            en_hits += 1
            english_score += 6.5
        elif w.isalpha() and any(v in w for v in "aeiouy") and len(w) >= 2:
            english_score += 1.2

    dev_words = [w for w in re.sub(r"[।,?!—\-()]", "", bharati_decoded).split() if w]
    hi_hits = 0.0
    mr_hits = 0.0
    for w in dev_words:
        if w in HINDI_MARKERS:
            hi_hits += 1
            bharati_score += 6.5
        if w in MARATHI_MARKERS:
            mr_hits += 1
            bharati_score += 6.5
        if "ळ" in w:
            mr_hits += 2
            bharati_score += 5.0
        if re.search(r"(आहे|नाही|मध्ये|साठी|मुळे|कडे|पासून|पर्यंत)$", w):
            mr_hits += 1.5
            bharati_score += 3.0
        if re.search(r"(हैं|नहीं|चाहिए|चाहिये|अनुसार|द्वारा|क्योंकि)$", w):
            hi_hits += 1.5
            bharati_score += 3.0

    if bharati_score > english_score:
        decoded_source = bharati_decoded
        if has_marathi_lla or mr_hits > hi_hits:
            detected_lang = "marathi"
            detected_script = "Bharati Braille (Marathi)"
            reasons.append(
                "Detected Marathi-specific Bharati Braille character ळ (dots 4-5-6)."
                if has_marathi_lla
                else f"Matched {round(mr_hits)} Marathi linguistic markers in Bharati Braille."
            )
        else:
            detected_lang = "hindi"
            detected_script = "Bharati Braille (Hindi)"
            reasons.append(
                f"Detected {bharati_only_count} Bharati Braille Devanagari cell signatures."
                if bharati_only_count > 0
                else f"Matched {round(hi_hits)} Hindi linguistic markers in Bharati Braille."
            )
    else:
        detected_lang = "english"
        detected_script = "English Grade-1 Braille"
        decoded_source = english_decoded
        reasons.append(
            f"Verified English Grade-1 Braille ({en_hits} English dictionary word matches)."
            if en_hits > 0
            else "Verified standard English Grade-1 6-dot Braille patterns."
        )

    margin = abs(bharati_score - english_score)
    lang_conf = min(0.99, 0.72 + min(0.27, margin / 25.0))
    combined = round((grid_quality * 0.45 + lang_conf * 0.55) * 100)

    return {
        "isValidBraille": True,
        "detectedLanguage": detected_lang,
        "detectedScript": detected_script,
        "confidence": max(55, min(99, combined)),
        "decodedSourceText": decoded_source,
        "candidates": {"english": english_decoded, "bharati": bharati_decoded},
        "verificationReasons": reasons,
    }

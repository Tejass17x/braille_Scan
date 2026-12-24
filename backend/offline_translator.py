"""
offline_translator.py
100% Offline Trilingual Translation Engine (English <-> Hindi <-> Marathi)
"""

import re
from typing import Dict

PHRASEBOOK = [
    {"en": "good morning", "hi": "शुभ प्रभात", "mr": "शुभ सकाळ"},
    {"en": "good afternoon", "hi": "शुभ दोपहर", "mr": "शुभ दुपार"},
    {"en": "good evening", "hi": "शुभ संध्या", "mr": "शुभ संध्याकाळ"},
    {"en": "good night", "hi": "शुभ रात्रि", "mr": "शुभ रात्री"},
    {"en": "thank you", "hi": "धन्यवाद", "mr": "धन्यवाद"},
    {"en": "thank you very much", "hi": "बहुत बहुत धन्यवाद", "mr": "खूप खूप धन्यवाद"},
    {"en": "how are you", "hi": "आप कैसे हैं", "mr": "तुम्ही कसे आहात"},
    {"en": "i am fine", "hi": "मैं ठीक हूँ", "mr": "मी ठीक आहे"},
    {"en": "please help me", "hi": "कृपया मेरी मदद करें", "mr": "कृपया मला मदत करा"},
    {"en": "excuse me", "hi": "माफ़ कीजिए", "mr": "माफ करा"},
    {"en": "i am sorry", "hi": "मुझे माफ़ करें", "mr": "मला माफ करा"},
    {"en": "what is your name", "hi": "आपका नाम क्या है", "mr": "तुमचे नाव काय आहे"},
    {"en": "welcome to india", "hi": "भारत में आपका स्वागत है", "mr": "भारतात तुमचे स्वागत आहे"},
    {"en": "take after meal", "hi": "भोजन के बाद लें", "mr": "जेवणानंतर घ्या"},
    {"en": "take before meal", "hi": "भोजन से पहले लें", "mr": "जेवणापूर्वी घ्या"},
    {"en": "twice a day", "hi": "दिन में दो बार", "mr": "दिवसातून दोनदा"},
    {"en": "once a day", "hi": "दिन में एक बार", "mr": "दिवसातून एकदा"},
    {"en": "emergency exit", "hi": "आपातकालीन निकास", "mr": "आपत्कालीन मार्ग"},
    {"en": "drinking water", "hi": "पीने का पानी", "mr": "पिण्याचे पाणी"},
    {"en": "bus stop", "hi": "बस स्टॉप", "mr": "बस थांबा"},
    {"en": "railway station", "hi": "रेलवे स्टेशन", "mr": "रेल्वे स्थानक"},
    {"en": "open the door", "hi": "दरवाज़ा खोलें", "mr": "दरवाजा उघडा"},
    {"en": "close the door", "hi": "दरवाज़ा बंद करें", "mr": "दरवाजा बंद करा"},
    {"en": "hello world", "hi": "नमस्ते दुनिया", "mr": "नमस्कार जग"},
]

TRILINGUAL_WORDS = [
    ("hello", "नमस्ते", "नमस्कार"),
    ("welcome", "स्वागत", "स्वागत"),
    ("thanks", "धन्यवाद", "धन्यवाद"),
    ("please", "कृपया", "कृपया"),
    ("sorry", "माफ़", "माफ"),
    ("yes", "हाँ", "होय"),
    ("no", "नहीं", "नाही"),
    ("good", "अच्छा", "चांगले"),
    ("i", "मैं", "मी"),
    ("we", "हम", "आम्ही"),
    ("you", "आप", "तुम्ही"),
    ("my", "मेरा", "माझा"),
    ("your", "आपका", "तुमचा"),
    ("is", "है", "आहे"),
    ("am", "हूँ", "आहे"),
    ("are", "हैं", "आहेत"),
    ("and", "और", "आणि"),
    ("in", "में", "मध्ये"),
    ("on", "पर", "वर"),
    ("for", "के लिए", "साठी"),
    ("with", "के साथ", "सोबत"),
    ("from", "से", "पासून"),
    ("to", "को", "ला"),
    ("of", "का", "चा"),
    ("medicine", "दवा", "औषध"),
    ("tablet", "गोली", "गोळी"),
    ("doctor", "डॉक्टर", "डॉक्टर"),
    ("hospital", "अस्पताल", "रुग्णालय"),
    ("morning", "सुबह", "सकाळ"),
    ("evening", "शाम", "संध्याकाळ"),
    ("night", "रात", "रात्र"),
    ("before", "पहले", "पूर्वी"),
    ("after", "बाद", "नंतर"),
    ("meal", "भोजन", "जेवण"),
    ("food", "खाना", "अन्न"),
    ("water", "पानी", "पाणी"),
    ("exit", "निकास", "बाहेर"),
    ("enter", "प्रवेश", "प्रवेश"),
    ("open", "खुला", "उघडा"),
    ("close", "बंद", "बंद"),
    ("stop", "रुकें", "थांबा"),
    ("left", "बाएँ", "डावीकडे"),
    ("right", "दाएँ", "उजवीकडे"),
    ("up", "ऊपर", "वर"),
    ("down", "नीचे", "खाली"),
    ("floor", "मंज़िल", "मजला"),
    ("toilet", "शौचालय", "शौचालय"),
    ("room", "कमरा", "खोली"),
    ("door", "दरवाज़ा", "दरवाजा"),
    ("school", "स्कूल", "शाळा"),
    ("station", "स्टेशन", "स्थानक"),
    ("home", "घर", "घर"),
    ("danger", "खतरा", "धोका"),
    ("warning", "चेतावनी", "इशारा"),
    ("emergency", "आपातकाल", "आपत्कालीन"),
    ("help", "मदद", "मदत"),
    ("name", "नाम", "नाव"),
    ("number", "नंबर", "क्रमांक"),
    ("money", "पैसा", "पैसे"),
    ("book", "किताब", "पुस्तक"),
    ("read", "पढ़ें", "वाचा"),
    ("write", "लिखें", "लिहा"),
    ("braille", "ब्रेल", "ब्रेल"),
    ("india", "भारत", "भारत"),
    ("pune", "पुणे", "पुणे"),
    ("mumbai", "मुंबई", "मुंबई"),
    ("today", "आज", "आज"),
    ("tomorrow", "कल", "उद्या"),
    ("friend", "दोस्त", "मित्र"),
    ("take", "लें", "घ्या"),
    ("give", "दें", "द्या"),
]

DICT_MAPS: Dict[str, Dict[str, str]] = {
    "english->hindi": {},
    "english->marathi": {},
    "hindi->english": {},
    "hindi->marathi": {},
    "marathi->english": {},
    "marathi->hindi": {},
}

for en, hi, mr in TRILINGUAL_WORDS:
    DICT_MAPS["english->hindi"].setdefault(en, hi)
    DICT_MAPS["english->marathi"].setdefault(en, mr)
    DICT_MAPS["hindi->english"].setdefault(hi, en)
    DICT_MAPS["hindi->marathi"].setdefault(hi, mr)
    DICT_MAPS["marathi->english"].setdefault(mr, en)
    DICT_MAPS["marathi->hindi"].setdefault(mr, hi)

DEV_TO_LATIN = {
    "अ": "a", "आ": "aa", "इ": "i", "ई": "ee", "उ": "u", "ऊ": "oo", "ऋ": "ri",
    "ए": "e", "ऐ": "ai", "ओ": "o", "औ": "au",
    "ा": "a", "ि": "i", "ी": "ee", "ु": "u", "ू": "oo", "ृ": "ri",
    "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ं": "n", "ँ": "n", "ः": "h", "्": "",
    "क": "k", "ख": "kh", "ग": "g", "घ": "gh", "ङ": "ng",
    "च": "ch", "छ": "chh", "ज": "j", "झ": "jh", "ञ": "ny",
    "ट": "t", "ठ": "th", "ड": "d", "ढ": "dh", "ण": "n",
    "त": "t", "थ": "th", "द": "d", "ध": "dh", "न": "n",
    "प": "p", "फ": "ph", "ब": "b", "भ": "bh", "म": "m",
    "य": "y", "र": "r", "ल": "l", "व": "v", "श": "sh", "ष": "sh", "स": "s", "ह": "h",
    "ळ": "l", "ड़": "d", "ढ़": "dh", "फ़": "f", "ज़": "z",
    "०": "0", "१": "1", "२": "2", "३": "3", "४": "4", "५": "5", "६": "6", "७": "7", "८": "8", "९": "9",
    "।": ".",
}

SPEECH_LOCALES = {"english": "en-IN", "hindi": "hi-IN", "marathi": "mr-IN"}


def transliterate_devanagari(word: str) -> str:
    out = []
    for i, ch in enumerate(word):
        nxt = word[i + 1] if i + 1 < len(word) else ""
        if ch in DEV_TO_LATIN:
            out.append(DEV_TO_LATIN[ch])
            if re.match(r"[क-हळ]", ch) and nxt and not re.match(r"[ा-ौ्\s.,?!।]", nxt):
                out.append("a")
        else:
            out.append(ch)
    return "".join(out)


def translate_offline(text: str, source_lang: str, target_lang: str) -> Dict[str, object]:
    cleaned = (text or "").strip()
    if not cleaned:
        return {"translatedText": "", "method": "empty", "coverage": 1.0}

    if source_lang == target_lang:
        return {"translatedText": cleaned, "method": "direct-native-decode", "coverage": 1.0}

    src_key = {"english": "en", "hindi": "hi", "marathi": "mr"}[source_lang]
    tgt_key = {"english": "en", "hindi": "hi", "marathi": "mr"}[target_lang]

    norm_in = re.sub(r"[.।?!]+$", "", cleaned.lower()).strip()
    for phrase in PHRASEBOOK:
        if phrase[src_key].lower() == norm_in:
            return {"translatedText": phrase[tgt_key], "method": "offline-phrasebook", "coverage": 1.0}

    dict_map = DICT_MAPS.get(f"{source_lang}->{target_lang}", {})
    tokens = [t for t in re.split(r"(\s+|[.,?!;।—]+)", cleaned) if t]

    word_count = 0
    translated_count = 0
    out_tokens = []

    for tok in tokens:
        if tok.isspace():
            out_tokens.append(tok)
        elif re.match(r"^[.,?!;।—]+$", tok):
            if tok == "." and target_lang != "english":
                out_tokens.append("।")
            elif tok == "।" and target_lang == "english":
                out_tokens.append(".")
            else:
                out_tokens.append(tok)
        elif re.match(r"^[0-9०-९]+$", tok):
            out_tokens.append(tok)
        else:
            word_count += 1
            key = tok.lower() if source_lang == "english" else tok
            if key in dict_map:
                translated_count += 1
                out_tokens.append(dict_map[key])
            elif target_lang == "english" and source_lang != "english":
                out_tokens.append(transliterate_devanagari(tok))
            else:
                out_tokens.append(tok)

    result = re.sub(r"\s+", " ", "".join(out_tokens)).strip()
    coverage = round(translated_count / word_count, 2) if word_count else 1.0
    return {
        "translatedText": result,
        "method": "offline-dictionary" if coverage == 1.0 else "offline-dictionary+transliteration",
        "coverage": coverage,
    }

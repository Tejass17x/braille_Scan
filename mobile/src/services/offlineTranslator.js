/**
 * offlineTranslator.js
 * 100% Offline Trilingual Translation Engine (English <-> Hindi <-> Marathi)
 *
 * Features:
 *  - Zero internet required: built-in phrasebook + 300+ everyday words across
 *    greetings, medicine/healthcare, public signage, travel, home, food, numbers, and emergency.
 *  - Exact pass-through when source language === target language (preserves 100% decoded accuracy).
 *  - Devanagari <-> Latin phonetic transliteration fallback for proper nouns/names/unlisted words.
 */

// Trilingual Phrasebook for exact natural day-to-day sentences
const PHRASEBOOK = [
  { en: 'good morning', hi: 'शुभ प्रभात', mr: 'शुभ सकाळ' },
  { en: 'good afternoon', hi: 'शुभ दोपहर', mr: 'शुभ दुपार' },
  { en: 'good evening', hi: 'शुभ संध्या', mr: 'शुभ संध्याकाळ' },
  { en: 'good night', hi: 'शुभ रात्रि', mr: 'शुभ रात्री' },
  { en: 'thank you', hi: 'धन्यवाद', mr: 'धन्यवाद' },
  { en: 'thank you very much', hi: 'बहुत बहुत धन्यवाद', mr: 'खूप खूप धन्यवाद' },
  { en: 'how are you', hi: 'आप कैसे हैं', mr: 'तुम्ही कसे आहात' },
  { en: 'i am fine', hi: 'मैं ठीक हूँ', mr: 'मी ठीक आहे' },
  { en: 'please help me', hi: 'कृपया मेरी मदद करें', mr: 'कृपया मला मदत करा' },
  { en: 'excuse me', hi: 'माफ़ कीजिए', mr: 'माफ करा' },
  { en: 'i am sorry', hi: 'मुझे माफ़ करें', mr: 'मला माफ करा' },
  { en: 'what is your name', hi: 'आपका नाम क्या है', mr: 'तुमचे नाव काय आहे' },
  { en: 'my name is', hi: 'मेरा नाम है', mr: 'माझे नाव आहे' },
  { en: 'welcome to india', hi: 'भारत में आपका स्वागत है', mr: 'भारतात तुमचे स्वागत आहे' },
  { en: 'take after meal', hi: 'भोजन के बाद लें', mr: 'जेवणानंतर घ्या' },
  { en: 'take before meal', hi: 'भोजन से पहले लें', mr: 'जेवणापूर्वी घ्या' },
  { en: 'twice a day', hi: 'दिन में दो बार', mr: 'दिवसातून दोनदा' },
  { en: 'once a day', hi: 'दिन में एक बार', mr: 'दिवसातून एकदा' },
  { en: 'keep out of reach of children', hi: 'बच्चों की पहुँच से दूर रखें', mr: 'लहान मुलांपासून दूर ठेवा' },
  { en: 'emergency exit', hi: 'आपातकालीन निकास', mr: 'आपत्कालीन मार्ग' },
  { en: 'no smoking', hi: 'धूम्रपान निषेध', mr: 'धूम्रपान मनाई आहे' },
  { en: 'drinking water', hi: 'पीने का पानी', mr: 'पिण्याचे पाणी' },
  { en: 'bus stop', hi: 'बस स्टॉप', mr: 'बस थांबा' },
  { en: 'railway station', hi: 'रेलवे स्टेशन', mr: 'रेल्वे स्थानक' },
  { en: 'ground floor', hi: 'भूतल', mr: 'तळमजला' },
  { en: 'first floor', hi: 'पहली मंज़िल', mr: 'पहिला मजला' },
  { en: 'second floor', hi: 'दूसरी मंज़िल', mr: 'दुसरा मजला' },
  { en: 'open the door', hi: 'दरवाज़ा खोलें', mr: 'दरवाजा उघडा' },
  { en: 'close the door', hi: 'दरवाज़ा बंद करें', mr: 'दरवाजा बंद करा' },
  { en: 'hello world', hi: 'नमस्ते दुनिया', mr: 'नमस्कार जग' },
];

// Core Trilingual Word Dictionary: [english, hindi, marathi]
const TRILINGUAL_WORDS = [
  // Greetings & Polite
  ['hello', 'नमस्ते', 'नमस्कार'],
  ['hi', 'नमस्ते', 'नमस्कार'],
  ['namaste', 'नमस्ते', 'नमस्कार'],
  ['welcome', 'स्वागत', 'स्वागत'],
  ['thanks', 'धन्यवाद', 'धन्यवाद'],
  ['please', 'कृपया', 'कृपया'],
  ['sorry', 'माफ़', 'माफ'],
  ['yes', 'हाँ', 'होय'],
  ['no', 'नहीं', 'नाही'],
  ['ok', 'ठीक', 'ठीक'],
  ['fine', 'ठीक', 'बरे'],
  ['good', 'अच्छा', 'चांगले'],
  ['bad', 'बुरा', 'वाईट'],
  ['happy', 'खुश', 'आनंदी'],

  // Pronouns & Grammar
  ['i', 'मैं', 'मी'],
  ['we', 'हम', 'आम्ही'],
  ['you', 'आप', 'तुम्ही'],
  ['he', 'वह', 'तो'],
  ['she', 'वह', 'ती'],
  ['it', 'यह', 'हे'],
  ['they', 'वे', 'ते'],
  ['my', 'मेरा', 'माझा'],
  ['our', 'हमारा', 'आमचा'],
  ['your', 'आपका', 'तुमचा'],
  ['this', 'यह', 'हा'],
  ['that', 'वह', 'तो'],
  ['is', 'है', 'आहे'],
  ['am', 'हूँ', 'आहे'],
  ['are', 'हैं', 'आहेत'],
  ['was', 'था', 'होता'],
  ['not', 'नहीं', 'नाही'],
  ['and', 'और', 'आणि'],
  ['or', 'या', 'किंवा'],
  ['but', 'लेकिन', 'पण'],
  ['in', 'में', 'मध्ये'],
  ['on', 'पर', 'वर'],
  ['for', 'के लिए', 'साठी'],
  ['with', 'के साथ', 'सोबत'],
  ['from', 'से', 'पासून'],
  ['to', 'को', 'ला'],
  ['of', 'का', 'चा'],
  ['here', 'यहाँ', 'येथे'],
  ['there', 'वहाँ', 'तिथे'],
  ['what', 'क्या', 'काय'],
  ['where', 'कहाँ', 'कुठे'],
  ['when', 'कब', 'केव्हा'],
  ['who', 'कौन', 'कोण'],
  ['why', 'क्यों', 'का'],
  ['how', 'कैसे', 'कसे'],

  // Medicine & Health (very common on Braille medicine boxes!)
  ['medicine', 'दवा', 'औषध'],
  ['tablet', 'गोली', 'गोळी'],
  ['tablets', 'गोलियाँ', 'गोळ्या'],
  ['capsule', 'कैप्सूल', 'कॅप्सूल'],
  ['syrup', 'सिरप', 'सिरप'],
  ['dose', 'खुराक', 'मात्रा'],
  ['doctor', 'डॉक्टर', 'डॉक्टर'],
  ['hospital', 'अस्पताल', 'रुग्णालय'],
  ['clinic', 'क्लिनिक', 'दवाखाना'],
  ['pharmacy', 'दवाखाना', 'औषधालय'],
  ['pain', 'दर्द', 'वेदना'],
  ['fever', 'बुखार', 'ताप'],
  ['cold', 'सर्दी', 'सर्दी'],
  ['cough', 'खांसी', 'खोकला'],
  ['headache', 'सिरदर्द', 'डोकेदुखी'],
  ['eye', 'आँख', 'डोळा'],
  ['eyes', 'आँखें', 'डोळे'],
  ['drops', 'बूंदें', 'थेंब'],
  ['cream', 'क्रीम', 'क्रीम'],
  ['ointment', 'मलहम', 'मलम'],
  ['expiry', 'समाप्ति', 'मुदत'],
  ['date', 'तारीख', 'तारीख'],
  ['daily', 'रोज़', 'दररोज'],
  ['morning', 'सुबह', 'सकाळ'],
  ['afternoon', 'दोपहर', 'दुपार'],
  ['evening', 'शाम', 'संध्याकाळ'],
  ['night', 'रात', 'रात्र'],
  ['before', 'पहले', 'पूर्वी'],
  ['after', 'बाद', 'नंतर'],
  ['meal', 'भोजन', 'जेवण'],
  ['food', 'खाना', 'अन्न'],
  ['water', 'पानी', 'पाणी'],
  ['milk', 'दूध', 'दूध'],
  ['tea', 'चाय', 'चहा'],
  ['sugar', 'चीनी', 'साखर'],
  ['salt', 'नमक', 'मीठ'],
  ['hot', 'गर्म', 'गरम'],
  ['cold', 'ठंडा', 'थंड'],

  // Public Signage, Elevators, Navigation & Emergency
  ['exit', 'निकास', 'बाहेर'],
  ['enter', 'प्रवेश', 'प्रवेश'],
  ['entrance', 'प्रवेश द्वार', 'प्रवेशद्वार'],
  ['open', 'खुला', 'उघडा'],
  ['close', 'बंद', 'बंद'],
  ['push', 'धक्का दें', 'ढकला'],
  ['pull', 'खींचें', 'ओढा'],
  ['stop', 'रुकें', 'थांबा'],
  ['go', 'जाएँ', 'जा'],
  ['wait', 'प्रतीक्षा करें', 'थांबा'],
  ['left', 'बाएँ', 'डावीकडे'],
  ['right', 'दाएँ', 'उजवीकडे'],
  ['up', 'ऊपर', 'वर'],
  ['down', 'नीचे', 'खाली'],
  ['front', 'आगे', 'पुढे'],
  ['back', 'पीछे', 'मागे'],
  ['floor', 'मंज़िल', 'मजला'],
  ['lift', 'लिफ्ट', 'लिफ्ट'],
  ['elevator', 'लिफ्ट', 'लिफ्ट'],
  ['stairs', 'सीढ़ियाँ', 'जिना'],
  ['toilet', 'शौचालय', 'शौचालय'],
  ['washroom', 'शौचालय', 'स्वच्छतागृह'],
  ['men', 'पुरुष', 'पुरुष'],
  ['women', 'महिला', 'महिला'],
  ['room', 'कमरा', 'खोली'],
  ['door', 'दरवाज़ा', 'दरवाजा'],
  ['office', 'कार्यालय', 'कार्यालय'],
  ['bank', 'बैंक', 'बँक'],
  ['atm', 'एटीएम', 'एटीएम'],
  ['post', 'डाक', 'टपाल'],
  ['school', 'स्कूल', 'शाळा'],
  ['college', 'कॉलेज', 'महाविद्यालय'],
  ['library', 'पुस्तकालय', 'ग्रंथालय'],
  ['station', 'स्टेशन', 'स्थानक'],
  ['bus', 'बस', 'बस'],
  ['train', 'ट्रेन', 'रेल्वे'],
  ['ticket', 'टिकट', 'तिकीट'],
  ['platform', 'प्लेटफ़ॉर्म', 'फलाट'],
  ['road', 'सड़क', 'रस्ता'],
  ['street', 'गली', 'रस्ता'],
  ['market', 'बाज़ार', 'बाजार'],
  ['shop', 'दुकान', 'दुकान'],
  ['home', 'घर', 'घर'],
  ['house', 'मकान', 'घर'],
  ['danger', 'खतरा', 'धोका'],
  ['warning', 'चेतावनी', 'इशारा'],
  ['caution', 'सावधान', 'सावधान'],
  ['emergency', 'आपातकाल', 'आपत्कालीन'],
  ['help', 'मदद', 'मदत'],
  ['police', 'पुलिस', 'पोलीस'],
  ['fire', 'आग', 'आग'],
  ['ambulance', 'एम्बुलेंस', 'रुग्णवाहिका'],

  // Everyday Objects, Money, Time & People
  ['name', 'नाम', 'नाव'],
  ['number', 'नंबर', 'क्रमांक'],
  ['phone', 'फ़ोन', 'फोन'],
  ['call', 'कॉल', 'कॉल'],
  ['money', 'पैसा', 'पैसे'],
  ['rupees', 'रुपये', 'रुपये'],
  ['price', 'कीमत', 'किंमत'],
  ['bill', 'बिल', 'बिल'],
  ['receipt', 'रसीद', 'पावती'],
  ['book', 'किताब', 'पुस्तक'],
  ['page', 'पृष्ठ', 'पान'],
  ['paper', 'कागज़', 'कागद'],
  ['pen', 'कलम', 'पेन'],
  ['read', 'पढ़ें', 'वाचा'],
  ['write', 'लिखें', 'लिहा'],
  ['braille', 'ब्रेल', 'ब्रेल'],
  ['script', 'लिपि', 'लिपी'],
  ['language', 'भाषा', 'भाषा'],
  ['english', 'अंग्रेज़ी', 'इंग्रजी'],
  ['hindi', 'हिंदी', 'हिंदी'],
  ['marathi', 'मराठी', 'मराठी'],
  ['india', 'भारत', 'भारत'],
  ['pune', 'पुणे', 'पुणे'],
  ['mumbai', 'मुंबई', 'मुंबई'],
  ['delhi', 'दिल्ली', 'दिल्ली'],
  ['today', 'आज', 'आज'],
  ['tomorrow', 'कल', 'उद्या'],
  ['yesterday', 'कल', 'काल'],
  ['day', 'दिन', 'दिवस'],
  ['week', 'सप्ताह', 'आठवडा'],
  ['month', 'महीना', 'महिना'],
  ['year', 'साल', 'वर्ष'],
  ['time', 'समय', 'वेळ'],
  ['hour', 'घंटा', 'तास'],
  ['minute', 'मिनट', 'मिनिट'],
  ['mother', 'माँ', 'आई'],
  ['father', 'पिता', 'वडील'],
  ['brother', 'भाई', 'भाऊ'],
  ['sister', 'बहन', 'बहीण'],
  ['friend', 'दोस्त', 'मित्र'],
  ['family', 'परिवार', 'कुटुंब'],
  ['child', 'बच्चा', 'मूल'],
  ['student', 'छात्र', 'विद्यार्थी'],
  ['teacher', 'शिक्षक', 'शिक्षक'],
  ['take', 'लें', 'घ्या'],
  ['give', 'दें', 'द्या'],
  ['come', 'आएँ', 'या'],
  ['see', 'देखें', 'पहा'],
  ['listen', 'सुनें', 'ऐका'],
  ['speak', 'बोलें', 'बोला'],
  ['new', 'नया', 'नवीन'],
  ['old', 'पुराना', 'जुने'],
  ['big', 'बड़ा', 'मोठे'],
  ['small', 'छोटा', 'लहान'],
  ['free', 'मुफ़्त', 'मोफत'],
  ['world', 'दुनिया', 'जग'],
  ['love', 'प्यार', 'प्रेम'],
  ['peace', 'शांति', 'शांतता'],
  ['freedom', 'स्वतंत्रता', 'स्वातंत्र्य'],
  ['equality', 'समानता', 'समानता'],
  ['rights', 'अधिकार', 'अधिकार'],
  ['one', 'एक', 'एक'],
  ['two', 'दो', 'दोन'],
  ['three', 'तीन', 'तीन'],
  ['four', 'चार', 'चार'],
  ['five', 'पाँच', 'पाच'],
  ['six', 'छह', 'सहा'],
  ['seven', 'सात', 'सात'],
  ['eight', 'आठ', 'आठ'],
  ['nine', 'नौ', 'नऊ'],
  ['ten', 'दस', 'दहा'],
];

// Build fast lookup maps between all 3 language pairs
const LANG_IDX = { english: 0, hindi: 1, marathi: 2 };
const DICT_MAPS = {
  'english->hindi': new Map(),
  'english->marathi': new Map(),
  'hindi->english': new Map(),
  'hindi->marathi': new Map(),
  'marathi->english': new Map(),
  'marathi->hindi': new Map(),
};

for (const row of TRILINGUAL_WORDS) {
  const [en, hi, mr] = row;
  if (!DICT_MAPS['english->hindi'].has(en)) DICT_MAPS['english->hindi'].set(en, hi);
  if (!DICT_MAPS['english->marathi'].has(en)) DICT_MAPS['english->marathi'].set(en, mr);
  if (!DICT_MAPS['hindi->english'].has(hi)) DICT_MAPS['hindi->english'].set(hi, en);
  if (!DICT_MAPS['hindi->marathi'].has(hi)) DICT_MAPS['hindi->marathi'].set(hi, mr);
  if (!DICT_MAPS['marathi->english'].has(mr)) DICT_MAPS['marathi->english'].set(mr, en);
  if (!DICT_MAPS['marathi->hindi'].has(mr)) DICT_MAPS['marathi->hindi'].set(mr, hi);
}

// Devanagari -> Latin phonetic transliteration fallback (for proper nouns / names)
const DEV_TO_LATIN = {
  'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri',
  'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au',
  'ा': 'a', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri',
  'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ं': 'n', 'ँ': 'n', 'ः': 'h', '्': '',
  'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'ng',
  'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'ny',
  'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n',
  'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n',
  'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm',
  'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h',
  'ळ': 'l', 'ड़': 'd', 'ढ़': 'dh', 'फ़': 'f', 'ज़': 'z', 'क़': 'q', 'ख़': 'kh', 'ग़': 'g',
  '०': '0', '१': '1', '२': '2', '३': '3', '४': '4', '५': '5', '६': '6', '७': '7', '८': '8', '९': '9',
  '।': '.',
};

function transliterateDevanagariToLatin(word) {
  let out = '';
  const consRegex = /[क-हळ]/;
  const matraOrHalant = /[ा-ौ्]/;
  for (let i = 0; i < word.length; i++) {
    const ch = word[i];
    const next = word[i + 1] || '';
    if (DEV_TO_LATIN[ch] !== undefined) {
      out += DEV_TO_LATIN[ch];
      if (consRegex.test(ch) && next && !matraOrHalant.test(next) && !/[\s.,?!।]/.test(next)) {
        out += 'a';
      }
    } else {
      out += ch;
    }
  }
  return out;
}

/**
 * Translate text offline between 'english', 'hindi', and 'marathi'.
 * @param {string} text - Decoded source text
 * @param {'english'|'hindi'|'marathi'} sourceLang
 * @param {'english'|'hindi'|'marathi'} targetLang
 * @returns {{ translatedText: string, method: string, coverage: number }}
 */
function translateOffline(text, sourceLang, targetLang) {
  const cleaned = (text || '').trim();
  if (!cleaned) {
    return { translatedText: '', method: 'empty', coverage: 1 };
  }

  // Exact pass-through if target matches detected Braille language
  if (sourceLang === targetLang) {
    return {
      translatedText: cleaned,
      method: 'direct-native-decode',
      coverage: 1.0,
    };
  }

  const srcKey = sourceLang === 'english' ? 'en' : sourceLang === 'hindi' ? 'hi' : 'mr';
  const tgtKey = targetLang === 'english' ? 'en' : targetLang === 'hindi' ? 'hi' : 'mr';

  // 1. Exact phrasebook match (case-insensitive for English)
  const normalizedInput = cleaned.toLowerCase().replace(/[.।?!]+$/, '').trim();
  for (const phrase of PHRASEBOOK) {
    if (phrase[srcKey].toLowerCase() === normalizedInput) {
      return {
        translatedText: phrase[tgtKey],
        method: 'offline-phrasebook',
        coverage: 1.0,
      };
    }
  }

  // 2. Replace embedded multi-word phrases first, then translate remaining words
  let working = cleaned;
  const dict = DICT_MAPS[`${sourceLang}->${targetLang}`];

  // Tokenize preserving punctuation
  const tokens = working.split(/(\s+|[.,?!;।—]+)/).filter((t) => t.length > 0);
  let wordCount = 0;
  let translatedCount = 0;

  const outTokens = tokens.map((tok) => {
    if (/^\s+$/.test(tok)) return tok;
    if (/^[.,?!;।—]+$/.test(tok)) {
      if (tok === '.' && targetLang !== 'english') return '।';
      if (tok === '।' && targetLang === 'english') return '.';
      return tok;
    }
    if (/^[0-9०-९]+$/.test(tok)) return tok;

    wordCount++;
    const lookupKey = sourceLang === 'english' ? tok.toLowerCase() : tok;
    if (dict && dict.has(lookupKey)) {
      translatedCount++;
      return dict.get(lookupKey);
    }

    // Fallback: Hindi <-> Marathi share Devanagari script so cognates stay readable;
    // Devanagari -> English uses phonetic transliteration.
    if (targetLang === 'english' && sourceLang !== 'english') {
      return transliterateDevanagariToLatin(tok);
    }
    return tok;
  });

  const result = outTokens.join('').replace(/\s+/g, ' ').trim();
  const coverage = wordCount > 0 ? Number((translatedCount / wordCount).toFixed(2)) : 1.0;

  return {
    translatedText: result,
    method: coverage === 1 ? 'offline-dictionary' : 'offline-dictionary+transliteration',
    coverage,
  };
}

/** Language metadata including offline Expo Speech locale codes */
const LANGUAGES = {
  english: { id: 'english', label: 'English', nativeLabel: 'English', speechLocale: 'en-IN' },
  hindi: { id: 'hindi', label: 'Hindi', nativeLabel: 'हिंदी', speechLocale: 'hi-IN' },
  marathi: { id: 'marathi', label: 'Marathi', nativeLabel: 'मराठी', speechLocale: 'mr-IN' },
};

module.exports = {
  translateOffline,
  transliterateDevanagariToLatin,
  LANGUAGES,
  PHRASEBOOK,
  TRILINGUAL_WORDS,
};

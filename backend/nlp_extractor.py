"""Deterministic, zero-API-key multilingual slot extractor and response builder."""

from __future__ import annotations

import re
from typing import Any

try:
    from .db import normalize_state_name
except ImportError:
    from db import normalize_state_name

SUPPORTED_LANGUAGES: dict[str, dict[str, str]] = {
    "en": {"code": "en", "name": "English", "native_name": "English"},
    "hi": {"code": "hi", "name": "Hindi", "native_name": "हिन्दी"},
    "mr": {"code": "mr", "name": "Marathi", "native_name": "मराठी"},
    "bn": {"code": "bn", "name": "Bengali", "native_name": "বাংলা"},
    "ta": {"code": "ta", "name": "Tamil", "native_name": "தமிழ்"},
}

# Unicode numeral tables -> ASCII digits
_DIGIT_TRANSLATION = str.maketrans(
    {
        **{chr(0x0966 + i): str(i) for i in range(10)},  # Devanagari ०-९ (Hindi/Marathi)
        **{chr(0x09E6 + i): str(i) for i in range(10)},  # Bengali ০-৯
        **{chr(0x0BE6 + i): str(i) for i in range(10)},  # Tamil ௦-௯
    }
)

# Common spoken age words across English and Hinglish/Hindi
_SPOKEN_AGE_WORDS: dict[str, int] = {
    "fifty": 50,
    "fifty five": 55,
    "sixty": 60,
    "sixty two": 62,
    "sixty five": 65,
    "seventy": 70,
    "seventy five": 75,
    "eighty": 80,
    "eighty five": 85,
    "ninety": 90,
    "pachas": 50,
    "pachpan": 55,
    "saath": 60,
    "sath": 60,
    "painsath": 65,
    "sattar": 70,
    "assi": 80,
    "nabbe": 90,
}

# Age regexes applied after digit normalization
_AGE_PATTERNS: list[re.Pattern[str]] = [
    # "68 years", "68-year-old", "68 yrs", "68 saal", "68 varsh", "68 वर्ष", "68 साल", "68 বছর", "68 வயது"
    re.compile(
        r"\b(\d{1,3})[\s\-]*(?:years?[\s\-]*old|years?|yrs?|y/o|saal|sal|varsh|varshe|varsha|bochor|vayasu|vayadhu|साल|वर्ष|वर्षे|वर्षीय|বছর|வயது)\b",
        re.IGNORECASE,
    ),
    # "age 68", "umar 68", "umra 68", "vay 68", "boyosh 68", "उम्र 68", "वय 68", "বয়স 68", "வயது 68"
    re.compile(
        r"(?:age|aged|umar|umra|aayu|ayu|vay|boyosh|vayasu|vayadhu|उम्र|आयु|वय|বয়স|வயது)\s*(?:is|hai|aahe|hoga|hogi|:|=)?\s*(\d{1,3})\b",
        re.IGNORECASE,
    ),
    # "I am 68" / "I'm 68" / "main 68 hoon"
    re.compile(r"\b(?:i\s+am|i'm|im|main|mein|मी|আমি|நான்)\s+(\d{1,3})\b", re.IGNORECASE),
]

# Multilingual state names & major city aliases -> standardized Indian state/UT
_MULTILINGUAL_STATE_MAP: dict[str, str] = {
    # Hindi / Marathi (Devanagari)
    "महाराष्ट्र": "Maharashtra",
    "मुंबई": "Maharashtra",
    "पुणे": "Maharashtra",
    "नागपुर": "Maharashtra",
    "उत्तर प्रदेश": "Uttar Pradesh",
    "लखनऊ": "Uttar Pradesh",
    "मध्य प्रदेश": "Madhya Pradesh",
    "भोपाल": "Madhya Pradesh",
    "राजस्थान": "Rajasthan",
    "जयपुर": "Rajasthan",
    "बिहार": "Bihar",
    "पटना": "Bihar",
    "गुजरात": "Gujarat",
    "अहमदाबाद": "Gujarat",
    "पश्चिम बंगाल": "West Bengal",
    "कोलकाता": "West Bengal",
    "तमिलनाडु": "Tamil Nadu",
    "चेन्नई": "Tamil Nadu",
    "कर्नाटक": "Karnataka",
    "बेंगलुरु": "Karnataka",
    "केरल": "Kerala",
    "दिल्ली": "Delhi",
    "नई दिल्ली": "Delhi",
    "पंजाब": "Punjab",
    "हरियाणा": "Haryana",
    "ओडिशा": "Odisha",
    "उड़ीसा": "Odisha",
    "असम": "Assam",
    "झारखंड": "Jharkhand",
    "छत्तीसगढ़": "Chhattisgarh",
    "तेलंगाना": "Telangana",
    "हैदराबाद": "Telangana",
    "आंध्र प्रदेश": "Andhra Pradesh",
    "उत्तराखंड": "Uttarakhand",
    "हिमाचल प्रदेश": "Himachal Pradesh",
    "गोवा": "Goa",
    "जम्मू और कश्मीर": "Jammu and Kashmir",
    "चंडीगढ़": "Chandigarh",
    "पुडुचेरी": "Puducherry",
    # Bengali
    "পশ্চিমবঙ্গ": "West Bengal",
    "কলকাতা": "West Bengal",
    "মহারাষ্ট্র": "Maharashtra",
    "দিল্লি": "Delhi",
    "বিহার": "Bihar",
    "আসাম": "Assam",
    "ত্রিপুরা": "Tripura",
    "ওড়িশা": "Odisha",
    "তামিলনাড়ু": "Tamil Nadu",
    "কর্ণাটক": "Karnataka",
    "কেরল": "Kerala",
    "গুজরাট": "Gujarat",
    "রাজস্থান": "Rajasthan",
    "উত্তরপ্রদেশ": "Uttar Pradesh",
    # Tamil
    "தமிழ்நாடு": "Tamil Nadu",
    "தமிழகம்": "Tamil Nadu",
    "சென்னை": "Tamil Nadu",
    "மகாராஷ்டிரா": "Maharashtra",
    "கேரளா": "Kerala",
    "கர்நாடகா": "Karnataka",
    "ஆந்திரா": "Andhra Pradesh",
    "ஆந்திரப் பிரதேசம்": "Andhra Pradesh",
    "டெல்லி": "Delhi",
    "தெலுங்கானா": "Telangana",
    "புதுச்சேரி": "Puducherry",
    "மேற்கு வங்காளம்": "West Bengal",
    # Major cities / transliterated variants in Latin script
    "mumbai": "Maharashtra",
    "pune": "Maharashtra",
    "nagpur": "Maharashtra",
    "nashik": "Maharashtra",
    "thane": "Maharashtra",
    "maharastra": "Maharashtra",
    "bengaluru": "Karnataka",
    "bangalore": "Karnataka",
    "mysore": "Karnataka",
    "mysuru": "Karnataka",
    "chennai": "Tamil Nadu",
    "madurai": "Tamil Nadu",
    "coimbatore": "Tamil Nadu",
    "kolkata": "West Bengal",
    "calcutta": "West Bengal",
    "howrah": "West Bengal",
    "bangla": "West Bengal",
    "poschim bongo": "West Bengal",
    "hyderabad": "Telangana",
    "ahmedabad": "Gujarat",
    "surat": "Gujarat",
    "vadodara": "Gujarat",
    "jaipur": "Rajasthan",
    "jodhpur": "Rajasthan",
    "udaipur": "Rajasthan",
    "lucknow": "Uttar Pradesh",
    "kanpur": "Uttar Pradesh",
    "varanasi": "Uttar Pradesh",
    "noida": "Uttar Pradesh",
    "patna": "Bihar",
    "bhopal": "Madhya Pradesh",
    "indore": "Madhya Pradesh",
    "kochi": "Kerala",
    "trivandrum": "Kerala",
    "thiruvananthapuram": "Kerala",
    "bhubaneswar": "Odisha",
    "cuttack": "Odisha",
    "guwahati": "Assam",
    "ranchi": "Jharkhand",
    "raipur": "Chhattisgarh",
    "panaji": "Goa",
    "shimla": "Himachal Pradesh",
    "dehradun": "Uttarakhand",
    "srinagar": "Jammu and Kashmir",
    "jammu": "Jammu and Kashmir",
    "amritsar": "Punjab",
    "ludhiana": "Punjab",
    "gurugram": "Haryana",
    "gurgaon": "Haryana",
    "faridabad": "Haryana",
    "visakhapatnam": "Andhra Pradesh",
    "vijayawada": "Andhra Pradesh",
    "agartala": "Tripura",
    "imphal": "Manipur",
    "shillong": "Meghalaya",
    "aizawl": "Mizoram",
    "kohima": "Nagaland",
    "gangtok": "Sikkim",
    "itanagar": "Arunachal Pradesh",
}

_SORTED_MULTI_STATES = sorted(_MULTILINGUAL_STATE_MAP.keys(), key=len, reverse=True)

_FEMALE_TERMS = (
    "female", "woman", "women", "lady", "mother", "mom", "maa", "mata",
    "dadi", "nani", "aunty", "aunt", "wife", "widow", "vidhwa", "vidhva",
    "mahila", "aurat", "stri", "stree", "aai", "bayko", "rahi hoon",
    "महिला", "औरत", "माँ", "माता", "दादी", "नानी", "विधवा", "स्त्री", "आई",
    "মহিলা", "মা", "বিধবা", "নারী", "দিদা", "ঠাকুমা",
    "பெண்", "அம்மா", "விதவை", "பாட்டி",
)
_MALE_TERMS = (
    "male", "man", "men", "father", "dad", "papa", "pita", "babuji",
    "dada", "nana", "husband", "purush", "aadmi", "vidhur", "raha hoon",
    "पुरुष", "आदमी", "पिता", "बाबा", "दादा", "नाना",
    "পুরুষ", "বাবা", "দাদু",
    "ஆண்", "அப்பா", "தாத்தா",
)

# Category rules: ordered by specificity so "widow pension" prioritizes "widow"
CATEGORY_RULES: list[tuple[str, tuple[str, ...], list[str]]] = [
    (
        "widow",
        (
            "widow", "vidhwa", "vidhva", "nirashrit", "destitute woman",
            "विधवा", "বিধবা", "விதவை",
        ),
        ["widow", "pension", "women"],
    ),
    (
        "disability",
        (
            "disability", "disabled", "handicap", "divyang", "viklang", "apang",
            "blind", "deaf", "wheelchair", "pratibandhi",
            "दिव्यांग", "विकलांग", "अपंग", "প্রতিবন্ধী", "মাற்றுத்திறனாளி", "மாற்றுத்திறனாளி",
        ),
        ["disability", "divyang", "pension", "assistance"],
    ),
    (
        "healthcare",
        (
            "health", "medical", "hospital", "treatment", "medicine", "surgery",
            "ayushman", "insurance", "doctor", "illness", "bimari", "ilaj",
            "dawai", "swasthya", "arogya", "aushadhi", "chikitsa",
            "स्वास्थ्य", "इलाज", "दवाई", "अस्पताल", "बीमारी", "आयुष्मान", "आरोग्य",
            "চিকিৎসা", "স্বাস্থ্য", "হাসপাতাল", "ওষুধ",
            "மருத்துவம்", "சுகாதாரம்", "மருந்து", "சிகிச்சை",
        ),
        ["health", "medical", "hospital", "insurance"],
    ),
    (
        "pension",
        (
            "pension", "old age", "senior citizen", "elderly", "retirement",
            "budhapa", "vridha", "vriddha", "jyeshtha", "buzurg", "bhata",
            "वृद्धावस्था", "पेंशन", "पेन्शन", "बुजुर्ग", "वरिष्ठ", "ज्येष्ठ",
            "বার্ধক্য", "পেনশন", "ভাতা", "বয়স্ক",
            "முதியோர்", "ஓய்வூதியம்",
        ),
        ["pension", "old age", "senior citizen"],
    ),
    (
        "farmer",
        (
            "farmer", "kisan", "agriculture", "farming", "crop", "krishi",
            "kheti", "shetkari", "chashi", "vivasayi",
            "किसान", "खेती", "कृषि", "शेतकरी", "কৃষক", "চাষি", "விவசாயி",
        ),
        ["farmer", "agriculture", "kisan"],
    ),
    (
        "housing",
        (
            "house", "housing", "home", "awas", "shelter", "gharkul",
            "makaan", "ghar", "bari", "veedu",
            "आवास", "मकान", "घरकुल", "घर", "বাসস্থান", "বাড়ি", "வீடு", "வீட்டுவசதி",
        ),
        ["housing", "awas", "shelter"],
    ),
    (
        "financial",
        (
            "loan", "money", "financial", "subsidy", "ration", "bpl",
            "allowance", "madad", "sahayata", "paisa", "taka", "panam", "udavi",
            "आर्थिक", "सहायता", "मदद", "राशन", "कर्ज", "मदत",
            "টাকা", "সাহায্য", "রেশন", "பணம்", "உதவி", "ரேஷன்",
        ),
        ["financial assistance", "allowance", "ration"],
    ),
]

_STOPWORDS: set[str] = {
    "the", "and", "for", "with", "from", "that", "this", "have", "need", "want",
    "please", "hello", "namaste", "vanakkam", "nomoshkar", "namaskar", "meri",
    "mera", "mere", "main", "mein", "hoon", "hain", "hai", "aur", "se", "ko",
    "ka", "ki", "ke", "chahiye", "chaahiye", "saal", "umar", "umra", "years",
    "year", "old", "age", "aged", "am", "are", "was", "lives", "live", "living",
    "stay", "staying", "residing", "my", "mother", "father", "looking", "scheme",
    "schemes", "yojana", "yojna", "government", "govt", "help", "can", "you",
    "tell", "me", "about", "what", "which", "any", "get", "majhe", "maza",
    "aahe", "ahe", "mala", "havi", "ami", "amar", "theke", "chai", "naan",
    "enaku", "irukiren", "vendum",
}

_FOLLOW_UP_MESSAGES: dict[str, dict[str, str]] = {
    "en": {
        "both": "Could you please share your age and which Indian state you live in so I can find the most accurate schemes for you?",
        "age": "Could you please tell me your age (or the senior citizen's age)? That helps check scheme eligibility.",
        "state": "Which Indian state or union territory do you live in? Some welfare schemes are specific to your state.",
    },
    "hi": {
        "both": "कृपया अपनी उम्र और आप किस राज्य में रहते हैं बताएं, ताकि मैं आपके लिए सही सरकारी योजनाएं खोज सकूं।",
        "age": "कृपया अपनी उम्र बताएं? इससे यह जांचने में मदद मिलेगी कि आप किन योजनाओं के लिए पात्र हैं।",
        "state": "आप भारत के किस राज्य में रहते हैं? कई कल्याणकारी योजनाएं राज्य के अनुसार होती हैं।",
    },
    "mr": {
        "both": "कृपया तुमचे वय आणि तुम्ही कोणत्या राज्यात राहता ते सांगा, म्हणजे मी तुमच्यासाठी योग्य सरकारी योजना शोधू शकेन.",
        "age": "कृपया तुमचे वय सांगाल का? त्यामुळे योजनेची पात्रता तपासणे सोपे होईल.",
        "state": "तुम्ही भारतातील कोणत्या राज्यात राहता? काही योजना राज्यानुसार असतात.",
    },
    "bn": {
        "both": "অনুগ্রহ করে আপনার বয়স এবং আপনি কোন রাজ্যে থাকেন তা জানান, যাতে আমি আপনার জন্য সঠিক সরকারি প্রকল্প খুঁজে দিতে পারি।",
        "age": "অনুগ্রহ করে আপনার বয়স কত বলবেন? এটি প্রকল্পের যোগ্যতা যাচাই করতে সাহায্য করবে।",
        "state": "আপনি ভারতের কোন রাজ্যে থাকেন? অনেক কল্যাণমূলক প্রকল্প রাজ্যভিত্তিক হয়।",
    },
    "ta": {
        "both": "உங்களுக்கு ஏற்ற அரசு திட்டங்களைக் கண்டறிய, தயவுசெய்து உங்கள் வயது மற்றும் நீங்கள் வசிக்கும் மாநிலத்தைத் தெரிவிக்க முடியுமா?",
        "age": "தயவுசெய்து உங்கள் வயதைக் கூற முடியுமா? திட்டத் தகுதியைச் சரிபார்க்க இது உதவும்.",
        "state": "நீங்கள் இந்தியாவின் எந்த மாநிலத்தில் வசிக்கிறீர்கள்? பல நலத்திட்டங்கள் மாநிலம் சார்ந்தவை.",
    },
}


def normalize_language(language: str | None) -> str:
    """Normalize language codes like 'hi-IN' or 'en-US' to supported keys."""
    if not language:
        return "en"
    base = language.strip().lower().split("-")[0].split("_")[0]
    return base if base in SUPPORTED_LANGUAGES else "en"


_BENGALI_RE = re.compile(r"[\u0980-\u09FF]")
_TAMIL_RE = re.compile(r"[\u0B80-\u0BFF]")
_DEVANAGARI_RE = re.compile(r"[\u0900-\u097F]")
_MARATHI_WORD_RE = re.compile(
    r"(?:^|[\s,.;:!?।॥\"'()\-/])(?:आहे|मला|माझे|माझी|वय|हवी|हवे|शेतकरी|कागदपत्रे)(?=$|[\s,.;:!?।॥\"'()\-/])"
)
_HINGLISH_MARKER_RE = re.compile(
    r"\b(?:namaste|namaskar|umar|umra|saal|chahiye|chaahiye|vidhwa|mujhe|mera|meri|mere|apna|apni|apne|shuru|karne|karna|liye|main|mein|hoon|hu|hun|hai|hain|aap|kya|kaise|kahan|batao|bataiye|bataye|sarkar|sarkari|yojana|yojna|kisan|madad|sahayata|garib|gareeb|ilaj|dawai|paisa|paise|mahila|buzurg|rajya|haan|nahi|shukriya|dhanyawad)\b",
    re.IGNORECASE,
)
_HINGLISH_LOANWORD_RE = re.compile(r"\bpension\b", re.IGNORECASE)
_MARATHI_LATIN_RE = re.compile(
    r"\b(?:majhe|majhi|maza|mala|aahe|ahe|havi|have|tumhi|shetkari|vay|kagadpatre)\b",
    re.IGNORECASE,
)
_BENGALI_LATIN_RE = re.compile(
    r"\b(?:nomoshkar|amar|ami|boyosh|taka|prokolpo|chai|theke|bhalo)\b",
    re.IGNORECASE,
)
_TAMIL_LATIN_RE = re.compile(
    r"\b(?:vanakkam|naan|enaku|enakku|vayasu|vayadhu|vendum|thittam|irukiren)\b",
    re.IGNORECASE,
)
_ENGLISH_STRONG_RE = re.compile(
    r"\b(?:the|is|am|are|my|please|need|want|looking|help|scheme|schemes|years|old|from|live|living|what|which|documents|benefits|hello|thank)\b",
    re.IGNORECASE,
)


def detect_language_from_text(text: str, fallback: str = "en") -> str:
    """Detect language code ('bn', 'ta', 'mr', 'hi', or 'en') from Unicode ranges and markers.

    Preserves `fallback` when the utterance is language-neutral (e.g. '68' or 'Maharashtra').
    """
    cleaned = (text or "").strip()
    if not cleaned:
        return normalize_language(fallback)

    if _BENGALI_RE.search(cleaned):
        return "bn"

    if _TAMIL_RE.search(cleaned):
        return "ta"

    if _DEVANAGARI_RE.search(cleaned):
        if "\u0933" in cleaned or _MARATHI_WORD_RE.search(cleaned):
            return "mr"
        return "hi"

    if _MARATHI_LATIN_RE.search(cleaned):
        return "mr"

    if _BENGALI_LATIN_RE.search(cleaned):
        return "bn"

    if _TAMIL_LATIN_RE.search(cleaned):
        return "ta"

    if _HINGLISH_MARKER_RE.search(cleaned):
        return "hi"

    if _ENGLISH_STRONG_RE.search(cleaned):
        return "en"

    if _HINGLISH_LOANWORD_RE.search(cleaned):
        return "hi"

    return normalize_language(fallback)


def _contains_term(text_lower: str, term: str) -> bool:
    """Match whole word for ASCII terms, substring for Indic scripts."""
    if term.isascii():
        return re.search(rf"(?<!\w){re.escape(term)}(?!\w)", text_lower) is not None
    return term in text_lower


def extract_age(transcript: str) -> int | None:
    """Extract age in years from English, Hindi/Hinglish, Marathi, Bengali, or Tamil text."""
    normalized = transcript.translate(_DIGIT_TRANSLATION)
    for pattern in _AGE_PATTERNS:
        match = pattern.search(normalized)
        if match:
            age_val = int(match.group(1))
            if 1 <= age_val <= 115:
                return age_val

    lower = normalized.lower().replace("-", " ")
    for word, age_val in sorted(_SPOKEN_AGE_WORDS.items(), key=lambda x: len(x[0]), reverse=True):
        if re.search(rf"(?<!\w){re.escape(word)}(?!\w)", lower):
            return age_val

    return None


def extract_state(transcript: str) -> str | None:
    """Extract standardized Indian state/UT name from multilingual transcript."""
    # First try canonical English state/alias extraction
    canonical = normalize_state_name(transcript)
    if canonical:
        return canonical

    lower = transcript.lower()
    for alias in _SORTED_MULTI_STATES:
        if _contains_term(lower, alias):
            return _MULTILINGUAL_STATE_MAP[alias]

    # Context-guarded short state codes (UP, MP, AP, HP, TN, WB)
    code_map = {
        "up": "Uttar Pradesh",
        "u.p.": "Uttar Pradesh",
        "mp": "Madhya Pradesh",
        "m.p.": "Madhya Pradesh",
        "ap": "Andhra Pradesh",
        "hp": "Himachal Pradesh",
        "tn": "Tamil Nadu",
        "wb": "West Bengal",
    }
    for code, state_name in code_map.items():
        if re.search(
            rf"\b(?:from|in|of|at|state)\s+{re.escape(code)}\b|\b{re.escape(code)}\s+(?:se|mein|me|state)\b",
            lower,
        ):
            return state_name

    return None


def extract_gender(transcript: str) -> str | None:
    """Extract gender hint when clearly stated."""
    lower = transcript.lower()
    for term in _FEMALE_TERMS:
        if _contains_term(lower, term):
            return "female"
    for term in _MALE_TERMS:
        if _contains_term(lower, term):
            return "male"
    return None


def extract_category_and_keywords(transcript: str) -> tuple[str, list[str]]:
    """Detect primary welfare category and English/FTS-friendly search keywords."""
    lower = transcript.lower()
    matched_categories: list[str] = []
    keywords: list[str] = []
    seen_kw: set[str] = set()

    def add_kw(kw: str) -> None:
        clean = kw.strip().lower()
        if clean and clean not in seen_kw:
            seen_kw.add(clean)
            keywords.append(clean)

    for cat, triggers, fts_terms in CATEGORY_RULES:
        if any(_contains_term(lower, trig) for trig in triggers):
            matched_categories.append(cat)
            for term in fts_terms:
                add_kw(term)

    # Also add clean ASCII words from the transcript that aren't stopwords
    for token in re.findall(r"[a-zA-Z]{3,}", lower):
        if token not in _STOPWORDS:
            add_kw(token)

    primary_category = matched_categories[0] if matched_categories else "general"
    return primary_category, keywords[:12]


def extract_slots(transcript: str) -> dict[str, Any]:
    """Extract structured profile slots from a spoken or typed transcript."""
    text = (transcript or "").strip()
    if not text:
        return {
            "age": None,
            "state": None,
            "gender": None,
            "category": None,
            "keywords": [],
        }

    age = extract_age(text)
    state = extract_state(text)
    gender = extract_gender(text)
    category, keywords = extract_category_and_keywords(text)

    return {
        "age": age,
        "state": state,
        "gender": gender,
        "category": category if (category != "general" or keywords) else None,
        "keywords": keywords,
    }


def merge_profiles(
    current_profile: dict[str, Any] | None,
    extracted: dict[str, Any],
) -> dict[str, Any]:
    """Merge newly extracted slots onto the existing user profile."""
    curr = current_profile or {}

    merged_keywords: list[str] = []
    seen: set[str] = set()
    for source in (extracted.get("keywords") or [], curr.get("keywords") or []):
        for kw in source:
            k = str(kw).strip().lower()
            if k and k not in seen:
                seen.add(k)
                merged_keywords.append(k)

    # Prefer newly extracted non-general category, else keep previous category
    new_cat = extracted.get("category")
    old_cat = curr.get("category")
    if new_cat and new_cat != "general":
        category = new_cat
    else:
        category = old_cat or new_cat or "general"

    return {
        "age": extracted.get("age") if extracted.get("age") is not None else curr.get("age"),
        "state": extracted.get("state") or normalize_state_name(curr.get("state")) or curr.get("state"),
        "gender": extracted.get("gender") or curr.get("gender"),
        "category": category,
        "keywords": merged_keywords[:12],
    }


def get_follow_up_question(profile: dict[str, Any], language: str = "en") -> str | None:
    """Return a polite follow-up question in the user's language if age or state is missing."""
    lang = normalize_language(language)
    missing_age = profile.get("age") is None
    missing_state = not profile.get("state")

    if missing_age and missing_state:
        return _FOLLOW_UP_MESSAGES[lang]["both"]
    if missing_age:
        return _FOLLOW_UP_MESSAGES[lang]["age"]
    if missing_state:
        return _FOLLOW_UP_MESSAGES[lang]["state"]
    return None


def build_spoken_summary(
    profile: dict[str, Any],
    schemes: list[dict[str, Any]],
    follow_up_question: str | None,
    language: str = "en",
) -> str:
    """Build a warm 2-3 sentence spoken summary suitable for browser TTS playback."""
    lang = normalize_language(language)
    count = len(schemes)
    top_names = [s.get("scheme_name") or s.get("title") or "" for s in schemes[:2]]
    top_names = [name for name in top_names if name]
    state = profile.get("state")
    age = profile.get("age")

    if count == 0:
        no_match = {
            "en": "I could not find an exact scheme match yet. Please share a few more details about your need, such as pension, healthcare, or housing.",
            "hi": "मुझे अभी सटीक योजना नहीं मिली। कृपया अपनी जरूरत के बारे में थोड़ा और बताएं, जैसे पेंशन, स्वास्थ्य या आवास।",
            "mr": "मला सध्या अचूक योजना सापडली नाही. कृपया पेन्शन, आरोग्य किंवा घरासारख्या तुमच्या गरजेबद्दल थोडी अधिक माहिती द्या.",
            "bn": "আমি এখনও সঠিক প্রকল্প খুঁজে পাইনি। অনুগ্রহ করে পেনশন, স্বাস্থ্য বা আবাসনের মতো আপনার প্রয়োজন সম্পর্কে আরও কিছু বলুন।",
            "ta": "தற்போது சரியான திட்டம் கிடைக்கவில்லை. ஓய்வூதியம், மருத்துவம் அல்லது வீடு போன்ற உங்கள் தேவையைப் பற்றி மேலும் கூறவும்.",
        }
        return f"{no_match[lang]} {follow_up_question}".strip() if follow_up_question else no_match[lang]

    joined_names = " and ".join(top_names) if lang == "en" else ", ".join(top_names)

    if lang == "hi":
        context = f"{state} में " if state else ""
        age_part = f"{age} वर्ष की उम्र के लिए " if age else ""
        s1 = f"नमस्ते! मैंने आपके लिए {context}{age_part}{count} उपयोगी सरकारी योजनाएं खोजी हैं।"
        s2 = f"प्रमुख योजनाओं में {joined_names} शामिल हैं।"
        s3 = follow_up_question or "आप नीचे प्रत्येक योजना के लाभ और जरूरी दस्तावेजों की सूची देख सकते हैं।"
        return f"{s1} {s2} {s3}"

    if lang == "mr":
        context = f"{state} मधील " if state else ""
        age_part = f"{age} वयासाठी " if age else ""
        s1 = f"नमस्कार! मला तुमच्यासाठी {context}{age_part}{count} उपयुक्त सरकारी योजना सापडल्या आहेत."
        s2 = f"त्यातील प्रमुख योजना म्हणजे {joined_names}."
        s3 = follow_up_question or "तुम्ही खाली प्रत्येक योजनेचे फायदे आणि आवश्यक कागदपत्रांची यादी पाहू शकता."
        return f"{s1} {s2} {s3}"

    if lang == "bn":
        context = f"{state}-এর জন্য " if state else ""
        age_part = f"{age} বছর বয়সের উপযোগী " if age else ""
        s1 = f"নমস্কার! আমি আপনার জন্য {context}{age_part}{count}টি উপযোগী সরকারি প্রকল্প খুঁজে পেয়েছি।"
        s2 = f"এর মধ্যে উল্লেখযোগ্য হলো {joined_names}।"
        s3 = follow_up_question or "নিচে প্রতিটি প্রকল্পের সুবিধা এবং প্রয়োজনীয় কাগজপত্রের তালিকা দেখতে পারেন।"
        return f"{s1} {s2} {s3}"

    if lang == "ta":
        context = f"{state} மாநிலத்திற்கு " if state else ""
        age_part = f"{age} வயதுக்கு ஏற்ற " if age else ""
        s1 = f"வணக்கம்! உங்களுக்காக {context}{age_part}{count} பயனுள்ள அரசு திட்டங்களைக் கண்டறிந்துள்ளேன்."
        s2 = f"முக்கிய திட்டங்களில் {joined_names} ஆகியவை அடங்கும்."
        s3 = follow_up_question or "கீழே ஒவ்வொரு திட்டத்தின் நன்மைகள் மற்றும் தேவையான ஆவணங்களைப் பார்க்கலாம்."
        return f"{s1} {s2} {s3}"

    # English default
    context_parts: list[str] = []
    if age:
        context_parts.append(f"age {age}")
    if state:
        context_parts.append(state)
    context_str = f" for {' in '.join(context_parts)}" if context_parts else ""
    s1 = f"Namaste! I found {count} matching government schemes{context_str}."
    s2 = f"Top options include {joined_names}."
    s3 = follow_up_question or "Please check the benefits and document checklist below for each scheme."
    return f"{s1} {s2} {s3}"

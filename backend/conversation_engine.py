"""Multi-turn conversational engine for Sahayak Voice with persistent session memory."""

from __future__ import annotations

import json
import os
import re
from typing import Any

import httpx

try:
    from . import db, nlp_extractor, session_memory
except ImportError:
    import db
    import nlp_extractor
    import session_memory

GEMINI_MODEL = "gemini-2.5-flash"
GEMINI_API_URL_TEMPLATE = (
    "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
)

_PLACEHOLDER_GEMINI = {
    "",
    "optional_gemini_key_for_enhanced_summaries",
    "your_gemini_api_key_here",
    "changeme",
    "none",
    "null",
}

GREETING_MESSAGES: dict[str, str] = {
    "en": "Namaste! I am Sahayak, your voice guide for Indian government welfare schemes. Tell me about yourself or what help you are looking for — like pension, healthcare, housing, or farmer support — and we can talk step by step.",
    "hi": "नमस्ते! मैं सहायक हूँ, सरकारी योजनाओं के लिए आपका वॉइस गाइड। कृपया बताएं आप किस प्रकार की सहायता खोज रहे हैं — जैसे पेंशन, स्वास्थ्य, आवास या किसान योजना — हम आराम से बातचीत करके सही योजना खोजेंगे।",
    "mr": "नमस्कार! मी सहायक आहे, सरकारी योजनांसाठी तुमचा व्हॉइस मार्गदर्शक. तुम्हाला कोणत्या प्रकारची मदत हवी आहे — जसे पेन्शन, आरोग्य, घरकुल किंवा शेतकरी योजना — मला सांगा, आपण टप्प्याटप्प्याने बोलूया.",
    "bn": "নমস্কার! আমি সহায়ক, সরকারি প্রকল্পের জন্য আপনার ভয়েস গাইড। আপনি কী ধরনের সাহায্য খুঁজছেন — যেমন পেনশন, স্বাস্থ্য, আবাসন বা কৃষক সহায়তা — আমাকে বলুন, আমরা ধাপে ধাপে কথা বলে সঠিক প্রকল্প খুঁজে নেব।",
    "ta": "வணக்கம்! நான் சஹாயக், அரசு நலத்திட்டங்களுக்கான உங்கள் குரல் வழிகாட்டி. ஓய்வூதியம், மருத்துவம், வீடு அல்லது விவசாய உதவி என உங்களுக்கு என்ன உதவி தேவை என்பதைச் சொல்லுங்கள், நாம் படிப்படியாகப் பேசலாம்.",
}

_GREETING_ONLY_RE = re.compile(
    r"^(?:hi|hello|hey|namaste|namaskar|vanakkam|nomoshkar|good\s+(?:morning|afternoon|evening)|salam|pranam|haan|yes|ok|okay)[\s!.,?]*$",
    re.IGNORECASE,
)

_GOODBYE_RE = re.compile(
    r"\b(?:bye|goodbye|thank\s+you|thanks|dhanyawad|shukriya|dhanyavaad|stop\s+listening|end\s+chat|bas|that's\s+all|thats\s+all|अलविदा|धन्यवाद|शुक्रिया)\b",
    re.IGNORECASE,
)

_DOC_INTENT_RE = re.compile(
    r"\b(?:document|documents|papers|kagaz|kagaj|dastavez|proof|aadhaar|checklist|required|chahiye\s+kya|दस्तावेज|दस्तावेज़|कागजात|कागदपत्रे|কাগজপত্র|ஆவணங்கள்)\b",
    re.IGNORECASE,
)

_BENEFIT_INTENT_RE = re.compile(
    r"\b(?:benefit|benefits|amount|money|how\s+much|kitna|labh|fayda|paisa|rupees|लाभ|फायदा|कितना|पैसे|ফায়দা|সুবিধা|நன்மை)\b",
    re.IGNORECASE,
)

_ELIGIBILITY_INTENT_RE = re.compile(
    r"\b(?:eligibility|qualify|criteria|patrata|who\s+can\s+apply|am\s+i\s+eligible|पात्रता|पात्र\s+कौन|योग्यता|தகுதி)\b",
    re.IGNORECASE,
)

_AFFIRMATIVE_RE = re.compile(
    r"^(?:uh[\s,]*|um[\s,]*)?(?:yes(?:[\s,]+(?:please|sure|definitely|go\s+ahead))?|yeah|yep|yup|sure|please|ok|okay|go\s+ahead|tell\s+me|of\s+course|definitely|haan|han|haan\s+ji|ji|bilkul|बिल्कुल|हां|हाँ|जी|हो|হ্যাঁ|ஆம்)[\s!.,?]*$",
    re.IGNORECASE,
)

_NEGATIVE_RE = re.compile(
    r"^(?:no|nope|nah|no\s+thanks|not\s+now|nahi|nahin|नहीं|नाही|না|இல்லை)[\s!.,?]*$",
    re.IGNORECASE,
)

_NEXT_SCHEME_RE = re.compile(
    r"\b(?:next|another|other\s+scheme|second|doosra|dusra|अगली|दूसरी|अन्य)\b",
    re.IGNORECASE,
)

_INCOME_BPL_RE = re.compile(
    r"\b(?:bpl|below\s+poverty|poor|gareeb|garib|antyodaya|ration\s+card|गरीब|बीपीएल)\b",
    re.IGNORECASE,
)

_BARE_NUMBER_RE = re.compile(r"\b(\d{1,3})\b")

_SOCIAL_CAT_MAP: list[tuple[str, re.Pattern[str]]] = [
    ("SC", re.compile(r"\b(?:sc|scheduled\s+caste|dalit|अनुसूचित\s+जाति)\b", re.IGNORECASE)),
    ("ST", re.compile(r"\b(?:st|scheduled\s+tribe|tribal|adivasi|अनुसूचित\s+जनजाति)\b", re.IGNORECASE)),
    ("OBC", re.compile(r"\b(?:obc|other\s+backward|पिछड़ा\s+वर्ग)\b", re.IGNORECASE)),
    ("EWS", re.compile(r"\b(?:ews|economically\s+weaker)\b", re.IGNORECASE)),
]


def _is_placeholder_gemini(value: str) -> bool:
    lowered = value.strip().lower()
    return (
        lowered in _PLACEHOLDER_GEMINI
        or lowered.startswith("your_")
        or lowered.startswith("optional_")
    )


def get_gemini_api_key() -> str:
    """Safely read GEMINI_API_KEY, returning '' for unset or placeholder values."""
    raw = (os.getenv("GEMINI_API_KEY") or "").strip()
    return "" if _is_placeholder_gemini(raw) else raw


def is_llm_configured() -> bool:
    return bool(get_gemini_api_key())


def get_greeting(language: str = "en") -> str:
    lang = nlp_extractor.normalize_language(language)
    return GREETING_MESSAGES.get(lang, GREETING_MESSAGES["en"])


def _extract_extra_profile_fields(text: str, profile: dict[str, Any]) -> dict[str, Any]:
    """Extract additional eligibility cues (BPL/income, social category) deterministically."""
    updated = dict(profile)
    kws = list(updated.get("keywords") or [])

    def _add_kw(term: str) -> None:
        clean = term.strip().lower()
        if clean and clean not in kws:
            kws.append(clean)

    if _INCOME_BPL_RE.search(text):
        updated["income_level"] = "BPL"
        _add_kw("bpl")

    for cat_code, pattern in _SOCIAL_CAT_MAP:
        if pattern.search(text):
            updated["social_category"] = cat_code
            _add_kw(cat_code)
            break

    updated["keywords"] = kws[:12]
    return updated


def _extract_contextual_age(
    text: str,
    last_asked_slot: str | None,
    current_age: int | None = None,
) -> int | None:
    """Accept a bare number like '68' or '६८' when age was asked or the message is purely a number."""
    normalized = text.translate(nlp_extractor._DIGIT_TRANSLATION).strip()
    is_pure_number = bool(re.fullmatch(r"\d{1,3}[.!?,]?", normalized))
    if last_asked_slot not in {"age", "both"} and not (current_age is None and is_pure_number):
        return None
    match = _BARE_NUMBER_RE.search(normalized)
    if match:
        val = int(match.group(1))
        if 1 <= val <= 115:
            return val
    return None


def _determine_missing_slot(profile: dict[str, Any]) -> str | None:
    missing_age = profile.get("age") is None
    missing_state = not profile.get("state")
    if missing_age and missing_state:
        return "both"
    if missing_age:
        return "age"
    if missing_state:
        return "state"
    return None


def _pick_referenced_scheme(
    transcript: str,
    schemes: list[dict[str, Any]],
) -> dict[str, Any] | None:
    """Detect if the user is asking about a specific scheme (e.g. 'first', 'second', or by name)."""
    if not schemes:
        return None
    lower = transcript.lower()

    ordinal_map = [
        (0, ("first", "1st", "number one", "scheme 1", "pehla", "pehli", "पहला", "पहली")),
        (1, ("second", "2nd", "number two", "scheme 2", "doosra", "dusra", "दूसरा", "दूसरी")),
        (2, ("third", "3rd", "number three", "scheme 3", "teesra", "तीसरा")),
        (3, ("fourth", "4th", "number four", "scheme 4", "chautha")),
        (4, ("fifth", "5th", "number five", "scheme 5", "paanchva")),
    ]
    for idx, triggers in ordinal_map:
        if idx < len(schemes) and any(t in lower for t in triggers):
            return schemes[idx]

    for scheme in schemes:
        title = (scheme.get("scheme_name") or scheme.get("title") or "").lower()
        tokens = [
            w
            for w in re.findall(r"[a-z]{4,}", title)
            if w not in {"scheme", "yojana", "state", "india"}
        ]
        if tokens and sum(1 for tok in tokens if tok in lower) >= 2:
            return scheme

    return schemes[0]


def _build_scheme_qa_reply(
    transcript: str,
    scheme: dict[str, Any],
    language: str,
    scheme_idx: int = 0,
    total_schemes: int = 1,
) -> tuple[str | None, str | None]:
    """Answer follow-up questions about documents, benefits, or eligibility and return (reply, next_offer_slot)."""
    title = scheme.get("scheme_name") or scheme.get("title") or "this scheme"
    next_idx = scheme_idx + 1 if scheme_idx + 1 < total_schemes else 0

    if _DOC_INTENT_RE.search(transcript):
        docs = scheme.get("document_checklist") or []
        if docs:
            doc_str = ", ".join(docs[:5])
            if language == "hi":
                return (
                    f"{title} के लिए मुख्य दस्तावेज़ हैं: {doc_str}। क्या आप इसके लाभ या अगली योजना के बारे में जानना चाहते हैं?",
                    f"confirm_next:{next_idx}",
                )
            if language == "mr":
                return (
                    f"{title} साठी आवश्यक कागदपत्रे आहेत: {doc_str}. तुम्हाला पुढील योजनेबद्दल जाणून घ्यायचे आहे का?",
                    f"confirm_next:{next_idx}",
                )
            if language == "bn":
                return (
                    f"{title}-এর জন্য প্রয়োজনীয় কাগজপত্র হলো: {doc_str}। আপনি কি পরবর্তী প্রকল্প সম্পর্কে জানতে চান?",
                    f"confirm_next:{next_idx}",
                )
            if language == "ta":
                return (
                    f"{title} திட்டத்திற்கு தேவையான ஆவணங்கள்: {doc_str}. அடுத்த திட்டத்தைப் பற்றி அறிய விரும்புகிறீர்களா?",
                    f"confirm_next:{next_idx}",
                )
            return (
                f"For {title}, you will typically need: {doc_str}. Would you like to hear about the next matching scheme?",
                f"confirm_next:{next_idx}",
            )
        if language == "hi":
            return (
                f"{title} के लिए आधार कार्ड और बैंक पासबुक साथ रखें। क्या आप अगली योजना के बारे में जानना चाहेंगे?",
                f"confirm_next:{next_idx}",
            )
        return (
            f"For {title}, keep your Aadhaar card and bank passbook ready, and check the official myScheme link below. Would you like to hear about the next scheme?",
            f"confirm_next:{next_idx}",
        )

    if _BENEFIT_INTENT_RE.search(transcript):
        benefits = scheme.get("benefits") or scheme.get("summary") or ""
        if benefits:
            if language == "hi":
                return (
                    f"{title} के मुख्य लाभ हैं: {benefits} क्या आप इसके जरूरी दस्तावेजों के बारे में जानना चाहते हैं?",
                    f"confirm_docs:{scheme_idx}",
                )
            return (
                f"Under {title}, the key benefits are: {benefits} Would you like me to list the required documents?",
                f"confirm_docs:{scheme_idx}",
            )

    if _ELIGIBILITY_INTENT_RE.search(transcript):
        reason = scheme.get("eligibility_reason") or ""
        if reason:
            if language == "hi":
                return (
                    f"{title} की पात्रता इस प्रकार है: {reason} क्या आप इसके दस्तावेज जानना चाहेंगे?",
                    f"confirm_docs:{scheme_idx}",
                )
            return (
                f"Here is how you qualify for {title}: {reason} Would you like to hear the required documents?",
                f"confirm_docs:{scheme_idx}",
            )

    return None, None


def _build_memory_aware_fallback_reply(
    profile: dict[str, Any],
    prev_profile: dict[str, Any],
    schemes: list[dict[str, Any]],
    follow_up_question: str | None,
    language: str,
    turn_count: int,
) -> str:
    """Build a natural continuation reply that remembers earlier turns instead of repeating Namaste."""
    # On the very first substantive turn, standard summary is great
    if turn_count <= 1:
        summary = nlp_extractor.build_spoken_summary(profile, schemes, follow_up_question, language)
    else:
        # Acknowledge what the user just added so it clearly feels like an ongoing conversation
        newly_added: list[str] = []
        if profile.get("age") is not None and profile.get("age") != prev_profile.get("age"):
            newly_added.append(f"{profile['age']}" if language != "en" else f"age {profile['age']}")
        if profile.get("state") and profile.get("state") != prev_profile.get("state"):
            newly_added.append(str(profile["state"]))
        if profile.get("income_level") and profile.get("income_level") != prev_profile.get("income_level"):
            newly_added.append(str(profile["income_level"]))
        if profile.get("social_category") and profile.get("social_category") != prev_profile.get("social_category"):
            newly_added.append(str(profile["social_category"]))

        top_names = [
            s.get("scheme_name") or s.get("title") or ""
            for s in schemes[:2]
            if (s.get("scheme_name") or s.get("title"))
        ]
        joined = " and ".join(top_names) if language == "en" else ", ".join(top_names)
        ack_str = ", ".join(newly_added)

        if language == "hi":
            ack = f"ठीक है, मैंने {ack_str} नोट कर लिया है।" if ack_str else "जी, समझ गया।"
            if schemes:
                body = f"आपकी जानकारी के अनुसार {len(schemes)} उपयुक्त योजनाएं मिली हैं, जिनमें {joined} प्रमुख हैं।"
            else:
                body = "कृपया अपनी जरूरत के बारे में थोड़ा और बताएं।"
            tail = follow_up_question or ""
            summary = f"{ack} {body} {tail}".strip()
        elif language == "mr":
            ack = f"ठीक आहे, मी {ack_str} नोंदवले आहे." if ack_str else "हो, समजले."
            body = (
                f"तुमच्या माहितीनुसार {len(schemes)} योग्य योजना सापडल्या आहेत, ज्यामध्ये {joined} प्रमुख आहेत."
                if schemes
                else "कृपया तुमच्या गरजेबद्दल थोडे अधिक सांगा."
            )
            tail = follow_up_question or ""
            summary = f"{ack} {body} {tail}".strip()
        elif language == "bn":
            ack = f"ঠিক আছে, আমি {ack_str} মনে রাখলাম।" if ack_str else "বুঝেছি।"
            body = (
                f"আপনার তথ্য অনুযায়ী {len(schemes)}টি উপযুক্ত প্রকল্প পাওয়া গেছে, যার মধ্যে {joined} উল্লেখযোগ্য।"
                if schemes
                else "অনুগ্রহ করে আপনার প্রয়োজন সম্পর্কে আরও কিছু বলুন।"
            )
            tail = follow_up_question or ""
            summary = f"{ack} {body} {tail}".strip()
        elif language == "ta":
            ack = f"சரி, {ack_str} என்பதை குறித்துக்கொண்டேன்." if ack_str else "புரிந்தது."
            body = (
                f"உங்கள் விவரங்களுக்கு ஏற்ப {len(schemes)} திட்டங்கள் கிடைத்துள்ளன, முக்கியமாக {joined}."
                if schemes
                else "உங்கள் தேவையைப் பற்றி மேலும் கூறுங்கள்."
            )
            tail = follow_up_question or ""
            summary = f"{ack} {body} {tail}".strip()
        else:
            ack = f"Got it, I've noted {ack_str}." if ack_str else "Got it."
            if schemes:
                body = f"With everything you've shared so far, I found {len(schemes)} matching schemes, led by {joined}."
            else:
                body = "Could you share a little more about what kind of support you need?"
            tail = follow_up_question or ""
            summary = f"{ack} {body} {tail}".strip()

    if not follow_up_question and schemes:
        invite = {
            "en": " Would you like me to explain the benefits or documents needed for any of these schemes?",
            "hi": " क्या आप इनमें से किसी योजना के लाभ या जरूरी दस्तावेजों के बारे में जानना चाहेंगे?",
            "mr": " तुम्हाला यापैकी कोणत्याही योजनेचे फायदे किंवा कागदपत्रे जाणून घ्यायची आहेत का?",
            "bn": " আপনি কি এর মধ্যে কোনো প্রকল্পের সুবিধা বা প্রয়োজনীয় কাগজপত্র জানতে চান?",
            "ta": " இவற்றில் ஏதேனும் திட்டத்தின் நன்மைகள் அல்லது தேவையான ஆவணங்களைப் பற்றி அறிய விரும்புகிறீர்களா?",
        }
        summary = f"{summary}{invite.get(language, invite['en'])}"

    return summary


async def _call_gemini_conversation(
    transcript: str,
    language: str,
    profile: dict[str, Any],
    history: list[dict[str, str]],
    schemes: list[dict[str, Any]],
    remembered_facts: list[str],
    last_asked_slot: str | None,
) -> dict[str, Any] | None:
    """Call Gemini with real multi-turn conversation history so it remembers every prior turn."""
    api_key = get_gemini_api_key()
    if not is_llm_configured():
        return None

    lang_name = nlp_extractor.SUPPORTED_LANGUAGES.get(language, {}).get("name", "English")
    compact_schemes = [
        {
            "index": i + 1,
            "name": s.get("scheme_name") or s.get("title"),
            "level": s.get("level"),
            "state": s.get("state"),
            "summary": s.get("summary"),
            "eligibility_reason": s.get("eligibility_reason"),
            "benefits": s.get("benefits"),
            "documents": (s.get("document_checklist") or [])[:5],
        }
        for i, s in enumerate(schemes[:5])
    ]

    if language == "hi":
        strict_lang_instruction = (
            "STRICT LANGUAGE LOCK (CRITICAL): Reply ONLY in Hindi (Devanagari script). "
            "Never reply in English or Marathi."
        )
    elif language in {"mr", "bn", "ta"}:
        strict_lang_instruction = (
            f"STRICT LANGUAGE LOCK (CRITICAL): Reply ONLY in {lang_name} (native script). "
            "Never reply in English or any other language."
        )
    else:
        strict_lang_instruction = (
            "STRICT LANGUAGE LOCK (CRITICAL): Reply ONLY in English."
        )

    system_instruction = (
        "You are Sahayak (सहायक), a warm, empathetic, real-time multilingual voice assistant helping Indian "
        "citizens (especially seniors and caregivers) discover government welfare schemes they are eligible for. "
        "MEMORY RULE (CRITICAL): You are in an ongoing multi-turn conversation. Remember EVERYTHING the user "
        "has already told you in earlier turns (who they are asking for, their age, state, income, previous questions, "
        "and schemes already discussed). NEVER repeat 'Namaste!' or re-introduce yourself after the first turn, "
        "and NEVER re-ask for information the user already gave you. Build naturally on the previous message. "
        f"{strict_lang_instruction} "
        "Your response will be spoken aloud via TTS, so keep it natural, warm, concise (2 to 4 short sentences), "
        "and NEVER use markdown bullets, asterisks, or URLs in the spoken reply. "
        "Only mention schemes from the provided grounded database results — never invent scheme names or amounts. "
        "If critical eligibility details (age, Indian state, or need) are still missing, acknowledge what the user "
        "just said and ask ONE polite question at a time. Once schemes are matched, briefly highlight 1-2 best "
        "matches and invite follow-up questions about documents, benefits, or eligibility. "
        "Return strict JSON with keys: "
        '{"reply": string, "detected_language": "en"|"hi"|"mr"|"bn"|"ta", "follow_up_question": string|null, '
        '"should_continue_listening": boolean, "remembered_facts": [string], '
        '"profile_updates": {"age": int|null, "state": string|null, "gender": "male"|"female"|null, '
        '"category": string|null, "income_level": string|null, "social_category": string|null}}'
    )

    # Build native multi-turn contents array for Gemini so it has genuine conversational memory
    contents: list[dict[str, Any]] = []
    for turn in history[-12:]:
        role = "model" if turn.get("role") == "assistant" else "user"
        turn_text = (turn.get("content") or "").strip()
        if not turn_text:
            continue
        # Gemini expects alternating user/model turns; merge consecutive same-role entries safely
        if contents and contents[-1]["role"] == role:
            contents[-1]["parts"][0]["text"] += f"\n{turn_text}"
        else:
            contents.append({"role": role, "parts": [{"text": turn_text}]})

    # If history starts with assistant greeting, prepend a minimal user kickoff so Gemini's first turn is 'user'
    if contents and contents[0]["role"] == "model":
        contents.insert(0, {"role": "user", "parts": [{"text": "(Started live voice conversation)"}]})

    latest_payload = {
        "latest_user_message": transcript,
        "hint_language": lang_name,
        "last_asked_slot": last_asked_slot,
        "current_profile": profile,
        "remembered_facts": remembered_facts,
        "grounded_matching_schemes": compact_schemes,
    }
    latest_text = (
        f"User said: {transcript}\n\n"
        f"[GROUNDED_STATE_JSON]\n{json.dumps(latest_payload, ensure_ascii=False)}"
    )
    if contents and contents[-1]["role"] == "user":
        contents[-1]["parts"][0]["text"] = latest_text
    else:
        contents.append({"role": "user", "parts": [{"text": latest_text}]})

    url = GEMINI_API_URL_TEMPLATE.format(model=GEMINI_MODEL)
    body = {
        "system_instruction": {"parts": [{"text": system_instruction}]},
        "contents": contents,
        "generationConfig": {
            "temperature": 0.4,
            "responseMimeType": "application/json",
        },
    }

    try:
        async with httpx.AsyncClient(timeout=18.0) as client:
            resp = await client.post(url, params={"key": api_key}, json=body)
            resp.raise_for_status()
            data = resp.json()

        raw_text = (
            data.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
            .strip()
        )
        if not raw_text:
            return None
        parsed = json.loads(raw_text)
        if not isinstance(parsed, dict) or not parsed.get("reply"):
            return None
        return parsed
    except Exception:
        return None


def _resolve_turn_language(
    text: str,
    requested_language: str | None,
    stt_language: str | None,
    session_language: str | None = None,
) -> str:
    """Force explicit requested language when set; otherwise resolve safely without snapping to English."""
    raw_req = (requested_language or "").strip().lower()
    if raw_req and raw_req != "auto":
        return nlp_extractor.normalize_language(raw_req)

    prev_lang = nlp_extractor.normalize_language(session_language or "hi")
    raw_stt = (stt_language or "").strip().lower()
    stt_lang = (
        nlp_extractor.normalize_language(raw_stt)
        if raw_stt and raw_stt != "auto"
        else None
    )

    fallback_lang = prev_lang if prev_lang != "en" else (stt_lang or "hi")
    text_lang = nlp_extractor.detect_language_from_text(text, fallback=fallback_lang)

    if text_lang != "en":
        return text_lang

    if stt_lang and stt_lang != "en" and prev_lang == "en":
        return stt_lang

    return text_lang


async def process_conversation_turn(
    transcript: str,
    language: str | None = "auto",
    current_profile: dict[str, Any] | None = None,
    history: list[dict[str, str]] | None = None,
    current_schemes: list[dict[str, Any]] | None = None,
    stt_language: str | None = None,
    session_id: str | None = None,
) -> dict[str, Any]:
    """Run one natural conversational turn with persistent server-side session memory."""
    text = (transcript or "").strip()

    # Load persistent session memory if session_id is provided
    stored = session_memory.get_session(session_id) if session_id else None
    stored_profile = (stored or {}).get("profile") or {}
    stored_messages: list[dict[str, Any]] = list((stored or {}).get("messages") or [])
    stored_schemes: list[dict[str, Any]] = list((stored or {}).get("schemes") or [])
    stored_facts: list[str] = list((stored or {}).get("facts") or [])
    last_asked_slot: str | None = (stored or {}).get("last_asked_slot")
    session_language: str | None = (stored or {}).get("language")

    resolved_language = _resolve_turn_language(text, language, stt_language, session_language)
    if session_id and (language or "").strip().lower() in {"hi", "mr", "bn", "ta", "en"}:
        session_memory.update_session_language(session_id, resolved_language)

    # Combine stored profile with any explicit client overrides (e.g. when user removes a slot chip)
    base_profile = dict(current_profile if current_profile is not None else stored_profile)
    # If client passed an empty dict/default but stored_profile has values and text is non-empty, keep stored
    if text and stored_profile:
        for k in ("age", "state", "gender", "category", "income_level", "social_category"):
            if base_profile.get(k) is None and stored_profile.get(k) is not None:
                base_profile[k] = stored_profile[k]
        if not base_profile.get("keywords") and stored_profile.get("keywords"):
            base_profile["keywords"] = list(stored_profile["keywords"])

    # Use stored history when available, otherwise fall back to client-sent history
    effective_history: list[dict[str, str]] = (
        [{"role": m.get("role", "user"), "content": m.get("content", "")} for m in stored_messages]
        if stored_messages
        else list(history or [])
    )
    effective_schemes = current_schemes or stored_schemes

    extracted = nlp_extractor.extract_slots(text)
    if extracted.get("age") is None:
        ctx_age = _extract_contextual_age(text, last_asked_slot, base_profile.get("age"))
        if ctx_age is not None:
            extracted["age"] = ctx_age

    merged_profile = nlp_extractor.merge_profiles(base_profile, extracted)
    prev_cat = base_profile.get("category")
    if (
        prev_cat
        and prev_cat not in {"general", "financial"}
        and merged_profile.get("category") == "financial"
        and _INCOME_BPL_RE.search(text)
    ):
        merged_profile["category"] = prev_cat

    for extra_key in ("income_level", "social_category"):
        if base_profile.get(extra_key) and not merged_profile.get(extra_key):
            merged_profile[extra_key] = base_profile[extra_key]
    merged_profile = _extract_extra_profile_fields(text, merged_profile)

    def _persist_and_return(
        *,
        reply: str,
        follow_up: str | None,
        schemes_out: list[dict[str, Any]],
        lang_out: str,
        continue_listening: bool,
        llm_used: bool,
        facts_out: list[str] | None = None,
        explicit_next_slot: str | None = None,
    ) -> dict[str, Any]:
        next_messages = list(effective_history)
        if text:
            next_messages.append({"role": "user", "content": text})
        if reply:
            next_messages.append({"role": "assistant", "content": reply})

        next_facts = facts_out if facts_out is not None else stored_facts
        if explicit_next_slot is not None:
            next_slot = explicit_next_slot
        elif follow_up:
            next_slot = _determine_missing_slot(merged_profile)
        else:
            next_slot = None

        if session_id:
            session_memory.save_session(
                session_id,
                language=lang_out,
                profile=merged_profile,
                messages=next_messages,
                schemes=schemes_out,
                facts=next_facts,
                last_asked_slot=next_slot,
            )

        return {
            "reply": reply,
            "profile": merged_profile,
            "follow_up_question": follow_up,
            "schemes": schemes_out,
            "spoken_summary": reply,
            "detected_language": lang_out,
            "should_continue_listening": continue_listening,
            "llm_used": llm_used,
            "session_id": session_id,
            "turn_count": len(next_messages),
        }

    # Goodbye check
    if text and _GOODBYE_RE.search(text) and not extracted.get("age") and not extracted.get("state"):
        bye_replies = {
            "en": "You're very welcome! I'm always here whenever you need help with government schemes. Take care and Namaste!",
            "hi": "आपका बहुत स्वागत है! जब भी आपको सरकारी योजनाओं के बारे में मदद चाहिए हो, मैं यहाँ हूँ। नमस्ते!",
            "mr": "तुमचे स्वागत आहे! सरकारी योजनांबद्दल मदतीसाठी मी नेहमी उपलब्ध आहे. नमस्कार!",
            "bn": "আপনাকে স্বাগতম! সরকারি প্রকল্প সম্পর্কে যেকোনো সাহায্যের জন্য আমি সবসময় আছি। নমস্কার!",
            "ta": "மிகவும் நன்றி! அரசு திட்டங்கள் குறித்த உதவிக்கு நான் எப்போதும் தயாராக உள்ளேன். வணக்கம்!",
        }
        return _persist_and_return(
            reply=bye_replies.get(resolved_language, bye_replies["en"]),
            follow_up=None,
            schemes_out=effective_schemes,
            lang_out=resolved_language,
            continue_listening=False,
            llm_used=False,
        )

    has_any_profile = any(
        [
            merged_profile.get("age") is not None,
            bool(merged_profile.get("state")),
            bool(merged_profile.get("gender")),
            bool(merged_profile.get("category") and merged_profile.get("category") != "general"),
            bool(merged_profile.get("income_level")),
            bool(merged_profile.get("social_category")),
            bool(merged_profile.get("keywords")),
        ]
    )
    if text and _GREETING_ONLY_RE.match(text) and not has_any_profile:
        greeting = get_greeting(resolved_language)
        return _persist_and_return(
            reply=greeting,
            follow_up=greeting,
            schemes_out=[],
            lang_out=resolved_language,
            continue_listening=True,
            llm_used=False,
        )

    schemes = db.search_schemes(merged_profile, limit=5) if has_any_profile else effective_schemes
    follow_up_question = nlp_extractor.get_follow_up_question(merged_profile, resolved_language)

    # Try Gemini with full native multi-turn history
    llm_result = await _call_gemini_conversation(
        transcript=text,
        language=resolved_language,
        profile=merged_profile,
        history=effective_history,
        schemes=schemes,
        remembered_facts=stored_facts,
        last_asked_slot=last_asked_slot,
    )
    if llm_result:
        updates = llm_result.get("profile_updates") or {}
        profile_changed = False
        for key in ("age", "state", "gender", "category", "income_level", "social_category"):
            val = updates.get(key)
            if val is not None and val != "":
                if key == "age":
                    try:
                        age_int = int(val)
                    except (TypeError, ValueError):
                        continue
                    if not (1 <= age_int <= 115):
                        continue
                    val = age_int
                elif key == "state":
                    val = db.normalize_state_name(str(val)) or val
                if merged_profile.get(key) != val:
                    merged_profile[key] = val
                    profile_changed = True
        if profile_changed:
            schemes = db.search_schemes(merged_profile, limit=5)

        reply = str(llm_result["reply"]).strip()
        raw_req_lang = (language or "").strip().lower()
        if raw_req_lang and raw_req_lang != "auto":
            resolved_language = nlp_extractor.normalize_language(raw_req_lang)
        else:
            llm_lang = llm_result.get("detected_language")
            if llm_lang in {"en", "hi", "bn", "ta"}:
                resolved_language = llm_lang
            else:
                resolved_language = nlp_extractor.detect_language_from_text(
                    reply, fallback=resolved_language
                )

        # Guarantee non-English responses never slip out in pure ASCII/English
        if resolved_language != "en" and reply.isascii():
            user_turns_so_far = sum(1 for m in effective_history if m.get("role") == "user") + (1 if text else 0)
            reply = _build_memory_aware_fallback_reply(
                profile=merged_profile,
                prev_profile=base_profile,
                schemes=schemes,
                follow_up_question=follow_up_question,
                language=resolved_language,
                turn_count=user_turns_so_far,
            )

        llm_follow_up = llm_result.get("follow_up_question")
        if resolved_language != "en" and (not llm_follow_up or str(llm_follow_up).isascii()):
            llm_follow_up = follow_up_question

        new_facts = list(stored_facts)
        for fact in llm_result.get("remembered_facts") or []:
            f_clean = str(fact).strip()
            if f_clean and f_clean not in new_facts:
                new_facts.append(f_clean)

        return _persist_and_return(
            reply=reply,
            follow_up=llm_follow_up,
            schemes_out=schemes,
            lang_out=resolved_language,
            continue_listening=bool(llm_result.get("should_continue_listening", True)),
            llm_used=True,
            facts_out=new_facts,
        )

    # Memory-aware deterministic fallback
    qa_source = effective_schemes or schemes

    # 1. Handle affirmative / negative replies to Sahayak's previous conversational offer!
    if text and qa_source and last_asked_slot and ":" in last_asked_slot:
        offer_type, raw_idx = last_asked_slot.split(":", 1)
        idx = int(raw_idx) if raw_idx.isdigit() else 0
        idx = idx if 0 <= idx < len(qa_source) else 0
        target = qa_source[idx]

        if _AFFIRMATIVE_RE.match(text):
            if offer_type == "confirm_docs":
                qa_reply, next_offer = _build_scheme_qa_reply(
                    "documents", target, resolved_language, idx, len(qa_source)
                )
                if qa_reply:
                    return _persist_and_return(
                        reply=qa_reply,
                        follow_up=None,
                        schemes_out=qa_source,
                        lang_out=resolved_language,
                        continue_listening=True,
                        llm_used=False,
                        explicit_next_slot=next_offer,
                    )
            elif offer_type == "confirm_benefits":
                qa_reply, next_offer = _build_scheme_qa_reply(
                    "benefits", target, resolved_language, idx, len(qa_source)
                )
                if qa_reply:
                    return _persist_and_return(
                        reply=qa_reply,
                        follow_up=None,
                        schemes_out=qa_source,
                        lang_out=resolved_language,
                        continue_listening=True,
                        llm_used=False,
                        explicit_next_slot=next_offer,
                    )
            elif offer_type == "confirm_next":
                title = target.get("scheme_name") or target.get("title") or "this scheme"
                summary_txt = target.get("summary") or target.get("benefits") or ""
                if resolved_language == "hi":
                    next_reply = f"अगली उपयुक्त योजना है {title}। {summary_txt} क्या आप इसके जरूरी दस्तावेजों के बारे में जानना चाहेंगे?"
                else:
                    next_reply = f"Another great match is {title}. {summary_txt} Would you like to hear the required documents for this one?"
                return _persist_and_return(
                    reply=next_reply,
                    follow_up=None,
                    schemes_out=qa_source,
                    lang_out=resolved_language,
                    continue_listening=True,
                    llm_used=False,
                    explicit_next_slot=f"confirm_docs:{idx}",
                )

        if _NEGATIVE_RE.match(text):
            no_reply = (
                "ठीक है! क्या आप किसी और योजना, लाभ, या किसी अलग जरूरत के बारे में पूछना चाहेंगे?"
                if resolved_language == "hi"
                else "No problem! Would you like to ask about another scheme, check a different need like healthcare or housing, or wrap up?"
            )
            return _persist_and_return(
                reply=no_reply,
                follow_up=None,
                schemes_out=qa_source,
                lang_out=resolved_language,
                continue_listening=True,
                llm_used=False,
                explicit_next_slot="",
            )

    # 2. Only trigger scheme Q&A when schemes already existed from an earlier turn OR user explicitly asks for docs/benefits
    if text and qa_source and (
        _DOC_INTENT_RE.search(text)
        or _BENEFIT_INTENT_RE.search(text)
        or (effective_schemes and _ELIGIBILITY_INTENT_RE.search(text))
    ):
        target_scheme = _pick_referenced_scheme(text, qa_source)
        if target_scheme:
            s_idx = qa_source.index(target_scheme) if target_scheme in qa_source else 0
            qa_reply, next_offer = _build_scheme_qa_reply(
                text, target_scheme, resolved_language, s_idx, len(qa_source)
            )
            if qa_reply:
                return _persist_and_return(
                    reply=qa_reply,
                    follow_up=None,
                    schemes_out=schemes or qa_source,
                    lang_out=resolved_language,
                    continue_listening=True,
                    llm_used=False,
                    explicit_next_slot=next_offer,
                )

    # 3. Handle explicit "next scheme" / "tell me about the second one" requests
    if text and effective_schemes and _NEXT_SCHEME_RE.search(text):
        target_scheme = _pick_referenced_scheme(text, effective_schemes)
        if target_scheme == effective_schemes[0] and len(effective_schemes) > 1:
            target_scheme = effective_schemes[1]
        if target_scheme:
            s_idx = effective_schemes.index(target_scheme)
            title = target_scheme.get("scheme_name") or target_scheme.get("title") or "this scheme"
            summary_txt = target_scheme.get("summary") or target_scheme.get("benefits") or ""
            reply_next = (
                f"एक और अच्छी योजना है {title}। {summary_txt} क्या आप इसके जरूरी दस्तावेज जानना चाहेंगे?"
                if resolved_language == "hi"
                else f"Here is another matching scheme: {title}. {summary_txt} Would you like to hear the required documents for it?"
            )
            return _persist_and_return(
                reply=reply_next,
                follow_up=None,
                schemes_out=effective_schemes,
                lang_out=resolved_language,
                continue_listening=True,
                llm_used=False,
                explicit_next_slot=f"confirm_docs:{s_idx}",
            )

    user_turns_so_far = sum(1 for m in effective_history if m.get("role") == "user") + (1 if text else 0)
    spoken_summary = _build_memory_aware_fallback_reply(
        profile=merged_profile,
        prev_profile=base_profile,
        schemes=schemes,
        follow_up_question=follow_up_question,
        language=resolved_language,
        turn_count=user_turns_so_far,
    )
    default_offer = "confirm_docs:0" if (not follow_up_question and schemes) else None

    return _persist_and_return(
        reply=spoken_summary,
        follow_up=follow_up_question,
        schemes_out=schemes,
        lang_out=resolved_language,
        continue_listening=True,
        llm_used=False,
        explicit_next_slot=default_offer,
    )

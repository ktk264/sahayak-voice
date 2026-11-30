import { LanguageCode } from "../types";

const BENGALI_RE = /[\u0980-\u09FF]/;
const TAMIL_RE = /[\u0B80-\u0BFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const HINGLISH_MARKER_RE =
  /\b(?:namaste|namaskar|umar|umra|saal|chahiye|chaahiye|vidhwa|mujhe|mera|meri|mere|apna|apni|apne|shuru|karne|karna|liye|main|mein|hoon|hu|hun|hai|hain|aap|kya|kaise|kahan|batao|bataiye|bataye|sarkar|sarkari|yojana|yojna|kisan|madad|sahayata|garib|gareeb|ilaj|dawai|paisa|paise|mahila|buzurg|rajya|haan|nahi|shukriya|dhanyawad)\b/i;
const HINGLISH_LOANWORD_RE = /\bpension\b/i;
const BENGALI_LATIN_RE =
  /\b(?:nomoshkar|amar|ami|boyosh|taka|prokolpo|chai|theke|bhalo)\b/i;
const TAMIL_LATIN_RE =
  /\b(?:vanakkam|naan|enaku|enakku|vayasu|vayadhu|vendum|thittam|irukiren)\b/i;
const ENGLISH_STRONG_RE =
  /\b(?:the|is|am|are|my|please|need|want|looking|help|scheme|schemes|years|old|from|live|living|what|which|documents|benefits|hello|thank)\b/i;

export function detectLanguageFromText(
  text: string,
  fallback: LanguageCode = "hi"
): LanguageCode {
  const safeFallback: LanguageCode = fallback === "mr" ? "hi" : fallback;
  const cleaned = (text || "").trim();
  if (!cleaned) {
    return safeFallback;
  }

  if (BENGALI_RE.test(cleaned)) {
    return "bn";
  }

  if (TAMIL_RE.test(cleaned)) {
    return "ta";
  }

  if (DEVANAGARI_RE.test(cleaned)) {
    return "hi";
  }

  if (BENGALI_LATIN_RE.test(cleaned)) {
    return "bn";
  }

  if (TAMIL_LATIN_RE.test(cleaned)) {
    return "ta";
  }

  if (HINGLISH_MARKER_RE.test(cleaned)) {
    return "hi";
  }

  if (ENGLISH_STRONG_RE.test(cleaned)) {
    return "en";
  }

  if (HINGLISH_LOANWORD_RE.test(cleaned)) {
    return "hi";
  }

  return safeFallback;
}

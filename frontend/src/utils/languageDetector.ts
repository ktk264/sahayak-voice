import { LanguageCode } from "../types";

const BENGALI_RE = /[\u0980-\u09FF]/;
const TAMIL_RE = /[\u0B80-\u0BFF]/;
const DEVANAGARI_RE = /[\u0900-\u097F]/;
const MARATHI_CHAR_RE = /\u0933/;
const MARATHI_WORD_RE =
  /(?:^|[\s,.;:!?।॥"'()\-/])(?:आहे|मला|माझे|माझी|वय|हवी|हवे|शेतकरी|कागदपत्रे)(?=$|[\s,.;:!?।॥"'()\-/])/;
const HINGLISH_MARKER_RE =
  /\b(?:umar|saal|chahiye|vidhwa|mujhe|hoon|hai|yojana|kisan|madad)\b/i;

export function detectLanguageFromText(text: string): LanguageCode {
  const cleaned = (text || "").trim();
  if (!cleaned) {
    return "en";
  }

  if (BENGALI_RE.test(cleaned)) {
    return "bn";
  }

  if (TAMIL_RE.test(cleaned)) {
    return "ta";
  }

  if (DEVANAGARI_RE.test(cleaned)) {
    if (MARATHI_CHAR_RE.test(cleaned) || MARATHI_WORD_RE.test(cleaned)) {
      return "mr";
    }
    return "hi";
  }

  if (HINGLISH_MARKER_RE.test(cleaned)) {
    return "hi";
  }

  return "en";
}

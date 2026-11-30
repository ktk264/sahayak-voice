export type LanguageCode = "en" | "hi" | "mr" | "bn" | "ta";

export type InputMode = "mic" | "wispr";

export type WisprMode = "api" | "key_not_set";

export interface SupportedLanguage {
  code: LanguageCode;
  name: string;
  native_name: string;
}

export interface ConfigResponse {
  wispr_mode: WisprMode;
  supported_languages: SupportedLanguage[];
}

export interface UserProfile {
  age: number | null;
  state: string | null;
  gender: string | null;
  category: string | null;
  keywords: string[];
}

export interface SchemeItem {
  id: number;
  title: string;
  scheme_name: string;
  summary: string;
  eligibility_reason: string;
  benefits: string;
  document_checklist: string[];
  official_url: string | null;
  level: string;
  state: string;
  scheme_category: string;
}

export interface AnalyzeResponse {
  profile: UserProfile;
  follow_up_question: string | null;
  schemes: SchemeItem[];
  spoken_summary: string;
  detected_language?: LanguageCode;
}

export interface TranscribeResponse {
  status: "ok" | "key_not_set" | "error";
  message: string;
  transcript: string | null;
}

// Browser Web Speech API declarations for strict TypeScript builds
export interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

export interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

export interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

export interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

export interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

export interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((ev: Event) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((ev: Event) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  }
}

export type LanguageCode = "en" | "hi" | "mr" | "bn" | "ta";

export type InputMode = "mic" | "wispr";

export type WisprMode = "api" | "key_not_set";

export type SttProvider = "wispr" | "elevenlabs" | "browser";

export type TtsProvider = "elevenlabs" | "browser";

export type VoiceEngine = "wispr" | "elevenlabs_agent" | "elevenlabs_stt" | "browser";

export type ConversationPhase =
  | "idle"
  | "listening"
  | "transcribing"
  | "thinking"
  | "speaking";

export interface SupportedLanguage {
  code: LanguageCode;
  name: string;
  native_name: string;
}

export interface ConfigResponse {
  wispr_mode: WisprMode;
  voice_engine?: VoiceEngine;
  stt_provider: SttProvider;
  tts_provider: TtsProvider;
  elevenlabs_configured: boolean;
  elevenlabs_agent_configured?: boolean;
  elevenlabs_agent_id?: string | null;
  llm_configured: boolean;
  supported_languages: SupportedLanguage[];
}

export interface UserProfile {
  age: number | null;
  state: string | null;
  gender: string | null;
  category: string | null;
  income_level?: string | null;
  social_category?: string | null;
  keywords: string[];
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  provider?: string;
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
  reply?: string;
  profile: UserProfile;
  follow_up_question: string | null;
  schemes: SchemeItem[];
  spoken_summary: string;
  detected_language?: LanguageCode;
  should_continue_listening?: boolean;
  llm_used?: boolean;
}

export interface TranscribeResponse {
  status: "ok" | "key_not_set" | "error";
  provider?: SttProvider;
  message: string;
  transcript: string | null;
  detected_language?: LanguageCode | null;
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

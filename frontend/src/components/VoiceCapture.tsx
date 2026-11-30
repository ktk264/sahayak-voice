import React, { useEffect, useRef, useState } from "react";
import {
  Mic,
  PhoneCall,
  PhoneOff,
  Keyboard,
  Sparkles,
  Loader2,
  Send,
  Volume2,
} from "lucide-react";
import { Translations } from "../i18n";
import { ConversationPhase, InputMode, LanguageCode, SttProvider } from "../types";
import { detectLanguageFromText } from "../utils/languageDetector";

interface VoiceCaptureProps {
  activeMode: InputMode;
  onModeChange: (mode: InputMode) => void;
  language: LanguageCode;
  onDetectedLanguageChange: (lang: LanguageCode) => void;
  sttProvider: SttProvider;
  isLiveSession: boolean;
  phase: ConversationPhase;
  audioLevel: number;
  interimText: string;
  voiceError: string | null;
  isLoading: boolean;
  onStartLiveConversation: () => void;
  onEndLiveConversation: () => void;
  onOrbTapDuringSession: () => void;
  onSubmitTranscript: (transcript: string, providerLabel?: string) => void;
  t: Translations;
}

export const VoiceCapture: React.FC<VoiceCaptureProps> = ({
  activeMode,
  onModeChange,
  onDetectedLanguageChange,
  sttProvider,
  isLiveSession,
  phase,
  audioLevel,
  interimText,
  voiceError,
  isLoading,
  onStartLiveConversation,
  onEndLiveConversation,
  onOrbTapDuringSession,
  onSubmitTranscript,
  t,
}) => {
  const [dictationText, setDictationText] = useState("");
  const [pendingAutoSubmit, setPendingAutoSubmit] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const lastSubmittedDictationRef = useRef<string>("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Auto-focus textarea when switching to Wispr Flow Dictation tab
  useEffect(() => {
    if (activeMode === "wispr") {
      textareaRef.current?.focus();
    }
  }, [activeMode]);

  // 1.5s pause auto-submit for Wispr Flow Dictation tab
  useEffect(() => {
    if (activeMode !== "wispr") {
      setPendingAutoSubmit(false);
      return;
    }
    const trimmed = dictationText.trim();
    if (!trimmed || trimmed === lastSubmittedDictationRef.current || isLoading) {
      setPendingAutoSubmit(false);
      return;
    }

    setPendingAutoSubmit(true);
    const timer = window.setTimeout(() => {
      setPendingAutoSubmit(false);
      if (trimmed && trimmed !== lastSubmittedDictationRef.current) {
        lastSubmittedDictationRef.current = trimmed;
        onDetectedLanguageChange(detectLanguageFromText(trimmed));
        onSubmitTranscript(trimmed, "wispr");
        setDictationText("");
        lastSubmittedDictationRef.current = "";
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [dictationText, activeMode, isLoading, onDetectedLanguageChange, onSubmitTranscript]);

  const handleManualDictationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = dictationText.trim();
    if (!trimmed) {
      setLocalError(t.emptyPromptWarning);
      return;
    }
    setLocalError(null);
    setPendingAutoSubmit(false);
    lastSubmittedDictationRef.current = trimmed;
    onDetectedLanguageChange(detectLanguageFromText(trimmed));
    onSubmitTranscript(trimmed, "wispr");
    setDictationText("");
    lastSubmittedDictationRef.current = "";
  };

  const handleDemoClick = (transcript: string) => {
    setLocalError(null);
    if (activeMode === "wispr") {
      onDetectedLanguageChange(detectLanguageFromText(transcript));
    }
    onSubmitTranscript(transcript, "demo");
  };

  const orbScale =
    phase === "listening" ? 1 + Math.min(0.18, audioLevel * 0.25) : 1;

  const phaseHeadline = !isLiveSession
    ? "Start Real-Time Conversation"
    : phase === "listening"
    ? t.listeningNow
    : phase === "transcribing"
    ? sttProvider === "wispr"
      ? "Transcribing with Wispr Flow..."
      : sttProvider === "elevenlabs"
      ? "Transcribing with ElevenLabs..."
      : t.processingSpeech
    : phase === "thinking"
    ? "Finding eligible schemes..."
    : phase === "speaking"
    ? "Sahayak is speaking..."
    : "Conversation Active";

  const phaseSubtext = !isLiveSession
    ? "Tap once to talk hands-free. Sahayak greets you, listens automatically, and finds schemes you qualify for."
    : phase === "listening"
    ? "Speak naturally — Sahayak detects when you pause, or tap the orb to send now."
    : phase === "speaking"
    ? "Tap the orb anytime to interrupt and speak."
    : "Hands-free conversation is active — listening resumes automatically.";

  const combinedError = voiceError || localError;

  return (
    <section className="bg-white rounded-2xl shadow-sm border border-stone-200/90 p-4 mt-4">
      {/* Mode Toggle Tabs */}
      <div
        role="tablist"
        aria-label="Voice input mode"
        className="grid grid-cols-2 gap-2 bg-stone-100 p-1.5 rounded-xl"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeMode === "mic"}
          onClick={() => onModeChange("mic")}
          className={`min-h-[48px] px-3 py-2 rounded-lg text-base font-bold flex items-center justify-center gap-2 transition-all ${
            activeMode === "mic"
              ? "bg-[#0F2942] text-white shadow-sm"
              : "text-[#0F2942] hover:bg-stone-200/70"
          }`}
        >
          <PhoneCall className="w-5 h-5 shrink-0" />
          <span className="truncate">Live Voice Chat</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeMode === "wispr"}
          onClick={() => {
            if (isLiveSession) {
              onEndLiveConversation();
            }
            onModeChange("wispr");
            if (dictationText.trim()) {
              onDetectedLanguageChange(detectLanguageFromText(dictationText));
            }
          }}
          className={`min-h-[48px] px-3 py-2 rounded-lg text-base font-bold flex items-center justify-center gap-2 transition-all ${
            activeMode === "wispr"
              ? "bg-[#0F2942] text-white shadow-sm"
              : "text-[#0F2942] hover:bg-stone-200/70"
          }`}
        >
          <Keyboard className="w-5 h-5 shrink-0" />
          <span className="truncate">{t.tabWisprDictation}</span>
        </button>
      </div>

      {/* Tab 1: Real-Time Hands-Free Conversation */}
      {activeMode === "mic" && (
        <div className="pt-6 pb-2 flex flex-col items-center text-center">
          <div className="relative flex items-center justify-center">
            {phase === "listening" && (
              <span
                aria-hidden="true"
                className="absolute w-36 h-36 rounded-full bg-red-400/25 transition-transform duration-100"
                style={{ transform: `scale(${orbScale + 0.12})` }}
              />
            )}
            <button
              type="button"
              onClick={isLiveSession ? onOrbTapDuringSession : onStartLiveConversation}
              aria-label={phaseHeadline}
              style={{ transform: `scale(${orbScale})` }}
              className={`relative z-10 w-32 h-32 rounded-full flex flex-col items-center justify-center text-white font-bold shadow-lg transition-all select-none ${
                !isLiveSession
                  ? "bg-[#D97706] hover:bg-[#B45309] animate-mic-pulse"
                  : phase === "listening"
                  ? "bg-red-600 hover:bg-red-700 ring-8 ring-red-200"
                  : phase === "speaking"
                  ? "bg-emerald-700 hover:bg-emerald-800 ring-8 ring-emerald-200"
                  : "bg-[#0F2942] cursor-wait"
              }`}
            >
              {phase === "transcribing" || phase === "thinking" ? (
                <Loader2 className="w-12 h-12 animate-spin" />
              ) : phase === "speaking" ? (
                <Volume2 className="w-12 h-12 animate-pulse" />
              ) : isLiveSession ? (
                <Mic className="w-12 h-12" />
              ) : (
                <PhoneCall className="w-11 h-11" />
              )}
            </button>
          </div>

          <p className="mt-4 text-xl font-extrabold text-[#0F2942]">{phaseHeadline}</p>
          <p className="mt-1 text-sm text-slate-600 max-w-sm leading-snug">{phaseSubtext}</p>

          {isLiveSession && (
            <button
              type="button"
              onClick={onEndLiveConversation}
              className="mt-4 min-h-[44px] px-5 py-2 rounded-full bg-red-50 hover:bg-red-100 border border-red-300 text-red-800 text-sm font-bold flex items-center gap-2 transition-colors"
            >
              <PhoneOff className="w-4 h-4" />
              <span>End Conversation</span>
            </button>
          )}

          {interimText && (
            <div className="mt-4 w-full bg-amber-50 border border-amber-200 rounded-xl p-3 text-left">
              <span className="text-xs font-bold uppercase tracking-wide text-amber-800 block">
                {t.interimLabel}
              </span>
              <p className="text-base font-medium text-[#0F2942] mt-0.5">{interimText}</p>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Wispr Flow Dictation */}
      {activeMode === "wispr" && (
        <form onSubmit={handleManualDictationSubmit} className="pt-4">
          <div className="bg-amber-50/80 border border-amber-200 rounded-xl p-3 mb-3 flex items-start gap-2.5">
            <Sparkles className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
            <p className="text-base text-[#0F2942] leading-snug font-medium">
              {t.wisprDictationHint}
            </p>
          </div>

          <textarea
            ref={textareaRef}
            value={dictationText}
            onChange={(e) => {
              const value = e.target.value;
              setDictationText(value);
              if (value.trim()) {
                onDetectedLanguageChange(detectLanguageFromText(value));
              }
            }}
            rows={4}
            placeholder={t.wisprTextareaPlaceholder}
            className="w-full min-h-[128px] p-4 rounded-xl border-2 border-slate-300 bg-[#FAF9F6] text-lg text-[#0F2942] placeholder:text-slate-400 focus:border-[#D97706] focus:bg-white transition-colors"
          />

          <div className="mt-2 flex items-center justify-between gap-3 flex-wrap">
            <span className="text-sm text-slate-600 font-medium">
              {pendingAutoSubmit ? t.autoSubmitCountdown : ""}
            </span>

            <button
              type="submit"
              disabled={isLoading}
              className="min-h-[48px] px-6 py-3 rounded-xl bg-[#D97706] hover:bg-[#B45309] disabled:opacity-60 text-white text-base font-bold flex items-center gap-2 shadow-sm ml-auto"
            >
              {isLoading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <Send className="w-5 h-5" />
              )}
              <span>{isLoading ? t.searchingBtn : t.findSchemesBtn}</span>
            </button>
          </div>
        </form>
      )}

      {combinedError && (
        <div
          role="alert"
          className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm font-medium"
        >
          {combinedError}
        </div>
      )}

      {/* Quick Demo Voice Chips for 1-click evaluation */}
      <div className="mt-5 pt-4 border-t border-stone-200">
        <p className="text-sm font-bold text-slate-600 mb-2.5">{t.quickDemosTitle}</p>
        <div className="flex flex-wrap gap-2">
          {t.demoChips.map((chip) => (
            <button
              key={chip.label}
              type="button"
              disabled={isLoading}
              onClick={() => handleDemoClick(chip.transcript)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-[#FAF9F6] hover:bg-amber-50 border border-stone-300 hover:border-amber-400 text-left text-sm font-semibold text-[#0F2942] transition-colors disabled:opacity-50"
            >
              “{chip.label}”
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

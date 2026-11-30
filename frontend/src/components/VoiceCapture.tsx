import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Keyboard, Sparkles, Loader2, Send } from "lucide-react";
import { LANGUAGE_LOCALES, Translations } from "../i18n";
import { InputMode, LanguageCode, SpeechRecognitionLike, WisprMode } from "../types";
import {
  startWav16kRecording,
  transcribeWithWisprEndpoint,
  WavRecordingSession,
} from "../utils/audioRecorder";
import { detectLanguageFromText } from "../utils/languageDetector";

interface VoiceCaptureProps {
  activeMode: InputMode;
  onModeChange: (mode: InputMode) => void;
  language: LanguageCode;
  onDetectedLanguageChange: (lang: LanguageCode) => void;
  wisprMode: WisprMode;
  isLoading: boolean;
  onSubmitTranscript: (transcript: string) => void;
  t: Translations;
}

export const VoiceCapture: React.FC<VoiceCaptureProps> = ({
  activeMode,
  onModeChange,
  language,
  onDetectedLanguageChange,
  wisprMode,
  isLoading,
  onSubmitTranscript,
  t,
}) => {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [dictationText, setDictationText] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [pendingAutoSubmit, setPendingAutoSubmit] = useState(false);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const wavSessionRef = useRef<WavRecordingSession | null>(null);
  const finalSpeechRef = useRef<string>("");
  const lastSubmittedDictationRef = useRef<string>("");
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const SpeechRecConstructor =
    typeof window !== "undefined"
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : undefined;
  const hasBrowserSpeech = Boolean(SpeechRecConstructor);

  // Stop active listening when switching tabs or unmounting
  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      wavSessionRef.current?.cancel();
    };
  }, []);

  // Auto-focus textarea when switching to Wispr Flow Dictation tab
  useEffect(() => {
    if (activeMode === "wispr") {
      textareaRef.current?.focus();
    }
  }, [activeMode]);

  // 1.5s pause auto-submit for Wispr Flow Dictation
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
        onSubmitTranscript(trimmed);
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [dictationText, activeMode, isLoading, onDetectedLanguageChange, onSubmitTranscript]);

  const startBrowserSpeech = () => {
    if (!SpeechRecConstructor) {
      setVoiceError(t.noSpeechSupportHint);
      return;
    }

    setVoiceError(null);
    setInterimText("");
    finalSpeechRef.current = "";

    const recognition = new SpeechRecConstructor();
    recognition.lang = LANGUAGE_LOCALES[language];
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let interim = "";
      let finalChunk = "";
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const text = result[0]?.transcript || "";
        if (result.isFinal) {
          finalChunk += ` ${text}`;
        } else {
          interim += ` ${text}`;
        }
      }
      if (finalChunk.trim()) {
        finalSpeechRef.current = `${finalSpeechRef.current} ${finalChunk}`.trim();
      }
      setInterimText(`${finalSpeechRef.current} ${interim}`.trim());
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setVoiceError(t.micPermissionError);
      } else if (event.error !== "aborted" && event.error !== "no-speech") {
        setVoiceError(t.noSpeechSupportHint);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      recognitionRef.current = null;
      const captured = finalSpeechRef.current.trim();
      if (captured) {
        setInterimText("");
        onSubmitTranscript(captured);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError(t.micPermissionError);
    }
  };

  const handleToggleMic = async () => {
    if (isLoading || isTranscribing) return;
    setVoiceError(null);

    // Stop active recording / speech recognition
    if (isListening) {
      if (wavSessionRef.current) {
        setIsListening(false);
        setIsTranscribing(true);
        const session = wavSessionRef.current;
        wavSessionRef.current = null;

        try {
          const base64Wav = await session.stop();
          const resp = await transcribeWithWisprEndpoint(base64Wav, language);
          if (resp.status === "ok" && resp.transcript) {
            onSubmitTranscript(resp.transcript);
            setIsTranscribing(false);
            return;
          }
          // Seamless fallback if Wispr returns key_not_set or fails
          if (finalSpeechRef.current.trim()) {
            onSubmitTranscript(finalSpeechRef.current.trim());
          } else {
            setVoiceError(resp.message || t.noSpeechSupportHint);
          }
        } catch {
          setVoiceError(t.micPermissionError);
        } finally {
          setIsTranscribing(false);
          recognitionRef.current?.abort();
          recognitionRef.current = null;
        }
        return;
      }

      recognitionRef.current?.stop();
      return;
    }

    // Start recording: if Wispr API is active, record 16kHz WAV (and also preview via SpeechRecognition if available)
    if (wisprMode === "api") {
      try {
        finalSpeechRef.current = "";
        setInterimText("");
        wavSessionRef.current = await startWav16kRecording();
        setIsListening(true);
        return;
      } catch {
        // Fallback to browser SpeechRecognition if getUserMedia fails
        startBrowserSpeech();
        return;
      }
    }

    // Default zero-key mode: browser SpeechRecognition
    startBrowserSpeech();
  };

  const handleManualDictationSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = dictationText.trim();
    if (!trimmed) {
      setVoiceError(t.emptyPromptWarning);
      return;
    }
    setVoiceError(null);
    setPendingAutoSubmit(false);
    lastSubmittedDictationRef.current = trimmed;
    onDetectedLanguageChange(detectLanguageFromText(trimmed));
    onSubmitTranscript(trimmed);
  };

  const handleDemoClick = (transcript: string) => {
    setVoiceError(null);
    if (activeMode === "wispr") {
      lastSubmittedDictationRef.current = transcript;
      setDictationText(transcript);
      onDetectedLanguageChange(detectLanguageFromText(transcript));
    }
    onSubmitTranscript(transcript);
  };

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
          <Mic className="w-5 h-5 shrink-0" />
          <span className="truncate">{t.tabTapSpeak}</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeMode === "wispr"}
          onClick={() => {
            if (isListening) {
              recognitionRef.current?.abort();
              wavSessionRef.current?.cancel();
              setIsListening(false);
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

      {/* Tab 1: Giant Tap & Speak Microphone */}
      {activeMode === "mic" && (
        <div className="pt-6 pb-2 flex flex-col items-center text-center">
          <button
            type="button"
            onClick={handleToggleMic}
            disabled={isLoading || isTranscribing || (!hasBrowserSpeech && wisprMode !== "api")}
            aria-label={isListening ? t.tapToStop : t.tapToSpeak}
            className={`w-32 h-32 rounded-full flex flex-col items-center justify-center text-white font-bold shadow-lg transition-all select-none ${
              isListening
                ? "bg-red-600 hover:bg-red-700 ring-8 ring-red-200 scale-105"
                : isLoading || isTranscribing
                ? "bg-amber-600/80 cursor-wait"
                : !hasBrowserSpeech && wisprMode !== "api"
                ? "bg-stone-400 cursor-not-allowed"
                : "bg-[#D97706] hover:bg-[#B45309] animate-mic-pulse"
            }`}
          >
            {isLoading || isTranscribing ? (
              <Loader2 className="w-12 h-12 animate-spin" />
            ) : isListening ? (
              <Square className="w-11 h-11 fill-current" />
            ) : (
              <Mic className="w-12 h-12" />
            )}
          </button>

          <p className="mt-4 text-xl font-extrabold text-[#0F2942]">
            {isLoading || isTranscribing
              ? t.processingSpeech
              : isListening
              ? t.listeningNow
              : t.tapToSpeak}
          </p>

          <p className="mt-1 text-base text-slate-600 max-w-sm">
            {isListening
              ? t.tapToStop
              : hasBrowserSpeech || wisprMode === "api"
              ? t.browserVoiceHint
              : t.noSpeechSupportHint}
          </p>

          {interimText && (
            <div className="mt-4 w-full bg-amber-50 border border-amber-200 rounded-xl p-3 text-left">
              <span className="text-xs font-bold uppercase tracking-wide text-amber-800 block">
                {t.interimLabel}
              </span>
              <p className="text-lg font-medium text-[#0F2942] mt-0.5">{interimText}</p>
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

      {voiceError && (
        <div
          role="alert"
          className="mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-base font-medium"
        >
          {voiceError}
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
              className="min-h-[48px] px-4 py-2 rounded-xl bg-[#FAF9F6] hover:bg-amber-50 border border-stone-300 hover:border-amber-400 text-left text-base font-semibold text-[#0F2942] transition-colors disabled:opacity-50"
            >
              “{chip.label}”
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};

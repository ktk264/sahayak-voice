import React, { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { HeaderBar } from "./components/HeaderBar";
import { ProfileAndAssistant, RemovableSlot } from "./components/ProfileAndAssistant";
import { SchemeCard } from "./components/SchemeCard";
import { VoiceCapture } from "./components/VoiceCapture";
import { LANGUAGE_LOCALES, TRANSLATIONS } from "./i18n";
import {
  AnalyzeResponse,
  ConfigResponse,
  InputMode,
  LanguageCode,
  SchemeItem,
  UserProfile,
  WisprMode,
} from "./types";
import { speakText, stopSpeaking } from "./utils/audioRecorder";
import { detectLanguageFromText } from "./utils/languageDetector";

const EMPTY_PROFILE: UserProfile = {
  age: null,
  state: null,
  gender: null,
  category: null,
  keywords: [],
};

export const App: React.FC = () => {
  const [activeMode, setActiveMode] = useState<InputMode>("mic");
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [wisprMode, setWisprMode] = useState<WisprMode>("key_not_set");
  const [isMuted, setIsMuted] = useState(false);

  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [lastTranscript, setLastTranscript] = useState("");
  const [followUpQuestion, setFollowUpQuestion] = useState<string | null>(null);
  const [spokenSummary, setSpokenSummary] = useState("");
  const [schemes, setSchemes] = useState<SchemeItem[]>([]);
  const [checkedDocsByScheme, setCheckedDocsByScheme] = useState<
    Record<number, Record<string, boolean>>
  >({});

  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const t = TRANSLATIONS[language];

  // Fetch Wispr Flow configuration status from backend on mount
  useEffect(() => {
    let active = true;
    fetch("/api/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ConfigResponse | null) => {
        if (active && data?.wispr_mode) {
          setWisprMode(data.wispr_mode);
        }
      })
      .catch(() => {
        // Default safely to key_not_set local voice mode
      });
    return () => {
      active = false;
      stopSpeaking();
    };
  }, []);

  const triggerSpeech = useCallback(
    (text: string, langCode: LanguageCode) => {
      if (isMuted || !text.trim()) return;
      speakText(
        text,
        LANGUAGE_LOCALES[langCode],
        () => setIsSpeaking(true),
        () => setIsSpeaking(false)
      );
    },
    [isMuted]
  );

  const runAnalyze = useCallback(
    async (
      transcriptText: string,
      requestLang: LanguageCode | "auto",
      fallbackUiLang: LanguageCode,
      currentProfile: UserProfile,
      autoSpeak = true
    ) => {
      setIsLoading(true);
      setError(null);

      try {
        const response = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            transcript: transcriptText,
            language: requestLang,
            current_profile: currentProfile,
          }),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = (await response.json()) as AnalyzeResponse;
        const resolvedLang: LanguageCode = data.detected_language ?? fallbackUiLang;

        setLanguage(resolvedLang);
        setProfile(data.profile);
        setFollowUpQuestion(data.follow_up_question);
        setSpokenSummary(data.spoken_summary);
        setSchemes(data.schemes || []);

        const utterance = (data.spoken_summary || data.follow_up_question || "").trim();
        if (autoSpeak && utterance) {
          triggerSpeech(utterance, resolvedLang);
        }
      } catch {
        setError(TRANSLATIONS[fallbackUiLang].errorGeneric);
      } finally {
        setIsLoading(false);
      }
    },
    [triggerSpeech]
  );

  const handleDetectedLanguageChange = useCallback((detectedLang: LanguageCode) => {
    setLanguage((prev) => (prev === detectedLang ? prev : detectedLang));
  }, []);

  const handleSubmitTranscript = useCallback(
    (transcriptText: string) => {
      const cleaned = transcriptText.trim();
      if (!cleaned) return;
      setLastTranscript(cleaned);

      if (activeMode === "wispr") {
        const detectedLang = detectLanguageFromText(cleaned);
        setLanguage(detectedLang);
        void runAnalyze(cleaned, "auto", detectedLang, profile, true);
      } else {
        void runAnalyze(cleaned, language, language, profile, true);
      }
    },
    [activeMode, language, profile, runAnalyze]
  );

  const handleSelectLanguage = (newLang: LanguageCode) => {
    stopSpeaking();
    setIsSpeaking(false);
    setLanguage(newLang);

    const hasActiveProfile =
      profile.age !== null ||
      Boolean(profile.state) ||
      Boolean(profile.gender) ||
      Boolean(profile.category && profile.category !== "general") ||
      profile.keywords.length > 0;

    if (hasActiveProfile) {
      void runAnalyze("", newLang, newLang, profile, false);
    }
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      if (next) {
        stopSpeaking();
        setIsSpeaking(false);
      }
      return next;
    });
  };

  const handleRemoveSlot = (slot: RemovableSlot) => {
    const updated: UserProfile = {
      ...profile,
      [slot]: null,
      keywords: slot === "category" ? [] : profile.keywords,
    };

    const hasRemaining =
      updated.age !== null ||
      Boolean(updated.state) ||
      Boolean(updated.gender) ||
      Boolean(updated.category && updated.category !== "general") ||
      updated.keywords.length > 0;

    if (!hasRemaining) {
      handleReset();
      return;
    }

    setProfile(updated);
    void runAnalyze("", language, language, updated, false);
  };

  const handleReset = () => {
    stopSpeaking();
    setIsSpeaking(false);
    setProfile(EMPTY_PROFILE);
    setLastTranscript("");
    setFollowUpQuestion(null);
    setSpokenSummary("");
    setSchemes([]);
    setError(null);
  };

  const handleReplaySpeech = () => {
    const text = (spokenSummary || followUpQuestion || "").trim();
    if (!text) return;
    speakText(
      text,
      LANGUAGE_LOCALES[language],
      () => setIsSpeaking(true),
      () => setIsSpeaking(false)
    );
  };

  const handleStopSpeech = () => {
    stopSpeaking();
    setIsSpeaking(false);
  };

  const handleReadCard = (text: string) => {
    if (isMuted) {
      setIsMuted(false);
    }
    speakText(
      text,
      LANGUAGE_LOCALES[language],
      () => setIsSpeaking(true),
      () => setIsSpeaking(false)
    );
  };

  const handleToggleDoc = (schemeId: number, docLabel: string) => {
    setCheckedDocsByScheme((prev) => {
      const schemeDocs = prev[schemeId] || {};
      return {
        ...prev,
        [schemeId]: {
          ...schemeDocs,
          [docLabel]: !schemeDocs[docLabel],
        },
      };
    });
  };

  return (
    <div className="min-h-screen bg-[#EFECE6] flex justify-center">
      <div className="w-full max-w-md min-h-screen bg-[#FAF9F6] shadow-xl flex flex-col">
        <HeaderBar
          activeMode={activeMode}
          language={language}
          onSelectLanguage={handleSelectLanguage}
          wisprMode={wisprMode}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          t={t}
        />

        <main className="flex-1 px-4 pb-6">
          <VoiceCapture
            activeMode={activeMode}
            onModeChange={setActiveMode}
            language={language}
            onDetectedLanguageChange={handleDetectedLanguageChange}
            wisprMode={wisprMode}
            isLoading={isLoading}
            onSubmitTranscript={handleSubmitTranscript}
            t={t}
          />

          {error && (
            <div
              role="alert"
              className="mt-4 p-4 rounded-2xl bg-red-50 border border-red-200 text-red-900 text-base font-semibold"
            >
              {error}
            </div>
          )}

          <ProfileAndAssistant
            profile={profile}
            lastTranscript={lastTranscript}
            followUpQuestion={followUpQuestion}
            spokenSummary={spokenSummary}
            isSpeaking={isSpeaking}
            onRemoveSlot={handleRemoveSlot}
            onReset={handleReset}
            onReplaySpeech={handleReplaySpeech}
            onStopSpeech={handleStopSpeech}
            t={t}
          />

          {/* Grounded Scheme Cards */}
          <section className="mt-5">
            {schemes.length > 0 ? (
              <>
                <h2 className="text-lg font-extrabold text-[#0F2942] mb-3">
                  {t.matchingSchemesHeading} ({schemes.length})
                </h2>
                <div className="space-y-4">
                  {schemes.map((scheme) => (
                    <SchemeCard
                      key={scheme.id}
                      scheme={scheme}
                      checkedDocs={checkedDocsByScheme[scheme.id] || {}}
                      onToggleDoc={handleToggleDoc}
                      onReadAloud={handleReadCard}
                      t={t}
                    />
                  ))}
                </div>
              </>
            ) : (
              !lastTranscript && (
                <div className="mt-2 bg-white/80 border border-dashed border-stone-300 rounded-2xl p-5 text-center text-base text-slate-600 font-medium">
                  {t.noSchemesYet}
                </div>
              )
            )}
          </section>
        </main>

        <footer className="px-4 py-4 border-t border-stone-200 bg-white/70 text-center">
          <p className="text-sm text-slate-600 flex items-center justify-center gap-1.5 leading-snug">
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
            <span>{t.disclaimer}</span>
          </p>
        </footer>
      </div>
    </div>
  );
};

export default App;

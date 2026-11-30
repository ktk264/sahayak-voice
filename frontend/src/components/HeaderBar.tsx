import React from "react";
import { Volume2, VolumeX, Radio, Sparkles, AudioWaveform } from "lucide-react";
import { LANGUAGE_OPTIONS, Translations } from "../i18n";
import { InputMode, LanguageCode, SttProvider, TtsProvider, VoiceEngine } from "../types";

interface HeaderBarProps {
  activeMode: InputMode;
  language: LanguageCode;
  onSelectLanguage: (lang: LanguageCode) => void;
  voiceEngine: VoiceEngine;
  sttProvider: SttProvider;
  ttsProvider: TtsProvider;
  isMuted: boolean;
  onToggleMute: () => void;
  t: Translations;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  activeMode,
  language,
  onSelectLanguage,
  voiceEngine,
  sttProvider,
  ttsProvider,
  isMuted,
  onToggleMute,
  t,
}) => {
  const currentLangLabel =
    LANGUAGE_OPTIONS.find((opt) => opt.code === language)?.nativeLabel ?? "English";

  const badgeConfig =
    voiceEngine === "wispr" || sttProvider === "wispr"
      ? {
          style: "bg-emerald-500/20 border-emerald-400/50 text-emerald-200",
          icon: <Sparkles className="w-3.5 h-3.5 text-emerald-300" />,
          label:
            ttsProvider === "elevenlabs"
              ? "Wispr Flow STT + ElevenLabs Voice"
              : t.wisprApiBadge,
        }
      : voiceEngine === "elevenlabs_agent"
      ? {
          style: "bg-sky-500/20 border-sky-300/50 text-sky-100",
          icon: <AudioWaveform className="w-3.5 h-3.5 text-sky-300" />,
          label: "ElevenLabs AI Agent (Wispr Priority Ready)",
        }
      : sttProvider === "elevenlabs"
      ? {
          style: "bg-sky-500/20 border-sky-300/50 text-sky-100",
          icon: <AudioWaveform className="w-3.5 h-3.5 text-sky-300" />,
          label: "ElevenLabs Live Voice (Wispr Priority Ready)",
        }
      : {
          style: "bg-amber-500/15 border-amber-300/40 text-amber-100",
          icon: <Radio className="w-3.5 h-3.5 text-amber-300" />,
          label: t.localVoiceBadge,
        };

  return (
    <header className="bg-[#0F2942] text-white px-4 pt-4 pb-3 rounded-b-2xl shadow-md">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-extrabold tracking-tight leading-none">
              {t.brandEnglish}{" "}
              <span className="text-amber-300 font-bold">/ {t.brandNative}</span>
            </h1>
          </div>
          <p className="text-sm text-slate-200 mt-1 leading-snug">{t.tagline}</p>
        </div>

        <button
          type="button"
          onClick={onToggleMute}
          aria-label={isMuted ? t.unmuteTts : t.muteTts}
          title={isMuted ? t.unmuteTts : t.muteTts}
          className={`shrink-0 min-h-[48px] min-w-[48px] px-3 rounded-xl flex items-center justify-center gap-1.5 text-sm font-semibold transition-colors border ${
            isMuted
              ? "bg-slate-800 border-slate-600 text-slate-300 hover:bg-slate-700"
              : "bg-amber-500/20 border-amber-400/50 text-amber-200 hover:bg-amber-500/30"
          }`}
        >
          {isMuted ? (
            <VolumeX className="w-5 h-5 shrink-0" />
          ) : (
            <Volume2 className="w-5 h-5 shrink-0" />
          )}
          <span className="sr-only sm:not-sr-only">
            {isMuted ? t.unmuteTts : t.muteTts}
          </span>
        </button>
      </div>

      {/* Honest voice engine priority status pill */}
      <div className="mt-2.5 flex items-center gap-2 flex-wrap">
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border ${badgeConfig.style}`}
        >
          {badgeConfig.icon}
          <span>{badgeConfig.label}</span>
        </span>
      </div>

      {/* Language mode indicator: auto-detection badge in Wispr mode, manual pills in Live Mic mode */}
      {activeMode === "wispr" ? (
        <div
          aria-label="Automatic language detection"
          className="mt-3 flex items-center gap-2 flex-wrap pb-1"
        >
          <span className="inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-full text-sm font-semibold bg-emerald-500/20 border border-emerald-400/50 text-emerald-100">
            <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>Auto-Language (Wispr Flow)</span>
          </span>
          <span className="inline-flex items-center min-h-[38px] px-3.5 py-1.5 rounded-full text-sm font-bold bg-[#D97706] border border-amber-300 text-white shadow-sm">
            Detected: {currentLangLabel}
          </span>
        </div>
      ) : (
        <nav
          aria-label="Language selection"
          className="mt-3 flex items-center gap-2 overflow-x-auto no-scrollbar pb-1"
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                onClick={() => onSelectLanguage(opt.code)}
                className={`shrink-0 min-h-[44px] px-4 py-2 rounded-full text-base font-semibold transition-all border ${
                  active
                    ? "bg-[#D97706] border-amber-300 text-white shadow-sm"
                    : "bg-[#1A3B5C] border-slate-600/70 text-slate-100 hover:bg-[#234B73]"
                }`}
              >
                {opt.nativeLabel}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
};

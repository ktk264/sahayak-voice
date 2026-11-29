import React from "react";
import { RotateCcw, Volume2, Square, X, MessageSquareText, HelpCircle } from "lucide-react";
import { Translations } from "../i18n";
import { UserProfile } from "../types";

export type RemovableSlot = "age" | "state" | "gender" | "category";

interface ProfileAndAssistantProps {
  profile: UserProfile;
  lastTranscript: string;
  followUpQuestion: string | null;
  spokenSummary: string;
  isSpeaking: boolean;
  onRemoveSlot: (slot: RemovableSlot) => void;
  onReset: () => void;
  onReplaySpeech: () => void;
  onStopSpeech: () => void;
  t: Translations;
}

export const ProfileAndAssistant: React.FC<ProfileAndAssistantProps> = ({
  profile,
  lastTranscript,
  followUpQuestion,
  spokenSummary,
  isSpeaking,
  onRemoveSlot,
  onReset,
  onReplaySpeech,
  onStopSpeech,
  t,
}) => {
  const hasAnySlot =
    profile.age !== null ||
    Boolean(profile.state) ||
    Boolean(profile.gender) ||
    Boolean(profile.category && profile.category !== "general");

  const hasConversation = Boolean(lastTranscript || spokenSummary || followUpQuestion || hasAnySlot);

  if (!hasConversation) {
    return null;
  }

  const slotChips: Array<{ key: RemovableSlot; label: string; value: string }> = [];
  if (profile.age !== null) {
    slotChips.push({ key: "age", label: t.ageLabel, value: String(profile.age) });
  }
  if (profile.state) {
    slotChips.push({ key: "state", label: t.stateLabel, value: profile.state });
  }
  if (profile.gender) {
    slotChips.push({ key: "gender", label: t.genderLabel, value: profile.gender });
  }
  if (profile.category && profile.category !== "general") {
    slotChips.push({ key: "category", label: t.categoryLabel, value: profile.category });
  }

  const assistantDisplayText = spokenSummary || followUpQuestion || "";

  return (
    <section className="mt-4 space-y-3">
      {/* Extracted Profile Chips + Start Over */}
      {(slotChips.length > 0 || lastTranscript) && (
        <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2 className="text-base font-extrabold text-[#0F2942] uppercase tracking-wide">
              {t.profileTitle}
            </h2>
            <button
              type="button"
              onClick={onReset}
              className="min-h-[48px] px-3.5 py-2 rounded-xl bg-stone-100 hover:bg-stone-200 text-[#0F2942] text-sm font-bold flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.startOver}</span>
            </button>
          </div>

          {slotChips.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {slotChips.map((chip) => (
                <span
                  key={chip.key}
                  className="inline-flex items-center gap-1.5 pl-3.5 pr-1.5 py-1.5 min-h-[44px] rounded-full bg-emerald-50 border border-emerald-300 text-emerald-950 text-base font-semibold capitalize"
                >
                  <span>
                    <strong className="font-bold">{chip.label}:</strong> {chip.value}
                  </span>
                  <button
                    type="button"
                    onClick={() => onRemoveSlot(chip.key)}
                    aria-label={`Remove ${chip.label}`}
                    className="w-8 h-8 rounded-full hover:bg-emerald-200/80 flex items-center justify-center text-emerald-900 transition-colors"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </span>
              ))}
            </div>
          )}

          {lastTranscript && (
            <div className="mt-3 pt-3 border-t border-stone-100 text-base text-slate-700">
              <span className="font-bold text-[#0F2942]">{t.youSaid}: </span>
              <span>“{lastTranscript}”</span>
            </div>
          )}
        </div>
      )}

      {/* Spoken Follow-Up / Assistant Bubble */}
      {assistantDisplayText && (
        <div className="bg-[#0F2942] text-white rounded-2xl shadow-md p-4 border border-slate-700">
          <div className="flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2">
              {followUpQuestion ? (
                <HelpCircle className="w-5 h-5 text-amber-300 shrink-0" />
              ) : (
                <MessageSquareText className="w-5 h-5 text-emerald-300 shrink-0" />
              )}
              <span className="text-sm font-bold uppercase tracking-wide text-amber-200">
                {t.sahayakSays}
              </span>
            </div>

            <button
              type="button"
              onClick={isSpeaking ? onStopSpeech : onReplaySpeech}
              className="min-h-[48px] px-4 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-sm font-bold flex items-center gap-2 shadow-sm shrink-0"
            >
              {isSpeaking ? (
                <>
                  <Square className="w-4 h-4 fill-current" />
                  <span>{t.stopSpeaking}</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-5 h-5" />
                  <span>{t.listenAgain}</span>
                </>
              )}
            </button>
          </div>

          <p className="text-lg leading-relaxed font-medium text-slate-50">
            {assistantDisplayText}
          </p>

          {followUpQuestion && spokenSummary && !spokenSummary.includes(followUpQuestion) && (
            <div className="mt-3 p-3 rounded-xl bg-amber-500/20 border border-amber-300/40 text-amber-100 text-base font-semibold">
              {followUpQuestion}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

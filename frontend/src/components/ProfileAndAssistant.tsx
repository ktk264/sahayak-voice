import React, { useEffect, useRef } from "react";
import { RotateCcw, Volume2, Square, X, MessageSquareText, User } from "lucide-react";
import { Translations } from "../i18n";
import { ChatMessage, UserProfile } from "../types";

export type RemovableSlot =
  | "age"
  | "state"
  | "gender"
  | "category"
  | "income_level"
  | "social_category";

interface ProfileAndAssistantProps {
  profile: UserProfile;
  messages: ChatMessage[];
  isSpeaking: boolean;
  onRemoveSlot: (slot: RemovableSlot) => void;
  onReset: () => void;
  onReplaySpeech: () => void;
  onStopSpeech: () => void;
  t: Translations;
}

export const ProfileAndAssistant: React.FC<ProfileAndAssistantProps> = ({
  profile,
  messages,
  isSpeaking,
  onRemoveSlot,
  onReset,
  onReplaySpeech,
  onStopSpeech,
  t,
}) => {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length]);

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
  if (profile.income_level) {
    slotChips.push({ key: "income_level", label: "Income", value: profile.income_level });
  }
  if (profile.social_category) {
    slotChips.push({ key: "social_category", label: "Group", value: profile.social_category });
  }

  if (slotChips.length === 0 && messages.length === 0) {
    return null;
  }

  const hasAssistantReply = messages.some((m) => m.role === "assistant");

  return (
    <section className="mt-4 space-y-3">
      {/* Extracted Eligibility Profile Chips */}
      {slotChips.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-stone-200 p-4">
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <h2 className="text-base font-extrabold text-[#0F2942] uppercase tracking-wide">
              {t.profileTitle}
            </h2>
            <button
              type="button"
              onClick={onReset}
              className="min-h-[44px] px-3 py-1.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-[#0F2942] text-sm font-bold flex items-center gap-1.5 transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{t.startOver}</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {slotChips.map((chip) => (
              <span
                key={chip.key}
                className="inline-flex items-center gap-1.5 pl-3.5 pr-1.5 py-1.5 min-h-[42px] rounded-full bg-emerald-50 border border-emerald-300 text-emerald-950 text-sm font-semibold capitalize"
              >
                <span>
                  <strong className="font-bold">{chip.label}:</strong> {chip.value}
                </span>
                <button
                  type="button"
                  onClick={() => onRemoveSlot(chip.key)}
                  aria-label={`Remove ${chip.label}`}
                  className="w-7 h-7 rounded-full hover:bg-emerald-200/80 flex items-center justify-center text-emerald-900 transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Multi-turn Live Conversation Thread */}
      {messages.length > 0 && (
        <div className="bg-white rounded-2xl shadow-sm border border-stone-200 overflow-hidden">
          <div className="bg-[#0F2942] text-white px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquareText className="w-5 h-5 text-amber-300 shrink-0" />
              <span className="text-sm font-bold uppercase tracking-wide text-amber-100">
                {t.sahayakSays} ({messages.length})
              </span>
            </div>

            <div className="flex items-center gap-2">
              {hasAssistantReply && (
                <button
                  type="button"
                  onClick={isSpeaking ? onStopSpeech : onReplaySpeech}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm shrink-0"
                >
                  {isSpeaking ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>{t.stopSpeaking}</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4" />
                      <span>{t.listenAgain}</span>
                    </>
                  )}
                </button>
              )}
              {slotChips.length === 0 && (
                <button
                  type="button"
                  onClick={onReset}
                  aria-label={t.startOver}
                  className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-slate-700 hover:bg-slate-600 text-slate-100 text-xs font-bold flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="p-3.5 space-y-3 max-h-72 overflow-y-auto bg-[#FAF9F6]">
            {messages.map((msg) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={msg.id}
                  className={`flex ${isUser ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-base leading-snug shadow-sm ${
                      isUser
                        ? "bg-amber-100 border border-amber-300 text-[#0F2942] rounded-br-sm"
                        : "bg-[#0F2942] text-slate-50 rounded-bl-sm"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-xs font-bold mb-1 opacity-80">
                      {isUser ? (
                        <>
                          <User className="w-3.5 h-3.5" />
                          <span>{t.youSaid}</span>
                          {msg.provider && (
                            <span className="ml-1 px-1.5 py-0.5 rounded bg-amber-200/80 text-[10px] uppercase">
                              {msg.provider}
                            </span>
                          )}
                        </>
                      ) : (
                        <>
                          <MessageSquareText className="w-3.5 h-3.5 text-amber-300" />
                          <span className="text-amber-200">Sahayak</span>
                        </>
                      )}
                    </div>
                    <p className="font-medium">{msg.content}</p>
                  </div>
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        </div>
      )}
    </section>
  );
};

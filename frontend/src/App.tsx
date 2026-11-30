import React, { useCallback, useEffect, useRef, useState } from "react";
import { Conversation } from "@elevenlabs/client";
import type { Conversation as ElevenLabsConversation } from "@elevenlabs/client";
import { ShieldCheck } from "lucide-react";
import { HeaderBar } from "./components/HeaderBar";
import { ProfileAndAssistant, RemovableSlot } from "./components/ProfileAndAssistant";
import { SchemeCard } from "./components/SchemeCard";
import { VoiceCapture } from "./components/VoiceCapture";
import { LANGUAGE_LOCALES, TRANSLATIONS } from "./i18n";
import {
  AnalyzeResponse,
  ChatMessage,
  ConfigResponse,
  ConversationPhase,
  InputMode,
  LanguageCode,
  SchemeItem,
  SpeechRecognitionLike,
  SttProvider,
  TtsProvider,
  UserProfile,
  VoiceEngine,
} from "./types";
import {
  speakNatural,
  startWav16kRecording,
  stopSpeaking,
  transcribeAudioEndpoint,
  WavRecordingSession,
} from "./utils/audioRecorder";
import { detectLanguageFromText } from "./utils/languageDetector";

const EMPTY_PROFILE: UserProfile = {
  age: null,
  state: null,
  gender: null,
  category: null,
  income_level: null,
  social_category: null,
  keywords: [],
};

const makeId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

const SESSION_STORAGE_KEY = "sahayak_session_id";

const getOrCreateSessionId = (): string => {
  if (typeof window === "undefined") return makeId();
  const existing = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
  if (existing) return existing;
  const fresh = `sess-${makeId()}`;
  window.sessionStorage.setItem(SESSION_STORAGE_KEY, fresh);
  return fresh;
};

const createFreshSessionId = (): string => {
  const fresh = `sess-${makeId()}`;
  if (typeof window !== "undefined") {
    window.sessionStorage.setItem(SESSION_STORAGE_KEY, fresh);
  }
  return fresh;
};

export const App: React.FC = () => {
  const [activeMode, setActiveMode] = useState<InputMode>("mic");
  const [language, setLanguage] = useState<LanguageCode>("en");
  const [voiceEngine, setVoiceEngine] = useState<VoiceEngine>("browser");
  const [sttProvider, setSttProvider] = useState<SttProvider>("browser");
  const [ttsProvider, setTtsProvider] = useState<TtsProvider>("browser");
  const [isMuted, setIsMuted] = useState(false);

  const [isLiveSession, setIsLiveSession] = useState(false);
  const [phase, setPhase] = useState<ConversationPhase>("idle");
  const [audioLevel, setAudioLevel] = useState(0);
  const [interimText, setInterimText] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const [profile, setProfile] = useState<UserProfile>(EMPTY_PROFILE);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [schemes, setSchemes] = useState<SchemeItem[]>([]);
  const [checkedDocsByScheme, setCheckedDocsByScheme] = useState<
    Record<number, Record<string, boolean>>
  >({});

  const [isLoading, setIsLoading] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Refs to keep continuous voice loop free of stale closures
  const sessionIdRef = useRef<string>(getOrCreateSessionId());
  const isLiveSessionRef = useRef(false);
  const activeModeRef = useRef<InputMode>("mic");
  const voiceEngineRef = useRef<VoiceEngine>("browser");
  const languageRef = useRef<LanguageCode>("en");
  const sttProviderRef = useRef<SttProvider>("browser");
  const ttsProviderRef = useRef<TtsProvider>("browser");
  const isMutedRef = useRef(false);
  const profileRef = useRef<UserProfile>(EMPTY_PROFILE);
  const messagesRef = useRef<ChatMessage[]>([]);
  const schemesRef = useRef<SchemeItem[]>([]);

  const elConversationRef = useRef<ElevenLabsConversation | null>(null);
  const elAgentIdRef = useRef<string | null>(null);
  const wavSessionRef = useRef<WavRecordingSession | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const finalSpeechRef = useRef<string>("");

  activeModeRef.current = activeMode;
  voiceEngineRef.current = voiceEngine;
  languageRef.current = language;
  sttProviderRef.current = sttProvider;
  ttsProviderRef.current = ttsProvider;
  isMutedRef.current = isMuted;
  profileRef.current = profile;
  messagesRef.current = messages;
  schemesRef.current = schemes;

  const t = TRANSLATIONS[language];

  const stopActiveCapture = useCallback(() => {
    if (wavSessionRef.current) {
      wavSessionRef.current.cancel();
      wavSessionRef.current = null;
    }
    if (recognitionRef.current) {
      recognitionRef.current.abort();
      recognitionRef.current = null;
    }
    setAudioLevel(0);
    setInterimText("");
  }, []);

  // Fetch voice provider priority and restore any active session memory on mount
  useEffect(() => {
    let active = true;
    fetch("/api/config")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ConfigResponse | null) => {
        if (!active || !data) return;
        if (data.voice_engine) {
          setVoiceEngine(data.voice_engine);
          voiceEngineRef.current = data.voice_engine;
        }
        if (data.elevenlabs_agent_id) {
          elAgentIdRef.current = data.elevenlabs_agent_id;
        }
        if (data.stt_provider) setSttProvider(data.stt_provider);
        if (data.tts_provider) setTtsProvider(data.tts_provider);
      })
      .catch(() => {
        // Default safely to browser fallback
      });

    fetch(`/api/session/${encodeURIComponent(sessionIdRef.current)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((sess) => {
        if (!active || !sess) return;
        if (sess.language) {
          setLanguage(sess.language as LanguageCode);
          languageRef.current = sess.language as LanguageCode;
        }
        if (sess.profile && Object.keys(sess.profile).length > 0) {
          const restoredProfile: UserProfile = {
            ...EMPTY_PROFILE,
            ...sess.profile,
            keywords: Array.isArray(sess.profile.keywords) ? sess.profile.keywords : [],
          };
          setProfile(restoredProfile);
          profileRef.current = restoredProfile;
        }
        if (Array.isArray(sess.messages) && sess.messages.length > 0) {
          const restoredMsgs: ChatMessage[] = sess.messages.map(
            (m: { role: "user" | "assistant"; content: string }, idx: number) => ({
              id: `restored-${idx}`,
              role: m.role,
              content: m.content,
            })
          );
          setMessages(restoredMsgs);
          messagesRef.current = restoredMsgs;
        }
        if (Array.isArray(sess.schemes) && sess.schemes.length > 0) {
          setSchemes(sess.schemes as SchemeItem[]);
          schemesRef.current = sess.schemes as SchemeItem[];
        }
      })
      .catch(() => {
        // Fresh session
      });

    return () => {
      active = false;
      isLiveSessionRef.current = false;
      if (elConversationRef.current) {
        void elConversationRef.current.endSession().catch(() => undefined);
        elConversationRef.current = null;
      }
      stopActiveCapture();
      stopSpeaking();
    };
  }, [stopActiveCapture]);

  // Forward ref for mutual recursion between listen -> chat -> speak -> listen
  const beginListeningTurnRef = useRef<() => void>(() => {});

  const speakAndMaybeResume = useCallback(
    async (text: string, langCode: LanguageCode, continueAfterSpeech: boolean) => {
      if (!text.trim() || isMutedRef.current) {
        setIsSpeaking(false);
        if (continueAfterSpeech && isLiveSessionRef.current) {
          beginListeningTurnRef.current();
        } else if (!isLiveSessionRef.current) {
          setPhase("idle");
        }
        return;
      }

      setPhase("speaking");
      await speakNatural(
        text,
        langCode,
        LANGUAGE_LOCALES[langCode],
        ttsProviderRef.current,
        () => {
          setIsSpeaking(true);
          setPhase("speaking");
        },
        () => {
          setIsSpeaking(false);
          if (continueAfterSpeech && isLiveSessionRef.current) {
            // Brief natural pause before reopening mic to avoid echo pickup
            window.setTimeout(() => {
              if (isLiveSessionRef.current) {
                beginListeningTurnRef.current();
              }
            }, 350);
          } else {
            if (!continueAfterSpeech) {
              isLiveSessionRef.current = false;
              setIsLiveSession(false);
            }
            setPhase("idle");
          }
        }
      );
    },
    []
  );

  const runChatTurn = useCallback(
    async (
      transcriptText: string,
      requestLang: LanguageCode | "auto",
      fallbackUiLang: LanguageCode,
      currentProfile: UserProfile,
      autoSpeak = true,
      providerLabel?: string,
      sttLanguage?: LanguageCode | null
    ) => {
      const cleaned = transcriptText.trim();
      setIsLoading(true);
      setError(null);
      setVoiceError(null);
      if (isLiveSessionRef.current) {
        setPhase("thinking");
      }

      let updatedHistory = messagesRef.current;
      if (cleaned) {
        const userMsg: ChatMessage = {
          id: makeId(),
          role: "user",
          content: cleaned,
          provider: providerLabel,
        };
        updatedHistory = [...messagesRef.current, userMsg];
        setMessages(updatedHistory);
        messagesRef.current = updatedHistory;
      }

      try {
        const response = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: sessionIdRef.current,
            transcript: cleaned,
            language: requestLang,
            stt_language: sttLanguage ?? null,
            current_profile: currentProfile,
            history: updatedHistory.slice(-12).map((m) => ({
              role: m.role,
              content: m.content,
            })),
            current_schemes: schemesRef.current,
          }),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = (await response.json()) as AnalyzeResponse;
        const resolvedLang: LanguageCode =
          requestLang !== "auto"
            ? requestLang
            : data.detected_language ?? fallbackUiLang;
        const assistantReply = (
          data.reply ||
          data.spoken_summary ||
          data.follow_up_question ||
          ""
        ).trim();

        // Update refs synchronously so back-to-back voice turns never read stale state
        languageRef.current = resolvedLang;
        profileRef.current = data.profile;
        schemesRef.current = data.schemes || [];

        setLanguage(resolvedLang);
        setProfile(data.profile);
        setSchemes(data.schemes || []);

        if (assistantReply) {
          const assistantMsg: ChatMessage = {
            id: makeId(),
            role: "assistant",
            content: assistantReply,
          };
          const nextMsgs = [...updatedHistory, assistantMsg];
          setMessages(nextMsgs);
          messagesRef.current = nextMsgs;
        }

        const shouldContinue =
          isLiveSessionRef.current && data.should_continue_listening !== false;

        if (autoSpeak && assistantReply) {
          void speakAndMaybeResume(assistantReply, resolvedLang, shouldContinue);
        } else if (shouldContinue) {
          beginListeningTurnRef.current();
        } else {
          setPhase("idle");
        }
      } catch {
        setError(TRANSLATIONS[fallbackUiLang].errorGeneric);
        if (isLiveSessionRef.current) {
          setPhase("idle");
        }
      } finally {
        setIsLoading(false);
      }
    },
    [speakAndMaybeResume]
  );

  const handleAudioReadyForStt = useCallback(
    async (base64Wav: string) => {
      if (!base64Wav) {
        if (isLiveSessionRef.current) {
          beginListeningTurnRef.current();
        }
        return;
      }

      setPhase("transcribing");
      setAudioLevel(0);
      const isWisprMode = activeModeRef.current === "wispr";
      const resp = await transcribeAudioEndpoint(
        base64Wav,
        isWisprMode ? "auto" : languageRef.current
      );

      if (resp.status === "ok" && resp.transcript) {
        const prevLang = languageRef.current;
        if (isWisprMode) {
          const sttFallback =
            prevLang !== "en" ? prevLang : resp.detected_language || prevLang;
          const textDetected = detectLanguageFromText(resp.transcript, sttFallback);
          const detectedLang: LanguageCode =
            textDetected !== "en"
              ? textDetected
              : resp.detected_language && prevLang === "en"
              ? resp.detected_language
              : textDetected;
          setLanguage(detectedLang);
          languageRef.current = detectedLang;
          await runChatTurn(
            resp.transcript,
            "auto",
            detectedLang,
            profileRef.current,
            true,
            resp.provider || sttProviderRef.current,
            resp.detected_language || null
          );
        } else {
          // In Mic mode, honor the user's explicit language selection
          await runChatTurn(
            resp.transcript,
            prevLang,
            prevLang,
            profileRef.current,
            true,
            resp.provider || sttProviderRef.current,
            resp.detected_language || null
          );
        }
        return;
      }

      // If API STT returned empty or errored, surface message and keep session recoverable
      setVoiceError(resp.message || TRANSLATIONS[languageRef.current].noSpeechSupportHint);
      if (isLiveSessionRef.current) {
        window.setTimeout(() => {
          if (isLiveSessionRef.current) {
            beginListeningTurnRef.current();
          }
        }, 1200);
      } else {
        setPhase("idle");
      }
    },
    [runChatTurn]
  );

  const startBrowserSpeechTurn = useCallback(() => {
    const SpeechRecConstructor =
      typeof window !== "undefined"
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : undefined;

    if (!SpeechRecConstructor) {
      setVoiceError(TRANSLATIONS[languageRef.current].noSpeechSupportHint);
      isLiveSessionRef.current = false;
      setIsLiveSession(false);
      setPhase("idle");
      return;
    }

    setVoiceError(null);
    setInterimText("");
    finalSpeechRef.current = "";

    const recognition = new SpeechRecConstructor();
    recognition.lang = LANGUAGE_LOCALES[languageRef.current];
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setPhase("listening");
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
      recognitionRef.current = null;
      if (event.error === "not-allowed" || event.error === "service-not-allowed") {
        setVoiceError(TRANSLATIONS[languageRef.current].micPermissionError);
        isLiveSessionRef.current = false;
        setIsLiveSession(false);
        setPhase("idle");
      } else if (event.error === "no-speech" && isLiveSessionRef.current) {
        // Keep listening patiently during a live conversation
        window.setTimeout(() => {
          if (isLiveSessionRef.current) {
            beginListeningTurnRef.current();
          }
        }, 400);
      }
    };

    recognition.onend = () => {
      recognitionRef.current = null;
      const captured = finalSpeechRef.current.trim();
      setInterimText("");
      if (captured) {
        if (activeModeRef.current === "wispr") {
          const detectedLang = detectLanguageFromText(captured, languageRef.current);
          setLanguage(detectedLang);
          languageRef.current = detectedLang;
          void runChatTurn(
            captured,
            "auto",
            detectedLang,
            profileRef.current,
            true,
            "browser"
          );
        } else {
          const selectedLang = languageRef.current;
          void runChatTurn(
            captured,
            selectedLang,
            selectedLang,
            profileRef.current,
            true,
            "browser"
          );
        }
      } else if (isLiveSessionRef.current) {
        window.setTimeout(() => {
          if (isLiveSessionRef.current) {
            beginListeningTurnRef.current();
          }
        }, 400);
      } else {
        setPhase("idle");
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setPhase("idle");
    }
  }, [runChatTurn]);

  const beginListeningTurn = useCallback(() => {
    if (!isLiveSessionRef.current) return;
    stopActiveCapture();
    setVoiceError(null);

    // Priority 1 (Wispr Flow API) or Priority 2 (ElevenLabs Scribe STT):
    // Capture 16kHz WAV with automatic client-side VAD silence detection
    if (sttProviderRef.current === "wispr" || sttProviderRef.current === "elevenlabs") {
      setPhase("listening");
      startWav16kRecording({
        onLevel: (lvl) => setAudioLevel(lvl),
        onAutoComplete: (base64Wav) => {
          wavSessionRef.current = null;
          void handleAudioReadyForStt(base64Wav);
        },
        onNoSpeech: () => {
          wavSessionRef.current = null;
          if (isLiveSessionRef.current) {
            beginListeningTurnRef.current();
          } else {
            setPhase("idle");
          }
        },
      })
        .then((session) => {
          if (!isLiveSessionRef.current) {
            session.cancel();
            return;
          }
          wavSessionRef.current = session;
        })
        .catch(() => {
          // If getUserMedia fails, fall back to browser speech recognition
          startBrowserSpeechTurn();
        });
      return;
    }

    // Priority 3: Browser SpeechRecognition fallback
    startBrowserSpeechTurn();
  }, [handleAudioReadyForStt, startBrowserSpeechTurn, stopActiveCapture]);

  beginListeningTurnRef.current = beginListeningTurn;

  const runGroundedSchemeLookup = useCallback(
    async (params: {
      age?: number;
      state?: string;
      gender?: string;
      category?: string;
      income_level?: string;
      social_category?: string;
      query?: string;
    }) => {
      try {
        const res = await fetch("/api/schemes/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            ...params,
            current_profile: profileRef.current,
          }),
        });
        if (!res.ok) return null;
        const data = (await res.json()) as {
          profile: UserProfile;
          schemes: SchemeItem[];
        };
        if (data.profile) {
          profileRef.current = data.profile;
          setProfile(data.profile);
        }
        if (Array.isArray(data.schemes) && data.schemes.length > 0) {
          schemesRef.current = data.schemes;
          setSchemes(data.schemes);
        }
        return data;
      } catch {
        return null;
      }
    },
    []
  );

  const handleStartLiveConversation = useCallback(async () => {
    setVoiceError(null);
    setError(null);
    stopSpeaking();
    stopActiveCapture();

    isLiveSessionRef.current = true;
    setIsLiveSession(true);

    // Priority 2 (when Wispr Flow API key is not set): ElevenLabs Conversational AI Agent
    if (voiceEngineRef.current === "elevenlabs_agent") {
      setPhase("thinking");
      try {
        await navigator.mediaDevices.getUserMedia({ audio: true });
        let sessionTarget: { signedUrl: string } | { agentId: string } | null = null;

        // Try private signed URL first; if API key lacks convai_write, fall back to public agentId
        const urlRes = await fetch("/api/elevenlabs/signed-url");
        if (urlRes.ok) {
          const { signed_url } = (await urlRes.json()) as { signed_url: string };
          if (signed_url) {
            sessionTarget = { signedUrl: signed_url };
          }
        }
        if (!sessionTarget && elAgentIdRef.current) {
          sessionTarget = { agentId: elAgentIdRef.current };
        }
        if (!sessionTarget) {
          throw new Error("Could not connect to ElevenLabs Agent (missing signedUrl and agentId)");
        }

        const conv = await Conversation.startSession({
          ...sessionTarget,
          connectionType: "websocket",
          clientTools: {
            search_schemes: async (params: {
              age?: number;
              state?: string;
              gender?: string;
              category?: string;
              income_level?: string;
              social_category?: string;
              query?: string;
            }) => {
              const result = await runGroundedSchemeLookup(params || {});
              if (!result || result.schemes.length === 0) {
                return JSON.stringify({
                  matched_count: 0,
                  message:
                    "No exact schemes found yet. Ask the user for their age, Indian state, and what help they need.",
                });
              }
              return JSON.stringify({
                profile: result.profile,
                matched_count: result.schemes.length,
                schemes: result.schemes.map((s, idx) => ({
                  rank: idx + 1,
                  name: s.scheme_name,
                  level: s.level,
                  state: s.state,
                  summary: s.summary,
                  eligibility: s.eligibility_reason,
                  benefits: s.benefits,
                  documents: (s.document_checklist || []).slice(0, 5),
                })),
              });
            },
          },
          onConnect: () => {
            setPhase("listening");
          },
          onDisconnect: () => {
            elConversationRef.current = null;
            isLiveSessionRef.current = false;
            setIsLiveSession(false);
            setIsSpeaking(false);
            setPhase("idle");
          },
          onModeChange: ({ mode }) => {
            if (mode === "speaking") {
              setIsSpeaking(true);
              setPhase("speaking");
            } else {
              setIsSpeaking(false);
              setPhase("listening");
            }
          },
          onMessage: (payload) => {
            const text = (payload.message || "").trim();
            if (!text) return;
            const rawRole =
              (payload as { role?: string; source?: string }).role ??
              (payload as { role?: string; source?: string }).source;
            const role: "user" | "assistant" = rawRole === "user" ? "user" : "assistant";

            if (activeModeRef.current === "wispr") {
              const detected = detectLanguageFromText(text, languageRef.current);
              if (detected !== languageRef.current) {
                languageRef.current = detected;
                setLanguage(detected);
              }
            }

            const newMsg: ChatMessage = {
              id: makeId(),
              role,
              content: text,
              provider: role === "user" ? "elevenlabs" : undefined,
            };
            const nextMsgs = [...messagesRef.current, newMsg];
            messagesRef.current = nextMsgs;
            setMessages(nextMsgs);

            // Auto-update grounded Scheme Cards in the background whenever the user shares details
            if (role === "user") {
              void runGroundedSchemeLookup({ query: text });
            }
          },
          onError: (msg) => {
            setVoiceError(
              typeof msg === "string" && msg ? msg : "ElevenLabs Agent connection error."
            );
          },
        });

        elConversationRef.current = conv;
        if (isMutedRef.current) {
          conv.setVolume({ volume: 0 });
        }
        return;
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Could not start ElevenLabs Agent.";
        setVoiceError(`${message} Falling back to local voice loop.`);
        // Fall through to standard VAD + STT/TTS loop seamlessly
      }
    }

    // Standard real-time loop (Priority 1 Wispr Flow / Priority 3 ElevenLabs STT+TTS / Browser)
    if (messagesRef.current.length === 0) {
      setPhase("thinking");
      try {
        const res = await fetch(
          `/api/greeting?language=${languageRef.current}&session_id=${encodeURIComponent(
            sessionIdRef.current
          )}`
        );
        const data = res.ok ? ((await res.json()) as { greeting: string }) : null;
        const greeting =
          data?.greeting ||
          "Namaste! I am Sahayak. Tell me about yourself or what government help you are looking for, and we can talk step by step.";

        const greetMsg: ChatMessage = {
          id: makeId(),
          role: "assistant",
          content: greeting,
        };
        setMessages([greetMsg]);
        messagesRef.current = [greetMsg];
        void speakAndMaybeResume(greeting, languageRef.current, true);
        return;
      } catch {
        // Proceed straight to listening if greeting fetch fails
      }
    }

    beginListeningTurn();
  }, [beginListeningTurn, runGroundedSchemeLookup, speakAndMaybeResume, stopActiveCapture]);

  const handleEndLiveConversation = useCallback(() => {
    isLiveSessionRef.current = false;
    setIsLiveSession(false);
    if (elConversationRef.current) {
      void elConversationRef.current.endSession().catch(() => undefined);
      elConversationRef.current = null;
    }
    stopActiveCapture();
    stopSpeaking();
    setIsSpeaking(false);
    setPhase("idle");
  }, [stopActiveCapture]);

  const handleOrbTapDuringSession = useCallback(() => {
    // ElevenLabs Agent manages full-duplex audio over its own WebSocket session
    if (elConversationRef.current) {
      return;
    }

    // Barge-in: if Sahayak is speaking, stop TTS and start listening immediately
    if (phase === "speaking") {
      stopSpeaking();
      setIsSpeaking(false);
      beginListeningTurn();
      return;
    }

    // Manual early send while listening
    if (phase === "listening") {
      if (wavSessionRef.current) {
        const session = wavSessionRef.current;
        wavSessionRef.current = null;
        setPhase("transcribing");
        void session.stop().then((b64) => handleAudioReadyForStt(b64));
      } else if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    }
  }, [beginListeningTurn, handleAudioReadyForStt, phase]);

  const handleDetectedLanguageChange = useCallback((detectedLang: LanguageCode) => {
    setLanguage((prev) => (prev === detectedLang ? prev : detectedLang));
  }, []);

  const handleSubmitTranscript = useCallback(
    (transcriptText: string, providerLabel?: string) => {
      const cleaned = transcriptText.trim();
      if (!cleaned) return;
      if (activeMode === "wispr") {
        const detectedLang = detectLanguageFromText(cleaned, languageRef.current);
        setLanguage(detectedLang);
        languageRef.current = detectedLang;
        void runChatTurn(
          cleaned,
          "auto",
          detectedLang,
          profileRef.current,
          true,
          providerLabel
        );
      } else {
        const selectedLang = languageRef.current;
        void runChatTurn(
          cleaned,
          selectedLang,
          selectedLang,
          profileRef.current,
          true,
          providerLabel
        );
      }
    },
    [activeMode, runChatTurn]
  );

  const handleSelectLanguage = (newLang: LanguageCode) => {
    stopSpeaking();
    setIsSpeaking(false);
    languageRef.current = newLang;
    setLanguage(newLang);
  };

  const handleToggleMute = () => {
    setIsMuted((prev) => {
      const next = !prev;
      if (elConversationRef.current) {
        elConversationRef.current.setVolume({ volume: next ? 0 : 1 });
      }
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
      Boolean(updated.income_level) ||
      Boolean(updated.social_category) ||
      updated.keywords.length > 0;

    if (!hasRemaining) {
      handleReset();
      return;
    }

    setProfile(updated);
    void runChatTurn("", language, language, updated, false);
  };

  const handleReset = () => {
    handleEndLiveConversation();
    const oldSession = sessionIdRef.current;
    void fetch(`/api/session/${encodeURIComponent(oldSession)}`, { method: "DELETE" }).catch(
      () => undefined
    );
    sessionIdRef.current = createFreshSessionId();
    setProfile(EMPTY_PROFILE);
    profileRef.current = EMPTY_PROFILE;
    setMessages([]);
    messagesRef.current = [];
    setSchemes([]);
    schemesRef.current = [];
    setError(null);
    setVoiceError(null);
  };

  const handleReplaySpeech = () => {
    const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
    if (!lastAssistant) return;
    void speakAndMaybeResume(lastAssistant.content, language, false);
  };

  const handleStopSpeech = () => {
    stopSpeaking();
    setIsSpeaking(false);
    if (!isLiveSessionRef.current) {
      setPhase("idle");
    }
  };

  const handleReadCard = (text: string) => {
    if (isMuted) {
      setIsMuted(false);
      isMutedRef.current = false;
    }
    void speakAndMaybeResume(text, language, false);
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
          voiceEngine={voiceEngine}
          sttProvider={sttProvider}
          ttsProvider={ttsProvider}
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
            sttProvider={sttProvider}
            isLiveSession={isLiveSession}
            phase={phase}
            audioLevel={audioLevel}
            interimText={interimText}
            voiceError={voiceError}
            isLoading={isLoading}
            onStartLiveConversation={handleStartLiveConversation}
            onEndLiveConversation={handleEndLiveConversation}
            onOrbTapDuringSession={handleOrbTapDuringSession}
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
            messages={messages}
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
              messages.length === 0 && (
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

import { LanguageCode, TranscribeResponse, TtsProvider } from "../types";

export interface WavRecordingSession {
  stop: () => Promise<string>;
  cancel: () => void;
}

export interface VadRecordingOptions {
  /** Called with normalized microphone volume (0..1) for live UI visuals */
  onLevel?: (level: number) => void;
  /** Called automatically when user finishes speaking (silence after speech) */
  onAutoComplete?: (base64Wav: string) => void;
  /** Called if no speech was detected before idle timeout */
  onNoSpeech?: () => void;
  /** RMS volume threshold above which speech is detected (default 0.018) */
  speechThreshold?: number;
  /** Milliseconds of silence after speech before auto-submitting (default 1400ms) */
  silenceMs?: number;
  /** Maximum utterance duration in ms (default 16000ms) */
  maxDurationMs?: number;
  /** Maximum wait time before any speech starts (default 12000ms) */
  idleTimeoutMs?: number;
}

// Track active TTS audio element / fetch so stopSpeaking() cancels both ElevenLabs & browser TTS
let activeAudioEl: HTMLAudioElement | null = null;
let activeAudioUrl: string | null = null;
let activeTtsAbort: AbortController | null = null;

const LANGUAGE_LOCALE_MAP: Record<LanguageCode, string> = {
  en: "en-IN",
  hi: "hi-IN",
  mr: "mr-IN",
  bn: "bn-IN",
  ta: "ta-IN",
};

function resolveBcp47Locale(languageOrLocale: string): string {
  const cleaned = (languageOrLocale || "en").trim();
  const base = cleaned.toLowerCase().split("-")[0].split("_")[0] as LanguageCode;
  if (base in LANGUAGE_LOCALE_MAP) {
    return LANGUAGE_LOCALE_MAP[base];
  }
  return cleaned || "en-IN";
}

// Warm up browser voice list early so speechSynthesis.getVoices() is populated when needed
if (typeof window !== "undefined" && "speechSynthesis" in window) {
  window.speechSynthesis.getVoices();
}

/**
 * Downsamples Float32 PCM audio from sourceSampleRate to 16000 Hz mono Int16 WAV base64.
 */
function encodeWav16kBase64(chunks: Float32Array[], sourceSampleRate: number): string {
  const totalSamples = chunks.reduce((acc, arr) => acc + arr.length, 0);
  if (totalSamples === 0) return "";
  const merged = new Float32Array(totalSamples);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.length;
  }

  const targetRate = 16000;
  const ratio = sourceSampleRate / targetRate;
  const targetLength = Math.max(1, Math.floor(merged.length / ratio));
  const resampled = new Float32Array(targetLength);

  for (let i = 0; i < targetLength; i++) {
    const srcIdx = Math.min(merged.length - 1, Math.floor(i * ratio));
    resampled[i] = merged[srcIdx];
  }

  const buffer = new ArrayBuffer(44 + resampled.length * 2);
  const view = new DataView(buffer);

  const writeString = (pos: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(pos + i, text.charCodeAt(i));
    }
  };

  // RIFF WAVE header (16kHz, mono, 16-bit PCM)
  writeString(0, "RIFF");
  view.setUint32(4, 36 + resampled.length * 2, true);
  writeString(8, "WAVE");
  writeString(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeString(36, "data");
  view.setUint32(40, resampled.length * 2, true);

  let sampleOffset = 44;
  for (let i = 0; i < resampled.length; i++) {
    const clamped = Math.max(-1, Math.min(1, resampled[i]));
    view.setInt16(sampleOffset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    sampleOffset += 2;
  }

  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

/**
 * Starts recording microphone audio with optional Voice Activity Detection (VAD)
 * so hands-free conversations auto-submit as soon as the user pauses.
 */
export async function startWav16kRecording(
  options: VadRecordingOptions = {}
): Promise<WavRecordingSession> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("Microphone recording is not supported in this browser.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      sampleRate: 16000,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioContext = new AudioCtx();
  const source = audioContext.createMediaStreamSource(stream);
  const processor = audioContext.createScriptProcessor(4096, 1, 1);
  const recordedChunks: Float32Array[] = [];

  const speechThreshold = options.speechThreshold ?? 0.018;
  const silenceMs = options.silenceMs ?? 1400;
  const maxDurationMs = options.maxDurationMs ?? 16000;
  const idleTimeoutMs = options.idleTimeoutMs ?? 12000;

  let closed = false;
  let speechDetected = false;
  let speechStartAt = 0;
  let lastSpeechAt = 0;
  const startedAt = performance.now();

  const cleanup = async () => {
    if (closed) return;
    closed = true;
    options.onLevel?.(0);
    try {
      processor.disconnect();
      source.disconnect();
    } catch {
      // Ignore disconnect errors if already disconnected
    }
    stream.getTracks().forEach((track) => track.stop());
    if (audioContext.state !== "closed") {
      await audioContext.close().catch(() => undefined);
    }
  };

  const finishAndEncode = async (): Promise<string> => {
    const rate = audioContext.sampleRate || 16000;
    await cleanup();
    return encodeWav16kBase64(recordedChunks, rate);
  };

  processor.onaudioprocess = (event: AudioProcessingEvent) => {
    if (closed) return;
    const channelData = event.inputBuffer.getChannelData(0);
    recordedChunks.push(new Float32Array(channelData));

    // Compute RMS energy for live volume meter + VAD
    let sumSq = 0;
    for (let i = 0; i < channelData.length; i++) {
      sumSq += channelData[i] * channelData[i];
    }
    const rms = Math.sqrt(sumSq / channelData.length);
    const normalizedLevel = Math.min(1, rms * 10);
    options.onLevel?.(normalizedLevel);

    const now = performance.now();
    if (rms >= speechThreshold) {
      if (!speechDetected) {
        speechDetected = true;
        speechStartAt = now;
      }
      lastSpeechAt = now;
    }

    if (options.onAutoComplete) {
      if (speechDetected) {
        const silentFor = now - lastSpeechAt;
        const spokenFor = now - speechStartAt;
        if (silentFor >= silenceMs || spokenFor >= maxDurationMs) {
          void finishAndEncode().then((b64) => {
            if (b64) {
              options.onAutoComplete?.(b64);
            } else {
              options.onNoSpeech?.();
            }
          });
        }
      } else if (now - startedAt >= idleTimeoutMs) {
        void cleanup().then(() => options.onNoSpeech?.());
      }
    }
  };

  source.connect(processor);
  processor.connect(audioContext.destination);

  return {
    stop: finishAndEncode,
    cancel: () => {
      void cleanup();
    },
  };
}

/**
 * Calls POST /api/transcribe with 16kHz mono WAV base64 audio.
 * Backend routes Priority 1: Wispr Flow API -> Priority 2: ElevenLabs Scribe STT.
 */
export async function transcribeAudioEndpoint(
  audioBase64: string,
  language: LanguageCode | "auto"
): Promise<TranscribeResponse> {
  const res = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ audio_base64: audioBase64, language }),
  });

  if (!res.ok) {
    return {
      status: "error",
      message: `Transcription request failed with HTTP ${res.status}`,
      transcript: null,
    };
  }
  return (await res.json()) as TranscribeResponse;
}

/**
 * Speaks text using browser SpeechSynthesis in the mapped BCP-47 Indian locale.
 */
export function speakWithBrowserTts(
  text: string,
  languageOrLocale: string,
  onStart?: () => void,
  onEnd?: () => void
): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) {
    onEnd?.();
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const resolvedLocale = resolveBcp47Locale(languageOrLocale);
    const langPrefix = resolvedLocale.split("-")[0].toLowerCase();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = resolvedLocale;
    utterance.rate = 0.96;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const exactVoice =
      voices.find((v) => v.lang.toLowerCase() === resolvedLocale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (exactVoice) {
      utterance.voice = exactVoice;
    }

    let ended = false;
    const finish = () => {
      if (!ended) {
        ended = true;
        onEnd?.();
      }
    };

    utterance.onstart = () => onStart?.();
    utterance.onend = finish;
    utterance.onerror = finish;

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

export const speakText = speakWithBrowserTts;

/**
 * Speaks text naturally: uses ElevenLabs TTS (/api/tts) when configured,
 * falling back seamlessly to browser SpeechSynthesis in the exact BCP-47 locale.
 */
export async function speakNatural(
  text: string,
  language: LanguageCode,
  locale: string,
  ttsProvider: TtsProvider,
  onStart?: () => void,
  onEnd?: () => void
): Promise<void> {
  const cleaned = text.trim();
  if (!cleaned) {
    onEnd?.();
    return;
  }

  const resolvedLocale = LANGUAGE_LOCALE_MAP[language] || resolveBcp47Locale(locale);
  stopSpeaking();

  if (ttsProvider === "elevenlabs") {
    const controller = new AbortController();
    activeTtsAbort = controller;

    try {
      const resp = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleaned, language }),
        signal: controller.signal,
      });

      if (resp.ok) {
        const blob = await resp.blob();
        if (controller.signal.aborted) {
          onEnd?.();
          return;
        }
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        activeAudioEl = audio;
        activeAudioUrl = url;

        await new Promise<void>((resolve) => {
          let settled = false;
          const done = () => {
            if (settled) return;
            settled = true;
            if (activeAudioUrl === url) {
              URL.revokeObjectURL(url);
              activeAudioUrl = null;
            }
            if (activeAudioEl === audio) {
              activeAudioEl = null;
            }
            onEnd?.();
            resolve();
          };

          audio.onplay = () => onStart?.();
          audio.onended = done;
          audio.onerror = done;
          audio.play().catch(() => {
            // Autoplay or audio decode error -> fallback to browser TTS
            if (!settled) {
              settled = true;
              URL.revokeObjectURL(url);
              activeAudioEl = null;
              activeAudioUrl = null;
              speakWithBrowserTts(cleaned, resolvedLocale, onStart, onEnd);
              resolve();
            }
          });
        });
        return;
      }
    } catch {
      if (controller.signal.aborted) {
        onEnd?.();
        return;
      }
      // Fall through to browser TTS
    } finally {
      if (activeTtsAbort === controller) {
        activeTtsAbort = null;
      }
    }
  }

  speakWithBrowserTts(cleaned, resolvedLocale, onStart, onEnd);
}

export function stopSpeaking(): void {
  if (activeTtsAbort) {
    activeTtsAbort.abort();
    activeTtsAbort = null;
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
  if (activeAudioUrl) {
    URL.revokeObjectURL(activeAudioUrl);
    activeAudioUrl = null;
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

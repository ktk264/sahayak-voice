import { LanguageCode, TranscribeResponse } from "../types";

export interface WavRecordingSession {
  stop: () => Promise<string>;
  cancel: () => void;
}

/**
 * Downsamples Float32 PCM audio from sourceSampleRate to 16000 Hz mono Int16 WAV base64.
 */
function encodeWav16kBase64(chunks: Float32Array[], sourceSampleRate: number): string {
  const totalSamples = chunks.reduce((acc, arr) => acc + arr.length, 0);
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
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // Audio format = PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, targetRate, true);
  view.setUint32(28, targetRate * 2, true); // Byte rate
  view.setUint16(32, 2, true); // Block align
  view.setUint16(34, 16, true); // Bits per sample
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
 * Starts recording microphone audio and encodes it as 16kHz mono WAV base64 on stop().
 */
export async function startWav16kRecording(): Promise<WavRecordingSession> {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    throw new Error("Microphone recording is not supported in this browser.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      sampleRate: 16000,
      echoCancellation: true,
      noiseSuppression: true,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioContext = new AudioCtx();
  const source = audioContext.createMediaStreamSource(stream);
  const processor = audioContext.createScriptProcessor(4096, 1, 1);
  const recordedChunks: Float32Array[] = [];
  let closed = false;

  processor.onaudioprocess = (event: AudioProcessingEvent) => {
    if (closed) return;
    const channelData = event.inputBuffer.getChannelData(0);
    recordedChunks.push(new Float32Array(channelData));
  };

  source.connect(processor);
  processor.connect(audioContext.destination);

  const cleanup = async () => {
    closed = true;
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

  return {
    stop: async () => {
      const rate = audioContext.sampleRate || 16000;
      await cleanup();
      return encodeWav16kBase64(recordedChunks, rate);
    },
    cancel: () => {
      void cleanup();
    },
  };
}

/**
 * Calls POST /api/transcribe with 16kHz mono WAV base64 audio.
 */
export async function transcribeWithWisprEndpoint(
  audioBase64: string,
  language: LanguageCode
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
 * Speaks text using browser SpeechSynthesis in the selected Indian locale.
 */
export function speakText(
  text: string,
  locale: string,
  onStart?: () => void,
  onEnd?: () => void
): boolean {
  if (typeof window === "undefined" || !("speechSynthesis" in window) || !text.trim()) {
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = locale;
    utterance.rate = 0.94;
    utterance.pitch = 1.0;

    const voices = window.speechSynthesis.getVoices();
    const langPrefix = locale.split("-")[0].toLowerCase();
    const exactVoice =
      voices.find((v) => v.lang.toLowerCase() === locale.toLowerCase()) ||
      voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
    if (exactVoice) {
      utterance.voice = exactVoice;
    }

    utterance.onstart = () => onStart?.();
    utterance.onend = () => onEnd?.();
    utterance.onerror = () => onEnd?.();

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    onEnd?.();
    return false;
  }
}

export function stopSpeaking(): void {
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
}

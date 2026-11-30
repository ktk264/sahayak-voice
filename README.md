# Sahayak Voice (सहायक)

**A real-time, voice-first multilingual assistant helping Indian senior citizens and caregivers discover government welfare schemes they are eligible for through natural hands-free conversation.**

Built for the **Scaler × Wispr Flow Hackathon ("India Runs on Voice")** under the **Everyday Access for All** track.

## Problem & Solution
Millions of eligible citizens in India remain unreached by existing welfare portals due to dense English forms, complex eligibility rules, and dependence on middlemen. **Sahayak Voice** replaces forms with a continuous, hands-free voice conversation in **Hindi, English, Marathi, Bengali, and Tamil**:
1. **Real-Time Hands-Free Conversation:** Tap **Start Real-Time Conversation** once — Sahayak greets you aloud, automatically listens using client-side Voice Activity Detection (VAD), responds naturally, and resumes listening turn after turn (with tap-to-interrupt barge-in).
2. **Progressive Eligibility Discovery & Q&A:** Extracts `age`, `state`, `gender`, `category`, `income_level` (BPL), and `social_category` (SC/ST/OBC/EWS) across turns, asks clarifying questions one at a time, and answers follow-up questions about documents, benefits, and eligibility.
3. **Grounded Scheme Matching:** Queries a local **SQLite FTS5** database of **3,400+ verified schemes** (`data/schemes.csv`) and generates interactive **Document Checklists** shareable via WhatsApp.

## Priority Voice Architecture (Wispr Flow First → ElevenLabs → Browser Fallback)
- **Priority 1 — Wispr Flow API (`WISPR_FLOW_API_KEY` set):** Captures 16kHz mono PCM WAV with automatic VAD silence detection and transcribes via the Wispr Flow Voice Interface API with Indian civic vocabulary biasing (`Ayushman Bharat`, `Vidhwa Pension`, `PM Kisan`, `BPL`, `Aadhaar`, etc.).
- **Priority 2 — ElevenLabs Live Voice (`ELEVENLABS_API_KEY` set):** Automatically powers **ElevenLabs Scribe STT** (`/v1/speech-to-text`) whenever Wispr Flow API key is unavailable, plus **ElevenLabs Flash v2.5 TTS** (`/v1/text-to-speech`) for low-latency, warm multilingual voice responses.
- **Priority 3 — Wispr Flow Dictation & Browser Speech Fallback (Zero-Key):** Native Wispr Flow hotkey dictation tab with auto-submit, plus browser `SpeechRecognition` and `speechSynthesis` across `hi-IN`, `en-IN`, `mr-IN`, `bn-IN`, and `ta-IN`.

## Quick Start

### With Docker
```bash
cp .env.example .env   # Add ELEVENLABS_API_KEY (and WISPR_FLOW_API_KEY / GEMINI_API_KEY if available)
docker compose up --build
```
Open `http://localhost:3000` in Chrome or Edge.

### Environment Variables (`.env.example`)
| Variable | Default | Purpose |
| --- | --- | --- |
| `WISPR_FLOW_API_KEY` | *(empty)* | **Priority 1 STT:** Wispr Flow Voice Interface API key |
| `WISPR_FLOW_API_URL` | `https://platform-api.wisprflow.ai/api/v1/dash/api` | Wispr Flow API endpoint |
| `ELEVENLABS_API_KEY` | *(empty)* | **Priority 2 STT (Scribe) & Priority 1 TTS (Flash v2.5)** |
| `ELEVENLABS_VOICE_ID` | `EXAVITQu4vr4xnSDxMaL` | ElevenLabs voice ID for Sahayak |
| `GEMINI_API_KEY` | *(empty)* | Optional Gemini 2.5 Flash key for natural LLM multi-turn dialogue |
| `PORT` | `3000` | Exposed application port |

## Disclaimer
Sahayak Voice provides scheme discovery and document guidance based on public myScheme dataset records and does not submit official government applications.

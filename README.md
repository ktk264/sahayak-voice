# Sahayak Voice (सहायक)

**A voice-first, multilingual web assistant helping Indian senior citizens and caregivers discover government welfare schemes and actionable document checklists hands-free.**

Built for the **Scaler × Wispr Flow Hackathon ("India Runs on Voice")** under the **Everyday Access for All** track.

## Problem & Solution
Millions of eligible senior citizens in India remain unreached by existing welfare portals due to dense English forms, complex eligibility rules, and dependence on middlemen. **Sahayak Voice** replaces forms with a high-contrast, mobile-first voice interface in **Hindi, English, Marathi, Bengali, and Tamil**:
1. **Speak Naturally:** Users describe their age, state, and needs in their own language.
2. **Smart Slot Extraction & Spoken Follow-Ups:** Extracts `age`, `state`, `gender`, and `category`, asking a single polite follow-up question aloud if critical details are missing.
3. **Grounded Scheme Matching:** Queries a local **SQLite FTS5** database of **3,400+ verified schemes** (`data/schemes.csv`), reads top matches aloud, and generates an interactive **Document Checklist** shareable via WhatsApp.

## 3-Tier Voice Architecture (Wispr Flow + Zero-Key Resilience)
- **Tier 1 — Wispr Flow API (`WISPR_FLOW_API_KEY` set):** Captures 16kHz PCM audio and transcribes via the Wispr Flow Voice Interface API with Indian civic vocabulary biasing.
- **Tier 2 — Wispr Flow Dictation Mode (Zero-Key):** Auto-focused voice capture tab where users hold their Wispr Flow hotkey and speak in any language with automatic pause-to-submit.
- **Tier 3 — Browser Speech Fallback (Zero-Key):** Native `SpeechRecognition` (STT) and `speechSynthesis` (TTS) across `hi-IN`, `en-IN`, `mr-IN`, `bn-IN`, and `ta-IN`.

## Quick Start with Docker (Zero API Keys Required)
```bash
git clone [https://github.com/ktk264/sahayak-voice.git](https://github.com/ktk264/sahayak-voice.git)
cd sahayak-voice
docker compose up --build
Open http://localhost:3000 in Chrome or Edge. No .env file or secret keys are required.Environment Variables (.env.example)VariableDefaultPurposeWISPR_FLOW_API_KEY(empty)Optional key for server-side Wispr Flow audio transcriptionWISPR_FLOW_API_URLhttps://platform-api.wisprflow.ai/api/v1/dash/apiWispr Flow API endpointGEMINI_API_KEY(empty)Optional key for enhanced dialect summariesPORT3000Exposed application portDisclaimerSahayak Voice provides scheme discovery and document guidance based on public myScheme dataset records and does not submit official government applications.

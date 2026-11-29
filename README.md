# Sahayak Voice (?????)

**A voice-first, multilingual web assistant that helps Indian senior citizens and caregivers discover government welfare schemes and actionable document checklists by speaking naturally.**

Built for the **Scaler × Wispr Flow Hackathon ("India Runs on Voice")** under the **Everyday Access for All** track.

---

## The Problem

Millions of eligible senior citizens in India miss out on central and state welfare pensions, healthcare coverage, and financial aid because existing portals rely on dense English forms, complex eligibility jargon, and multi-step navigation. Elderly users and low-literacy citizens are forced to depend on family members or middlemen just to find out what they qualify for and which documents to carry.

## The Solution

**Sahayak Voice** replaces forms and typing with a simple, high-contrast, mobile-first voice interface:

1. **Speak Naturally in Your Mother Tongue:** Tap the microphone and describe your situation in **Hindi, English, Marathi, Bengali, or Tamil** (or Hinglish)—for example: *"Meri umar 68 saal hai, main Maharashtra se hoon aur vidhwa pension chahiye."*
2. **Smart Slot Extraction & Spoken Follow-Ups:** Sahayak automatically extracts ge, state, gender, and category from speech. If a critical detail like age or state is missing, Sahayak asks a single polite follow-up question aloud.
3. **Grounded Scheme Matching (Zero Hallucinations):** Queries a local **SQLite FTS5** database seeded with **3,400+ verified government schemes** (data/schemes.csv), filters by state and eligibility criteria, reads the top matches aloud, and generates an interactive **Document Checklist** ready to share on WhatsApp.

---

## 3-Tier Voice Architecture (Wispr Flow + Zero-Key Resilience)

Sahayak is engineered to showcase **Wispr Flow** while guaranteeing 100% out-of-the-box functionality with **zero API keys** during evaluation:

| Tier | Mode | How It Works | Requires Key? |
| :--- | :--- | :--- | :--- |
| **1. Wispr Flow API** | WISPR_FLOW_API_KEY set | Captures 16kHz PCM audio and transcribes via the Wispr Flow Voice Interface API with custom Indian civic/scheme vocabulary biasing. | Optional |
| **2. Wispr Flow Dictation** | Native Desktop/Mobile App | Dedicated auto-focused voice capture tab where users hold their Wispr Flow hotkey and speak in any regional language with automatic pause-to-submit. | **No** |
| **3. Browser Speech Fallback** | Built-in Web Speech API | Uses native SpeechRecognition (STT) and speechSynthesis (TTS) across hi-IN, en-IN, mr-IN, n-IN, and 	a-IN locales. | **No** |

---

## Quick Start with Docker (Zero Secret Keys Required)

You do **not** need a .env file or any third-party API keys to build and run Sahayak.

`ash
git clone [https://github.com/](https://github.com/)<your-username>/sahayak-voice.git
cd sahayak-voice
docker compose up --build

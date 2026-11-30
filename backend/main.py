"""FastAPI application for Sahayak Voice — real-time conversational welfare scheme discovery."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field


def _load_dotenv() -> None:
    """Load key=value pairs from project .env without requiring python-dotenv."""
    env_path = Path(__file__).resolve().parent.parent / ".env"
    if not env_path.is_file():
        return
    try:
        for raw_line in env_path.read_text(encoding="utf-8").splitlines():
            line = raw_line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, value = line.split("=", 1)
            key = key.strip()
            value = value.strip().strip('"').strip("'")
            if key and key not in os.environ:
                os.environ[key] = value
    except OSError:
        pass


_load_dotenv()

try:
    from . import conversation_engine, db, elevenlabs_client, nlp_extractor, session_memory, wispr_client
except ImportError:
    import conversation_engine
    import db
    import elevenlabs_client
    import nlp_extractor
    import session_memory
    import wispr_client


class UserProfile(BaseModel):
    age: Optional[int] = None
    state: Optional[str] = None
    gender: Optional[str] = None
    category: Optional[str] = None
    income_level: Optional[str] = None
    social_category: Optional[str] = None
    keywords: list[str] = Field(default_factory=list)


class ChatTurn(BaseModel):
    role: str
    content: str


class AnalyzeRequest(BaseModel):
    session_id: Optional[str] = None
    transcript: str = ""
    language: Optional[str] = "hi"
    stt_language: Optional[str] = None
    current_profile: Optional[UserProfile] = None
    history: list[ChatTurn] = Field(default_factory=list)
    current_schemes: list[dict[str, Any]] = Field(default_factory=list)


class TranscribeRequest(BaseModel):
    audio_base64: str = ""
    language: str = "auto"


class TtsRequest(BaseModel):
    text: str = ""
    language: str = "en"


class SchemeSearchToolRequest(BaseModel):
    age: Optional[int] = None
    state: Optional[str] = None
    gender: Optional[str] = None
    category: Optional[str] = None
    income_level: Optional[str] = None
    social_category: Optional[str] = None
    query: str = ""
    current_profile: Optional[UserProfile] = None


def _get_voice_engine() -> str:
    """Return active primary voice engine: wispr (1) -> elevenlabs_agent (2) -> elevenlabs_stt (3) -> browser (4)."""
    if wispr_client.is_wispr_configured():
        return "wispr"
    if elevenlabs_client.is_elevenlabs_agent_configured():
        return "elevenlabs_agent"
    if elevenlabs_client.is_elevenlabs_configured():
        return "elevenlabs_stt"
    return "browser"


def _get_stt_provider() -> str:
    """Return active STT priority tier: wispr (Priority 1) -> elevenlabs (Priority 2) -> browser."""
    if wispr_client.is_wispr_configured():
        return "wispr"
    if elevenlabs_client.is_elevenlabs_configured():
        return "elevenlabs"
    return "browser"


def _get_tts_provider() -> str:
    """Return active TTS tier: elevenlabs (Priority 1) -> browser."""
    if elevenlabs_client.is_elevenlabs_configured():
        return "elevenlabs"
    return "browser"


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    session_memory.init_sessions_table()
    yield


app = FastAPI(
    title="Sahayak Voice API",
    description="Voice-first conversational Indian government welfare scheme discovery (Wispr Flow -> ElevenLabs -> Browser fallback).",
    version="2.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health")
def health_check() -> dict[str, Any]:
    """Return server health, loaded scheme count, and configured provider flags."""
    return {
        "status": "ok",
        "scheme_count": db.get_scheme_count(),
        "wispr_configured": wispr_client.is_wispr_configured(),
        "elevenlabs_configured": elevenlabs_client.is_elevenlabs_configured(),
        "elevenlabs_agent_configured": elevenlabs_client.is_elevenlabs_agent_configured(),
        "voice_engine": _get_voice_engine(),
        "stt_provider": _get_stt_provider(),
        "tts_provider": _get_tts_provider(),
        "llm_configured": conversation_engine.is_llm_configured(),
    }


@app.get("/api/config")
def get_config() -> dict[str, Any]:
    """Return runtime voice provider priority and supported languages."""
    return {
        "wispr_mode": "api" if wispr_client.is_wispr_configured() else "key_not_set",
        "voice_engine": _get_voice_engine(),
        "stt_provider": _get_stt_provider(),
        "tts_provider": _get_tts_provider(),
        "elevenlabs_configured": elevenlabs_client.is_elevenlabs_configured(),
        "elevenlabs_agent_configured": elevenlabs_client.is_elevenlabs_agent_configured(),
        "elevenlabs_agent_id": (
            elevenlabs_client.get_elevenlabs_agent_id()
            if elevenlabs_client.is_elevenlabs_agent_configured()
            else None
        ),
        "llm_configured": conversation_engine.is_llm_configured(),
        "supported_languages": list(nlp_extractor.SUPPORTED_LANGUAGES.values()),
    }


@app.get("/api/elevenlabs/signed-url")
async def get_elevenlabs_signed_url() -> dict[str, Any]:
    """Mint a short-lived signed WebSocket URL for the ElevenLabs Conversational AI Agent."""
    signed_url, err = await elevenlabs_client.get_signed_agent_url()
    if not signed_url:
        raise HTTPException(status_code=503, detail=err or "ElevenLabs Agent not configured")
    return {
        "signed_url": signed_url,
        "agent_id": elevenlabs_client.get_elevenlabs_agent_id(),
    }


@app.post("/api/schemes/search")
def search_schemes_tool(payload: SchemeSearchToolRequest) -> dict[str, Any]:
    """Grounded SQLite FTS5 scheme search endpoint used by ElevenLabs Agent client tools."""
    base = payload.current_profile.model_dump() if payload.current_profile else {}
    extracted = nlp_extractor.extract_slots(payload.query) if payload.query else {}

    direct_overrides: dict[str, Any] = {
        "age": payload.age if payload.age is not None else extracted.get("age"),
        "state": db.normalize_state_name(payload.state) or payload.state or extracted.get("state"),
        "gender": payload.gender or extracted.get("gender"),
        "category": payload.category or extracted.get("category"),
        "keywords": extracted.get("keywords") or [],
    }
    merged = nlp_extractor.merge_profiles(base, direct_overrides)
    if payload.income_level:
        merged["income_level"] = payload.income_level
    elif base.get("income_level"):
        merged["income_level"] = base["income_level"]
    if payload.social_category:
        merged["social_category"] = payload.social_category
    elif base.get("social_category"):
        merged["social_category"] = base["social_category"]

    has_signal = any(
        [
            merged.get("age") is not None,
            bool(merged.get("state")),
            bool(merged.get("gender")),
            bool(merged.get("category") and merged.get("category") != "general"),
            bool(merged.get("income_level")),
            bool(merged.get("social_category")),
            bool(merged.get("keywords")),
        ]
    )
    schemes = db.search_schemes(merged, limit=5) if has_signal else []
    return {
        "profile": merged,
        "schemes": schemes,
    }


@app.get("/api/greeting")
def get_greeting(language: str = "hi", session_id: Optional[str] = None) -> dict[str, Any]:
    """Return the natural startup greeting and seed session memory if session_id is provided."""
    lang = nlp_extractor.normalize_language(language)
    greeting = conversation_engine.get_greeting(lang)
    if session_id:
        existing = session_memory.get_session(session_id)
        has_user_turns = any(m.get("role") == "user" for m in existing["messages"])
        if not existing["messages"] or not has_user_turns:
            session_memory.save_session(
                session_id,
                language=lang,
                profile=existing["profile"],
                messages=[{"role": "assistant", "content": greeting}],
                schemes=existing["schemes"],
                facts=existing["facts"],
                last_asked_slot="need",
            )
        else:
            session_memory.update_session_language(session_id, lang)
    return {
        "greeting": greeting,
        "language": lang,
        "session_id": session_id,
    }


@app.get("/api/session/{session_id}")
def get_session_state(session_id: str) -> dict[str, Any]:
    """Retrieve persisted conversation memory for a session."""
    return session_memory.get_session(session_id)


@app.delete("/api/session/{session_id}")
def delete_session_state(session_id: str) -> dict[str, Any]:
    """Clear persisted conversation memory for a session (Start Over)."""
    session_memory.clear_session(session_id)
    return {"status": "cleared", "session_id": session_id}


@app.post("/api/chat")
@app.post("/api/analyze")
async def chat_turn(payload: AnalyzeRequest) -> dict[str, Any]:
    """Process a conversational turn with persistent session memory, search SQLite FTS5, and return natural reply."""
    current = payload.current_profile.model_dump() if payload.current_profile else None
    history = [turn.model_dump() for turn in payload.history]
    return await conversation_engine.process_conversation_turn(
        transcript=payload.transcript,
        language=payload.language,
        stt_language=payload.stt_language,
        current_profile=current,
        history=history,
        current_schemes=payload.current_schemes,
        session_id=payload.session_id,
    )


@app.post("/api/transcribe")
async def transcribe_audio(payload: TranscribeRequest) -> dict[str, Any]:
    """Transcribe audio with strict priority: Wispr Flow API (1) -> ElevenLabs Scribe (2) -> key_not_set (3)."""
    # Priority 1: Wispr Flow API
    if wispr_client.is_wispr_configured():
        wispr_result = await wispr_client.transcribe_with_wispr(
            audio_base64=payload.audio_base64,
            language=payload.language,
        )
        if wispr_result.get("status") == "ok" and wispr_result.get("transcript"):
            wispr_result["provider"] = "wispr"
            return wispr_result

        # If Wispr API errored and ElevenLabs is configured, seamlessly fall back to ElevenLabs
        if elevenlabs_client.is_elevenlabs_configured():
            el_result = await elevenlabs_client.transcribe_with_elevenlabs(
                audio_base64=payload.audio_base64,
                language=payload.language,
            )
            if el_result.get("status") == "ok" and el_result.get("transcript"):
                return el_result
        wispr_result["provider"] = "wispr"
        return wispr_result

    # Priority 2: ElevenLabs Scribe STT
    if elevenlabs_client.is_elevenlabs_configured():
        return await elevenlabs_client.transcribe_with_elevenlabs(
            audio_base64=payload.audio_base64,
            language=payload.language,
        )

    # Priority 3: Neither key set -> client falls back to Browser SpeechRecognition / Wispr Dictation
    return {
        "status": "key_not_set",
        "provider": "browser",
        "message": "Neither WISPR_FLOW_API_KEY nor ELEVENLABS_API_KEY is set. Using browser voice or Wispr Flow dictation.",
        "transcript": None,
        "detected_language": None,
    }


@app.post("/api/tts")
async def text_to_speech(payload: TtsRequest) -> Response:
    """Synthesize natural voice audio via ElevenLabs TTS; returns 503 if unavailable so client uses browser TTS."""
    if not elevenlabs_client.is_elevenlabs_configured():
        raise HTTPException(status_code=503, detail="ELEVENLABS_API_KEY not configured")

    audio_bytes, err = await elevenlabs_client.synthesize_speech(
        text=payload.text,
        language=payload.language,
    )
    if not audio_bytes:
        raise HTTPException(status_code=502, detail=err or "ElevenLabs TTS failed")

    return Response(content=audio_bytes, media_type="audio/mpeg")


# Serve built React SPA when /app/static (or <repo>/static) exists (e.g. inside Docker)
_CANDIDATE_STATIC = Path(__file__).resolve().parent.parent / "static"
STATIC_DIR = _CANDIDATE_STATIC if _CANDIDATE_STATIC.is_dir() else Path("/app/static")

if STATIC_DIR.is_dir() and (STATIC_DIR / "index.html").is_file():
    _static_root = STATIC_DIR.resolve()
    _assets_dir = _static_root / "assets"
    if _assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(_assets_dir)), name="static-assets")

    @app.get("/{full_path:path}", include_in_schema=False)
    def serve_spa(full_path: str) -> FileResponse:
        """Serve static frontend assets and fall back to index.html for client-side routes."""
        if full_path == "api" or full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="Not found")

        if full_path:
            candidate = (_static_root / full_path).resolve()
            if candidate.is_relative_to(_static_root) and candidate.is_file():
                return FileResponse(str(candidate))

        return FileResponse(str(_static_root / "index.html"))

"""FastAPI application for Sahayak Voice local welfare scheme discovery."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

try:
    from . import db, nlp_extractor, wispr_client
except ImportError:
    import db
    import nlp_extractor
    import wispr_client


class UserProfile(BaseModel):
    age: Optional[int] = None
    state: Optional[str] = None
    gender: Optional[str] = None
    category: Optional[str] = None
    keywords: list[str] = Field(default_factory=list)


class AnalyzeRequest(BaseModel):
    transcript: str = ""
    language: Optional[str] = "en"
    current_profile: Optional[UserProfile] = None


class TranscribeRequest(BaseModel):
    audio_base64: str = ""
    language: str = "en"


def _is_llm_configured() -> bool:
    key = (os.getenv("GEMINI_API_KEY") or "").strip().lower()
    return key not in {"", "optional_gemini_key_for_enhanced_summaries", "changeme", "none", "null"}


@asynccontextmanager
async def lifespan(_app: FastAPI):
    db.init_db()
    yield


app = FastAPI(
    title="Sahayak Voice API",
    description="Zero-key local backend for voice-first Indian government welfare scheme discovery.",
    version="1.0.0",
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
    """Return server health, loaded scheme count, and optional key status flags."""
    return {
        "status": "ok",
        "scheme_count": db.get_scheme_count(),
        "wispr_configured": wispr_client.is_wispr_configured(),
        "llm_configured": _is_llm_configured(),
    }


@app.get("/api/config")
def get_config() -> dict[str, Any]:
    """Return runtime Wispr mode and supported UI/voice languages."""
    return {
        "wispr_mode": "api" if wispr_client.is_wispr_configured() else "key_not_set",
        "supported_languages": list(nlp_extractor.SUPPORTED_LANGUAGES.values()),
    }


@app.post("/api/analyze")
def analyze_transcript(payload: AnalyzeRequest) -> dict[str, Any]:
    """Extract slots, merge profile, search SQLite FTS5, and return top 5 grounded schemes."""
    raw_lang = (payload.language or "").strip().lower()
    if not raw_lang or raw_lang == "auto":
        resolved_language = nlp_extractor.detect_language_from_text(payload.transcript)
    else:
        resolved_language = nlp_extractor.normalize_language(payload.language)

    extracted = nlp_extractor.extract_slots(payload.transcript)
    current = payload.current_profile.model_dump() if payload.current_profile else None
    merged_profile = nlp_extractor.merge_profiles(current, extracted)

    follow_up_question = nlp_extractor.get_follow_up_question(
        merged_profile, resolved_language
    )
    schemes = db.search_schemes(merged_profile, limit=5)
    spoken_summary = nlp_extractor.build_spoken_summary(
        merged_profile,
        schemes,
        follow_up_question,
        resolved_language,
    )

    return {
        "profile": merged_profile,
        "follow_up_question": follow_up_question,
        "schemes": schemes,
        "spoken_summary": spoken_summary,
        "detected_language": resolved_language,
    }


@app.post("/api/transcribe")
async def transcribe_audio(payload: TranscribeRequest) -> dict[str, Any]:
    """Transcribe audio via Wispr Flow API if configured, or return graceful key_not_set status."""
    return await wispr_client.transcribe_with_wispr(
        audio_base64=payload.audio_base64,
        language=payload.language,
    )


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

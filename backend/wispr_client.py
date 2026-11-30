"""Optional Wispr Flow API client with graceful zero-key fallback."""

from __future__ import annotations

import os
from typing import Any

import httpx

DEFAULT_WISPR_API_URL = "https://platform-api.wisprflow.ai/api/v1/dash/api"
_PLACEHOLDER_VALUES = {
    "",
    "your_wispr_flow_api_key_here",
    "changeme",
    "none",
    "null",
}

INDIAN_CIVIC_DICTIONARY: list[str] = [
    "Ayushman Bharat",
    "PM-JAY",
    "PM Kisan",
    "Vidhwa Pension",
    "Vridha Pension",
    "Indira Gandhi National Old Age Pension",
    "Aadhaar",
    "Ration Card",
    "BPL",
    "Divyang",
    "Pradhan Mantri Awas Yojana",
    "myScheme",
    "EWS",
    "OBC",
    "SC",
    "ST",
    "Sahayak",
]


def _is_placeholder(value: str) -> bool:
    lowered = value.strip().lower()
    return (
        lowered in _PLACEHOLDER_VALUES
        or lowered.startswith("your_")
        or lowered.startswith("optional_")
    )


def get_wispr_api_key() -> str:
    """Safely read WISPR_FLOW_API_KEY, returning '' for unset or placeholder values."""
    raw = (os.getenv("WISPR_FLOW_API_KEY") or "").strip()
    return "" if _is_placeholder(raw) else raw


def get_wispr_api_url() -> str:
    """Safely read WISPR_FLOW_API_URL with default fallback."""
    url = (os.getenv("WISPR_FLOW_API_URL") or "").strip()
    return url or DEFAULT_WISPR_API_URL


def is_wispr_configured() -> bool:
    """Return True only when a non-placeholder Wispr Flow API key is set."""
    return bool(get_wispr_api_key())


async def transcribe_with_wispr(audio_base64: str, language: str = "en") -> dict[str, Any]:
    """Transcribe base64-encoded audio via Wispr Flow API when configured, else return key_not_set."""
    if not is_wispr_configured():
        return {
            "status": "key_not_set",
            "message": "WISPR_FLOW_API_KEY not set. Using local browser voice or native Wispr Flow dictation.",
            "transcript": None,
        }

    cleaned_audio = (audio_base64 or "").strip()
    if "," in cleaned_audio and cleaned_audio.lower().startswith("data:"):
        cleaned_audio = cleaned_audio.split(",", 1)[1].strip()

    if not cleaned_audio:
        return {
            "status": "error",
            "message": "No audio payload provided.",
            "transcript": None,
        }

    lang_code = (language or "en").strip().lower().split("-")[0].split("_")[0] or "en"
    payload: dict[str, Any] = {
        "audio": cleaned_audio,
        "language": [lang_code] if lang_code != "auto" else ["en", "hi", "mr", "bn", "ta"],
        "context": {
            "app": {
                "name": "Sahayak Voice",
                "type": "other",
            },
            "dictionary_context": INDIAN_CIVIC_DICTIONARY,
        },
    }
    headers = {
        "Authorization": f"Bearer {get_wispr_api_key()}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(get_wispr_api_url(), json=payload, headers=headers)
            response.raise_for_status()
            data = response.json()

        transcript = (
            data.get("text")
            or data.get("transcript")
            or (data.get("data") or {}).get("text")
            or ""
        ).strip()

        if not transcript:
            return {
                "status": "error",
                "message": "Wispr Flow API returned an empty transcript.",
                "transcript": None,
            }

        return {
            "status": "ok",
            "message": "Transcribed via Wispr Flow API.",
            "transcript": transcript,
        }
    except httpx.HTTPStatusError as exc:
        return {
            "status": "error",
            "message": f"Wispr Flow API returned HTTP {exc.response.status_code}. Falling back to local voice.",
            "transcript": None,
        }
    except httpx.RequestError as exc:
        return {
            "status": "error",
            "message": f"Could not reach Wispr Flow API ({exc.__class__.__name__}). Falling back to local voice.",
            "transcript": None,
        }
    except Exception as exc:
        return {
            "status": "error",
            "message": f"Unexpected transcription error: {exc}",
            "transcript": None,
        }

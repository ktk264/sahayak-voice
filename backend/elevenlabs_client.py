"""ElevenLabs Scribe STT and Flash/Multilingual TTS client (Priority 2 STT, Priority 1 TTS)."""

from __future__ import annotations

import base64
import os
from typing import Any

import httpx

ELEVENLABS_BASE_URL = "https://api.elevenlabs.io/v1"
DEFAULT_STT_MODEL = "scribe_v1"
DEFAULT_TTS_MODEL = "eleven_flash_v2_5"
# Sarah: warm, natural multilingual voice supported across Flash v2.5 & Multilingual v2
DEFAULT_VOICE_ID = "EXAVITQu4vr4xnSDxMaL"

_PLACEHOLDER_VALUES = {
    "",
    "your_elevenlabs_api_key_here",
    "your_elevenlabs_agent_id_here",
    "changeme",
    "none",
    "null",
}

# Map ElevenLabs ISO-639-3 / ISO-639-1 language codes to Sahayak language codes
# Note: Whisper/Scribe often tags spoken Hindustani/Hindi as "urd" (Urdu); map to "hi" for Devanagari Hindi UX.
_ELEVENLABS_LANG_MAP: dict[str, str] = {
    "en": "en",
    "eng": "en",
    "hi": "hi",
    "hin": "hi",
    "ur": "hi",
    "urd": "hi",
    "mr": "mr",
    "mar": "mr",
    "bn": "bn",
    "ben": "bn",
    "ta": "ta",
    "tam": "ta",
}


def _is_placeholder(value: str) -> bool:
    lowered = value.strip().lower()
    return (
        lowered in _PLACEHOLDER_VALUES
        or lowered.startswith("your_")
        or lowered.startswith("optional_")
    )


def get_elevenlabs_api_key() -> str:
    """Safely read ELEVENLABS_API_KEY, returning '' for unset or placeholder values."""
    raw = (os.getenv("ELEVENLABS_API_KEY") or "").strip()
    return "" if _is_placeholder(raw) else raw


def is_elevenlabs_configured() -> bool:
    """Return True only when a non-placeholder ElevenLabs API key is set."""
    return bool(get_elevenlabs_api_key())


def get_elevenlabs_voice_id() -> str:
    return (os.getenv("ELEVENLABS_VOICE_ID") or "").strip() or DEFAULT_VOICE_ID


def get_elevenlabs_agent_id() -> str:
    """Safely read ELEVENLABS_AGENT_ID, returning '' for unset or placeholder values."""
    raw = (os.getenv("ELEVENLABS_AGENT_ID") or "").strip()
    return "" if _is_placeholder(raw) else raw


def is_elevenlabs_agent_configured() -> bool:
    """Return True when both ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID are set."""
    return bool(get_elevenlabs_api_key() and get_elevenlabs_agent_id())


async def get_signed_agent_url() -> tuple[str | None, str | None]:
    """Fetch a short-lived signed WebSocket URL for the ElevenLabs Conversational AI Agent."""
    if not is_elevenlabs_agent_configured():
        return None, "ELEVENLABS_API_KEY and ELEVENLABS_AGENT_ID must both be configured."

    agent_id = get_elevenlabs_agent_id()
    headers = {"xi-api-key": get_elevenlabs_api_key()}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            response = await client.get(
                f"{ELEVENLABS_BASE_URL}/convai/conversation/get-signed-url",
                headers=headers,
                params={"agent_id": agent_id},
            )
            response.raise_for_status()
            data = response.json()
        signed_url = (data.get("signed_url") or "").strip()
        if not signed_url:
            return None, "ElevenLabs did not return a signed_url."
        return signed_url, None
    except httpx.HTTPStatusError as exc:
        return None, f"ElevenLabs signed-url HTTP {exc.response.status_code}"
    except httpx.RequestError as exc:
        return None, f"Could not reach ElevenLabs ({exc.__class__.__name__})"
    except Exception as exc:
        return None, f"Unexpected signed-url error: {exc}"


def get_elevenlabs_stt_model() -> str:
    return (os.getenv("ELEVENLABS_STT_MODEL") or "").strip() or DEFAULT_STT_MODEL


def get_elevenlabs_tts_model() -> str:
    return (os.getenv("ELEVENLABS_TTS_MODEL") or "").strip() or DEFAULT_TTS_MODEL


async def transcribe_with_elevenlabs(
    audio_base64: str,
    language: str | None = None,
) -> dict[str, Any]:
    """Transcribe base64-encoded WAV audio via ElevenLabs Scribe STT API."""
    if not is_elevenlabs_configured():
        return {
            "status": "key_not_set",
            "provider": "elevenlabs",
            "message": "ELEVENLABS_API_KEY not set.",
            "transcript": None,
            "detected_language": None,
        }

    cleaned_audio = (audio_base64 or "").strip()
    if "," in cleaned_audio and cleaned_audio.lower().startswith("data:"):
        cleaned_audio = cleaned_audio.split(",", 1)[1].strip()

    if not cleaned_audio:
        return {
            "status": "error",
            "provider": "elevenlabs",
            "message": "No audio payload provided.",
            "transcript": None,
            "detected_language": None,
        }

    try:
        audio_bytes = base64.b64decode(cleaned_audio)
    except Exception:
        return {
            "status": "error",
            "provider": "elevenlabs",
            "message": "Invalid base64 audio payload.",
            "transcript": None,
            "detected_language": None,
        }

    headers = {"xi-api-key": get_elevenlabs_api_key()}
    data_fields: dict[str, str] = {"model_id": get_elevenlabs_stt_model()}

    # Only pass language_code if explicitly requested (not "auto")
    raw_lang = (language or "").strip().lower()
    if raw_lang and raw_lang != "auto":
        base_lang = raw_lang.split("-")[0].split("_")[0]
        iso3_map = {"en": "eng", "hi": "hin", "mr": "mar", "bn": "ben", "ta": "tam"}
        if base_lang in iso3_map:
            data_fields["language_code"] = iso3_map[base_lang]

    files = {"file": ("speech.wav", audio_bytes, "audio/wav")}

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            response = await client.post(
                f"{ELEVENLABS_BASE_URL}/speech-to-text",
                headers=headers,
                data=data_fields,
                files=files,
            )
            response.raise_for_status()
            payload = response.json()

        transcript = (payload.get("text") or "").strip()
        raw_detected = (payload.get("language_code") or "").strip().lower()
        detected_lang = _ELEVENLABS_LANG_MAP.get(raw_detected)

        if not transcript:
            return {
                "status": "error",
                "provider": "elevenlabs",
                "message": "ElevenLabs STT returned an empty transcript.",
                "transcript": None,
                "detected_language": detected_lang,
            }

        return {
            "status": "ok",
            "provider": "elevenlabs",
            "message": "Transcribed via ElevenLabs Scribe.",
            "transcript": transcript,
            "detected_language": detected_lang,
        }
    except httpx.HTTPStatusError as exc:
        return {
            "status": "error",
            "provider": "elevenlabs",
            "message": f"ElevenLabs STT returned HTTP {exc.response.status_code}.",
            "transcript": None,
            "detected_language": None,
        }
    except httpx.RequestError as exc:
        return {
            "status": "error",
            "provider": "elevenlabs",
            "message": f"Could not reach ElevenLabs STT ({exc.__class__.__name__}).",
            "transcript": None,
            "detected_language": None,
        }
    except Exception as exc:
        return {
            "status": "error",
            "provider": "elevenlabs",
            "message": f"Unexpected ElevenLabs STT error: {exc}",
            "transcript": None,
            "detected_language": None,
        }


async def synthesize_speech(
    text: str,
    language: str = "en",
) -> tuple[bytes | None, str | None]:
    """Synthesize natural speech MP3 audio using ElevenLabs TTS."""
    if not is_elevenlabs_configured():
        return None, "ELEVENLABS_API_KEY not set."

    cleaned_text = (text or "").strip()
    if not cleaned_text:
        return None, "Empty text for speech synthesis."

    # Keep spoken turns concise for low latency
    if len(cleaned_text) > 1200:
        cleaned_text = cleaned_text[:1197].rstrip() + "..."

    voice_id = get_elevenlabs_voice_id()
    model_id = get_elevenlabs_tts_model()
    headers = {
        "xi-api-key": get_elevenlabs_api_key(),
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
    }
    body: dict[str, Any] = {
        "text": cleaned_text,
        "model_id": model_id,
        "voice_settings": {
            "stability": 0.48,
            "similarity_boost": 0.78,
            "style": 0.15,
            "use_speaker_boost": True,
        },
    }

    # Pass language_code hint for supported Indian languages so eleven_flash_v2_5 speaks natively
    base_lang = (language or "en").strip().lower().split("-")[0].split("_")[0]
    if base_lang in {"en", "hi", "mr", "bn", "ta"}:
        body["language_code"] = base_lang

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            response = await client.post(
                f"{ELEVENLABS_BASE_URL}/text-to-speech/{voice_id}",
                headers=headers,
                json=body,
                params={"optimize_streaming_latency": 2},
            )
            # If language_code isn't accepted by the configured voice/model, retry auto-detect
            if response.status_code in (400, 422) and "language_code" in body:
                body.pop("language_code", None)
                response = await client.post(
                    f"{ELEVENLABS_BASE_URL}/text-to-speech/{voice_id}",
                    headers=headers,
                    json=body,
                    params={"optimize_streaming_latency": 2},
                )
            response.raise_for_status()
            return response.content, None
    except httpx.HTTPStatusError as exc:
        return None, f"ElevenLabs TTS HTTP {exc.response.status_code}"
    except httpx.RequestError as exc:
        return None, f"ElevenLabs TTS network error ({exc.__class__.__name__})"
    except Exception as exc:
        return None, f"ElevenLabs TTS error: {exc}"

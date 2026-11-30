"""Persistent SQLite-backed conversation session memory for Sahayak Voice."""

from __future__ import annotations

import json
import sqlite3
import time
from typing import Any

try:
    from .db import DB_PATH, get_connection
except ImportError:
    from db import DB_PATH, get_connection


def init_sessions_table() -> None:
    """Ensure the conversation_sessions table exists in sahayak.db."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = get_connection()
    try:
        with conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS conversation_sessions (
                    session_id TEXT PRIMARY KEY,
                    language TEXT NOT NULL DEFAULT 'en',
                    profile_json TEXT NOT NULL DEFAULT '{}',
                    messages_json TEXT NOT NULL DEFAULT '[]',
                    schemes_json TEXT NOT NULL DEFAULT '[]',
                    facts_json TEXT NOT NULL DEFAULT '[]',
                    last_asked_slot TEXT,
                    updated_at REAL NOT NULL
                )
                """
            )
    finally:
        conn.close()


def get_session(session_id: str) -> dict[str, Any]:
    """Load an existing session or return a fresh empty session structure."""
    init_sessions_table()
    if not session_id:
        return _empty_session("")

    conn = get_connection()
    try:
        row = conn.execute(
            "SELECT * FROM conversation_sessions WHERE session_id = ?",
            (session_id,),
        ).fetchone()
        if not row:
            return _empty_session(session_id)
        return {
            "session_id": row["session_id"],
            "language": row["language"] or "en",
            "profile": _safe_json(row["profile_json"], {}),
            "messages": _safe_json(row["messages_json"], []),
            "schemes": _safe_json(row["schemes_json"], []),
            "facts": _safe_json(row["facts_json"], []),
            "last_asked_slot": row["last_asked_slot"],
            "updated_at": row["updated_at"],
        }
    except sqlite3.Error:
        return _empty_session(session_id)
    finally:
        conn.close()


def save_session(
    session_id: str,
    *,
    language: str,
    profile: dict[str, Any],
    messages: list[dict[str, Any]],
    schemes: list[dict[str, Any]],
    facts: list[str],
    last_asked_slot: str | None,
) -> None:
    """Persist updated conversation memory for session_id."""
    if not session_id:
        return
    init_sessions_table()
    # Keep the last 30 turns in memory to stay fast and focused
    trimmed_messages = messages[-30:]
    trimmed_facts = facts[-20:]

    conn = get_connection()
    try:
        with conn:
            conn.execute(
                """
                INSERT INTO conversation_sessions (
                    session_id, language, profile_json, messages_json,
                    schemes_json, facts_json, last_asked_slot, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(session_id) DO UPDATE SET
                    language = excluded.language,
                    profile_json = excluded.profile_json,
                    messages_json = excluded.messages_json,
                    schemes_json = excluded.schemes_json,
                    facts_json = excluded.facts_json,
                    last_asked_slot = excluded.last_asked_slot,
                    updated_at = excluded.updated_at
                """,
                (
                    session_id,
                    language,
                    json.dumps(profile, ensure_ascii=False),
                    json.dumps(trimmed_messages, ensure_ascii=False),
                    json.dumps(schemes, ensure_ascii=False),
                    json.dumps(trimmed_facts, ensure_ascii=False),
                    last_asked_slot,
                    time.time(),
                ),
            )
    finally:
        conn.close()


def update_session_language(session_id: str, language: str) -> None:
    """Explicitly overwrite persisted language for an existing session."""
    if not session_id:
        return
    init_sessions_table()
    conn = get_connection()
    try:
        with conn:
            conn.execute(
                "UPDATE conversation_sessions SET language = ?, updated_at = ? WHERE session_id = ?",
                (language, time.time(), session_id),
            )
    finally:
        conn.close()


def clear_session(session_id: str) -> None:
    """Delete a conversation session (used on Start Over)."""
    if not session_id:
        return
    init_sessions_table()
    conn = get_connection()
    try:
        with conn:
            conn.execute(
                "DELETE FROM conversation_sessions WHERE session_id = ?",
                (session_id,),
            )
    finally:
        conn.close()


def _empty_session(session_id: str) -> dict[str, Any]:
    return {
        "session_id": session_id,
        "language": "en",
        "profile": {},
        "messages": [],
        "schemes": [],
        "facts": [],
        "last_asked_slot": None,
        "updated_at": time.time(),
    }


def _safe_json(raw: str | None, default: Any) -> Any:
    if not raw:
        return default
    try:
        return json.loads(raw)
    except Exception:
        return default

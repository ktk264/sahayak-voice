"""SQLite + FTS5 storage and fast local search for Indian government welfare schemes."""

from __future__ import annotations

import csv
import json
import re
import sqlite3
import sys
from pathlib import Path
from typing import Any

BASE_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BASE_DIR.parent
CSV_PATH = PROJECT_ROOT / "data" / "schemes.csv"
DB_PATH = BASE_DIR / "sahayak.db"

OFFICIAL_URL_BASE = "https://www.myscheme.gov.in/schemes/"

# Canonical Indian States and Union Territories
INDIAN_STATES: list[str] = [
    "Andaman and Nicobar Islands",
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chandigarh",
    "Chhattisgarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jammu and Kashmir",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Ladakh",
    "Lakshadweep",
    "Madhya Pradesh",
    "Maharashtra",
    "Manipur",
    "Meghalaya",
    "Mizoram",
    "Nagaland",
    "Odisha",
    "Puducherry",
    "Punjab",
    "Rajasthan",
    "Sikkim",
    "Tamil Nadu",
    "Telangana",
    "Tripura",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal",
]

# Aliases, historical spellings, and unambiguous abbreviations mapped to canonical state names
STATE_ALIASES: dict[str, str] = {
    "andaman and nicobar": "Andaman and Nicobar Islands",
    "andaman & nicobar": "Andaman and Nicobar Islands",
    "andaman and nicobar islands": "Andaman and Nicobar Islands",
    "andhra pradesh": "Andhra Pradesh",
    "arunachal pradesh": "Arunachal Pradesh",
    "assam": "Assam",
    "bihar": "Bihar",
    "chandigarh": "Chandigarh",
    "chhattisgarh": "Chhattisgarh",
    "chattisgarh": "Chhattisgarh",
    "dadra and nagar haveli": "Dadra and Nagar Haveli and Daman and Diu",
    "daman and diu": "Dadra and Nagar Haveli and Daman and Diu",
    "dadra & nagar haveli": "Dadra and Nagar Haveli and Daman and Diu",
    "daman & diu": "Dadra and Nagar Haveli and Daman and Diu",
    "dadra and nagar haveli and daman and diu": "Dadra and Nagar Haveli and Daman and Diu",
    "nct of delhi": "Delhi",
    "new delhi": "Delhi",
    "delhi": "Delhi",
    "goa": "Goa",
    "gujarat": "Gujarat",
    "haryana": "Haryana",
    "himachal pradesh": "Himachal Pradesh",
    "jammu and kashmir": "Jammu and Kashmir",
    "jammu & kashmir": "Jammu and Kashmir",
    "jharkhand": "Jharkhand",
    "karnataka": "Karnataka",
    "kerala": "Kerala",
    "ladakh": "Ladakh",
    "lakshadweep": "Lakshadweep",
    "madhya pradesh": "Madhya Pradesh",
    "m.p.": "Madhya Pradesh",
    "maharashtra": "Maharashtra",
    "manipur": "Manipur",
    "meghalaya": "Meghalaya",
    "mizoram": "Mizoram",
    "nagaland": "Nagaland",
    "odisha": "Odisha",
    "orissa": "Odisha",
    "puducherry": "Puducherry",
    "pondicherry": "Puducherry",
    "punjab": "Punjab",
    "rajasthan": "Rajasthan",
    "sikkim": "Sikkim",
    "tamil nadu": "Tamil Nadu",
    "tamilnadu": "Tamil Nadu",
    "telangana": "Telangana",
    "tripura": "Tripura",
    "uttar pradesh": "Uttar Pradesh",
    "u.p.": "Uttar Pradesh",
    "uttarakhand": "Uttarakhand",
    "uttaranchal": "Uttarakhand",
    "west bengal": "West Bengal",
}

# Precompile sorted alias patterns (longest first) for accurate matching
_SORTED_ALIASES = sorted(STATE_ALIASES.keys(), key=len, reverse=True)
_STATE_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(rf"(?<!\w){re.escape(alias)}(?!\w)", re.IGNORECASE),
        STATE_ALIASES[alias],
    )
    for alias in _SORTED_ALIASES
]

_STATE_CONTEXT_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(
            rf"(?:government of|govt\.? of|state of|union territory of|resident of|residents of|native of|domicile of)\s+(?:the\s+)?(?:state\s+of\s+)?{re.escape(alias)}(?!\w)",
            re.IGNORECASE,
        ),
        STATE_ALIASES[alias],
    )
    for alias in _SORTED_ALIASES
]

_AGE_RANGE_RE = re.compile(
    r"(?:age(?:d)?(?:\s+group)?(?:\s+of)?|between)\s+(\d{1,3})\s*(?:-|to|and)\s*(\d{1,3})\s*(?:years?|yrs?)?",
    re.IGNORECASE,
)
_AGE_MIN_RE = re.compile(
    r"(?:(?:minimum\s+age(?:\s+of)?|at\s*least|not\s+less\s+than|above|more\s+than|aged?)\s+(\d{1,3})\s*(?:\+|years?|yrs?)?|(\d{1,3})\s*(?:\+|years?\s+(?:and|or)\s+above|yrs?\s+(?:and|or)\s+above|years?\s+or\s+more))",
    re.IGNORECASE,
)
_AGE_MAX_RE = re.compile(
    r"(?:maximum\s+age(?:\s+of)?|below|less\s+than|up\s*to|not\s+more\s+than|under)\s+(\d{1,3})\s*(?:years?|yrs?)?",
    re.IGNORECASE,
)

CATEGORY_SEARCH_SYNONYMS: dict[str, list[str]] = {
    "pension": ["pension", "old age", "senior citizen", "elderly", "vridha", "retirement"],
    "widow": ["widow", "vidhwa", "destitute women", "nirashrit"],
    "healthcare": ["health", "medical", "hospital", "treatment", "ayushman", "insurance", "medicine"],
    "disability": ["disability", "disabled", "divyang", "handicapped", "blind", "deaf", "viklang"],
    "farmer": ["farmer", "kisan", "agriculture", "crop", "farming", "krishi"],
    "housing": ["housing", "house", "awas", "home", "shelter"],
    "financial": ["financial assistance", "allowance", "subsidy", "loan", "ration", "bpl"],
    "general": ["welfare", "assistance", "senior", "social security"],
}


def clean_text(text: str | None) -> str:
    """Normalize whitespace and strip BOM/zero-width artifacts from CSV text."""
    if not text:
        return ""
    cleaned = text.replace("\ufeff", "").replace("\u200b", "").replace("\xa0", " ")
    cleaned = re.sub(r"\s+", " ", cleaned)
    return cleaned.strip()


def normalize_state_name(raw_state: str | None) -> str | None:
    """Return canonical Indian state/UT name for an input string, if recognized."""
    if not raw_state:
        return None
    cleaned = clean_text(raw_state).lower()
    if cleaned in STATE_ALIASES:
        return STATE_ALIASES[cleaned]
    for pattern, canonical in _STATE_PATTERNS:
        if pattern.search(cleaned):
            return canonical
    return None


def extract_state_from_row(
    scheme_name: str,
    details: str,
    eligibility: str,
    tags: str,
    level: str,
) -> str:
    """Determine standardized state for a scheme row."""
    if level.strip().lower() == "central":
        return "All India"

    # 1. Explicit governmental/residency context in details or eligibility is highest confidence
    for field in (details, eligibility, scheme_name):
        for pattern, canonical in _STATE_CONTEXT_PATTERNS:
            if pattern.search(field):
                return canonical

    # 2. Direct state mention in scheme_name, eligibility, details, or tags
    for field in (scheme_name, eligibility, tags, details):
        for pattern, canonical in _STATE_PATTERNS:
            if pattern.search(field):
                return canonical

    return ""


def extract_age_bounds(eligibility: str, details: str) -> tuple[int | None, int | None]:
    """Extract plausible min_age and max_age bounds from eligibility/details text."""
    text = f"{eligibility} {details}"
    min_age: int | None = None
    max_age: int | None = None

    range_match = _AGE_RANGE_RE.search(text)
    if range_match:
        low, high = int(range_match.group(1)), int(range_match.group(2))
        if 0 < low <= high <= 110:
            return low, high

    min_match = _AGE_MIN_RE.search(text)
    if min_match:
        val = int(min_match.group(1) or min_match.group(2))
        if 1 <= val <= 105:
            min_age = val

    max_match = _AGE_MAX_RE.search(text)
    if max_match:
        val = int(max_match.group(1))
        if 1 <= val <= 110:
            max_age = val

    if min_age is not None and max_age is not None and min_age > max_age:
        return min_age, None

    return min_age, max_age


def parse_documents(raw_documents: str | None) -> list[str]:
    """Parse raw documents text into clean, deduplicated bullet items."""
    text = (raw_documents or "").replace("\ufeff", "").replace("\u200b", "").replace("\xa0", " ").strip()
    if not text:
        return []

    # Split on newlines, semicolons, bullets, or sentence boundaries
    text = re.sub(r"[\r\n]+", "\n", text)
    raw_parts = re.split(r"(?:\n+|;\s*|[•●▪]\s*|\.(?=\s+[A-Z0-9‘'\"(]|\s*$))", text)

    items: list[str] = []
    seen: set[str] = set()
    for part in raw_parts:
        item = re.sub(r"^\s*(?:\d+[\.\)]\s*|[-*]\s*)", "", part).strip(" .,:;-")
        if len(item) < 3:
            continue
        # Skip boilerplate tail markers
        if item.lower() in {"note", "optional", "if applicable", "any other documents as required"}:
            continue
        key = item.lower()
        if key not in seen:
            seen.add(key)
            items.append(item)

    return items[:12]


def summarize_text(text: str, max_chars: int = 240) -> str:
    """Create a clean 1-2 sentence summary from scheme details."""
    cleaned = clean_text(text)
    if not cleaned:
        return ""
    sentences = re.split(r"(?<=[.!?])\s+", cleaned)
    summary = ""
    for sentence in sentences:
        if not sentence:
            continue
        candidate = f"{summary} {sentence}".strip() if summary else sentence
        if len(candidate) <= max_chars:
            summary = candidate
        else:
            break
    if not summary:
        summary = cleaned[: max_chars - 3].rstrip() + "..."
    return summary


def get_connection() -> sqlite3.Connection:
    """Open a SQLite connection configured for fast read/write queries."""
    conn = sqlite3.connect(str(DB_PATH), check_same_thread=False)
    conn.row_factory = sqlite3.Row
    return conn


def _create_schema(conn: sqlite3.Connection) -> None:
    conn.executescript(
        """
        DROP TABLE IF EXISTS schemes_fts;
        DROP TABLE IF EXISTS schemes;

        CREATE TABLE schemes (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            scheme_name TEXT NOT NULL,
            slug TEXT,
            details TEXT,
            benefits TEXT,
            eligibility TEXT,
            application TEXT,
            documents TEXT,
            documents_json TEXT,
            level TEXT,
            scheme_category TEXT,
            tags TEXT,
            state TEXT,
            min_age INTEGER,
            max_age INTEGER,
            official_url TEXT
        );

        CREATE INDEX idx_schemes_state ON schemes(state);
        CREATE INDEX idx_schemes_level ON schemes(level);
        CREATE INDEX idx_schemes_age ON schemes(min_age, max_age);

        CREATE VIRTUAL TABLE schemes_fts USING fts5(
            scheme_name,
            details,
            benefits,
            eligibility,
            documents,
            scheme_category,
            tags,
            content='schemes',
            content_rowid='id',
            tokenize='porter unicode61'
        );
        """
    )


def _load_csv_into_db(conn: sqlite3.Connection) -> int:
    if not CSV_PATH.exists():
        raise FileNotFoundError(f"Schemes dataset not found at {CSV_PATH}")

    csv.field_size_limit(min(sys.maxsize, 10_000_000))

    rows_to_insert: list[tuple[Any, ...]] = []
    with CSV_PATH.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        for raw_row in reader:
            # Safely ignore the unnamed empty column "" present in schemes.csv
            row = {k: v for k, v in raw_row.items() if k is not None and k.strip() != ""}

            scheme_name = clean_text(row.get("scheme_name"))
            if not scheme_name:
                continue

            slug = clean_text(row.get("slug"))
            details = clean_text(row.get("details"))
            benefits = clean_text(row.get("benefits"))
            eligibility = clean_text(row.get("eligibility"))
            application = clean_text(row.get("application"))
            documents_raw = clean_text(row.get("documents"))
            level = clean_text(row.get("level"))
            scheme_category = clean_text(row.get("schemeCategory"))
            tags = clean_text(row.get("tags"))

            state = extract_state_from_row(scheme_name, details, eligibility, tags, level)
            min_age, max_age = extract_age_bounds(eligibility, details)
            doc_list = parse_documents(row.get("documents"))
            official_url = f"{OFFICIAL_URL_BASE}{slug}" if slug else ""

            rows_to_insert.append(
                (
                    scheme_name,
                    slug,
                    details,
                    benefits,
                    eligibility,
                    application,
                    documents_raw,
                    json.dumps(doc_list, ensure_ascii=False),
                    level,
                    scheme_category,
                    tags,
                    state,
                    min_age,
                    max_age,
                    official_url,
                )
            )

    with conn:
        conn.executemany(
            """
            INSERT INTO schemes (
                scheme_name, slug, details, benefits, eligibility,
                application, documents, documents_json, level,
                scheme_category, tags, state, min_age, max_age, official_url
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            rows_to_insert,
        )
        conn.execute("INSERT INTO schemes_fts(schemes_fts) VALUES('rebuild')")

    return len(rows_to_insert)


def init_db(force_rebuild: bool = False) -> int:
    """Initialize SQLite + FTS5 database from data/schemes.csv if missing or empty."""
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    db_exists = DB_PATH.exists()

    conn = get_connection()
    try:
        if db_exists and not force_rebuild:
            try:
                count = conn.execute("SELECT COUNT(*) FROM schemes").fetchone()[0]
                fts_check = conn.execute(
                    "SELECT name FROM sqlite_master WHERE type='table' AND name='schemes_fts'"
                ).fetchone()
                if count > 0 and fts_check is not None:
                    return int(count)
            except sqlite3.Error:
                pass

        _create_schema(conn)
        return _load_csv_into_db(conn)
    finally:
        conn.close()


def get_scheme_count() -> int:
    """Return total number of schemes loaded in SQLite."""
    if not DB_PATH.exists():
        return 0
    conn = get_connection()
    try:
        row = conn.execute("SELECT COUNT(*) FROM schemes").fetchone()
        return int(row[0]) if row else 0
    except sqlite3.Error:
        return 0
    finally:
        conn.close()


def _build_fts_query(keywords: list[str], category: str | None) -> str:
    terms: list[str] = []
    seen: set[str] = set()

    def add_term(token: str) -> None:
        cleaned = re.sub(r"[^a-zA-Z0-9\s]", " ", token).strip().lower()
        for part in cleaned.split():
            if len(part) >= 2 and part not in seen:
                seen.add(part)
                terms.append(f'"{part}"*')

    for kw in keywords:
        add_term(kw)

    if category and category in CATEGORY_SEARCH_SYNONYMS:
        for syn in CATEGORY_SEARCH_SYNONYMS[category]:
            add_term(syn)

    if not terms:
        for fallback in ("pension", "senior", "elderly", "welfare", "assistance"):
            add_term(fallback)

    return " OR ".join(terms[:18])


def _build_eligibility_reason(
    row: sqlite3.Row,
    age: int | None,
    state: str | None,
    category: str | None,
) -> str:
    reasons: list[str] = []

    row_state = row["state"] or ""
    row_level = row["level"] or ""
    if state:
        if row_state.lower() == state.lower():
            reasons.append(f"State scheme for {state}")
        elif row_level.lower() == "central" or row_state == "All India":
            reasons.append(f"Central scheme applicable in {state}")
    elif row_level.lower() == "central":
        reasons.append("Central Government scheme (All India)")
    elif row_state:
        reasons.append(f"Available in {row_state}")

    min_age = row["min_age"]
    max_age = row["max_age"]
    if age is not None:
        if min_age is not None and max_age is not None:
            reasons.append(f"Age {age} fits {min_age}-{max_age} yrs limit")
        elif min_age is not None:
            reasons.append(f"Age {age} meets minimum {min_age}+ yrs")
        elif max_age is not None:
            reasons.append(f"Age {age} is within up to {max_age} yrs limit")

    if category and category != "general":
        reasons.append(f"Matches {category} support")

    elig_excerpt = summarize_text(row["eligibility"], max_chars=150)
    if reasons and elig_excerpt:
        return f"{' • '.join(reasons)}. {elig_excerpt}"
    if reasons:
        return " • ".join(reasons)
    return elig_excerpt or "Check official eligibility criteria."


def search_schemes(profile: dict[str, Any], limit: int = 5) -> list[dict[str, Any]]:
    """Query SQLite FTS5 + state/age/gender filters and return top ranked matches."""
    if not DB_PATH.exists():
        init_db()

    age: int | None = profile.get("age")
    state: str | None = normalize_state_name(profile.get("state"))
    gender: str | None = (profile.get("gender") or "").lower() or None
    category: str | None = (profile.get("category") or "").lower() or None
    keywords: list[str] = list(profile.get("keywords") or [])

    fts_query = _build_fts_query(keywords, category)

    where_clauses: list[str] = []
    params: list[Any] = [fts_query]

    if state:
        where_clauses.append(
            "(s.state = ? OR s.state = 'All India' OR LOWER(s.level) = 'central')"
        )
        params.append(state)

    if age is not None:
        where_clauses.append("(s.min_age IS NULL OR s.min_age <= ?)")
        params.append(age)
        where_clauses.append("(s.max_age IS NULL OR s.max_age >= ?)")
        params.append(age)

    where_sql = f"AND {' AND '.join(where_clauses)}" if where_clauses else ""

    sql = f"""
        SELECT
            s.*,
            bm25(schemes_fts, 4.0, 1.0, 1.5, 1.5, 0.5, 1.5, 3.0) AS fts_rank
        FROM schemes_fts
        JOIN schemes s ON s.id = schemes_fts.rowid
        WHERE schemes_fts MATCH ?
        {where_sql}
        ORDER BY fts_rank ASC
        LIMIT 60
    """

    conn = get_connection()
    try:
        candidates = conn.execute(sql, params).fetchall()

        # Fallback if FTS + strict filters yielded too few results
        if len(candidates) < limit and state:
            fallback_sql = """
                SELECT s.*, 0.0 AS fts_rank
                FROM schemes s
                WHERE (s.state = ? OR s.state = 'All India' OR LOWER(s.level) = 'central')
                LIMIT 60
            """
            candidates = conn.execute(fallback_sql, (state,)).fetchall()
    finally:
        conn.close()

    scored: list[tuple[float, sqlite3.Row]] = []
    for row in candidates:
        # Lower bm25 score means better FTS match; convert to positive score
        score = max(0.0, -float(row["fts_rank"]))

        blob = f"{row['scheme_name']} {row['details']} {row['eligibility']} {row['tags']}".lower()

        # State specificity bonus
        if state:
            if (row["state"] or "").lower() == state.lower():
                score += 6.0
            elif (row["level"] or "").lower() == "central":
                score += 2.5

        # Senior / age alignment bonus
        if age is not None:
            if age >= 60 and any(
                t in blob for t in ("senior citizen", "old age", "elderly", "pension", "60 year")
            ):
                score += 3.5
            if row["min_age"] is not None and row["min_age"] <= age:
                score += 1.0

        # Category alignment bonus
        if category and category in CATEGORY_SEARCH_SYNONYMS:
            hits = sum(1 for term in CATEGORY_SEARCH_SYNONYMS[category] if term in blob)
            score += min(hits * 2.0, 8.0)

        # Gender alignment
        if gender == "female" and any(t in blob for t in ("woman", "women", "widow", "mahila", "female")):
            score += 2.5
        elif gender == "male" and category != "widow" and any(
            t in blob for t in ("only for women", "widow pension", "widowed woman", "mahila")
        ):
            score -= 4.0

        scored.append((score, row))

    scored.sort(key=lambda item: item[0], reverse=True)

    results: list[dict[str, Any]] = []
    for _, row in scored[:limit]:
        try:
            docs = json.loads(row["documents_json"] or "[]")
        except json.JSONDecodeError:
            docs = parse_documents(row["documents"])

        official_url = row["official_url"] or (
            f"{OFFICIAL_URL_BASE}{row['slug']}" if row["slug"] else None
        )

        results.append(
            {
                "id": row["id"],
                "title": row["scheme_name"],
                "scheme_name": row["scheme_name"],
                "summary": summarize_text(row["details"], max_chars=240),
                "eligibility_reason": _build_eligibility_reason(row, age, state, category),
                "benefits": summarize_text(row["benefits"], max_chars=280) or "See official guidelines for benefit details.",
                "document_checklist": docs,
                "official_url": official_url or None,
                "level": row["level"] or "",
                "state": row["state"] or "",
                "scheme_category": row["scheme_category"] or "",
            }
        )

    return results

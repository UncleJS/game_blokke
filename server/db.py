"""SQLite helpers for Blokke high scores.

SPDX-License-Identifier: CC-BY-NC-SA-4.0
Copyright (C) 2026 UncleJS
"""

from __future__ import annotations

import os
import sqlite3
from contextlib import closing
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

DB_PATH = Path(os.environ.get("SCORES_DB", "/data/scores.db"))

BUSY_TIMEOUT_MS = 5000
KEEP_ROWS = 100
UTC_FORMAT = "%Y-%m-%dT%H:%M:%SZ"


def _connect() -> sqlite3.Connection:
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(DB_PATH, timeout=BUSY_TIMEOUT_MS / 1000)
    conn.row_factory = sqlite3.Row
    conn.execute(f"PRAGMA busy_timeout={BUSY_TIMEOUT_MS}")
    return conn


def _utc_now() -> str:
    return datetime.now(timezone.utc).strftime(UTC_FORMAT)


def init_db() -> None:
    """Create the schema, or migrate an older one, idempotently."""
    with closing(_connect()) as conn:
        conn.execute("PRAGMA journal_mode=WAL")
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS scores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                score INTEGER NOT NULL,
                lines INTEGER NOT NULL,
                level INTEGER NOT NULL,
                created_UTC TEXT NOT NULL
            )
            """
        )
        columns = {row["name"] for row in conn.execute("PRAGMA table_info(scores)")}
        if "created_at" in columns and "created_UTC" not in columns:
            conn.execute("ALTER TABLE scores RENAME COLUMN created_at TO created_UTC")
        # Older rows used datetime.isoformat() (e.g. "...12:00:00.123456+00:00").
        # SQLite parses that, converts the offset to UTC and drops the fraction.
        # Leave any value SQLite cannot parse untouched.
        conn.execute(
            """
            UPDATE scores
            SET created_UTC = COALESCE(strftime(?, created_UTC), created_UTC)
            WHERE created_UTC NOT LIKE '%Z'
            """,
            (UTC_FORMAT,),
        )
        conn.commit()


def _top(conn: sqlite3.Connection, limit: int) -> list[dict[str, Any]]:
    rows = conn.execute(
        """
        SELECT id, name, score, lines, level, created_UTC
        FROM scores
        ORDER BY score DESC, id ASC
        LIMIT ?
        """,
        (limit,),
    ).fetchall()
    return [dict(row) for row in rows]


def top_scores(limit: int = 10) -> list[dict[str, Any]]:
    with closing(_connect()) as conn:
        return _top(conn, limit)


def insert_score(name: str, score: int, lines: int, level: int) -> list[dict[str, Any]]:
    """Insert a score, keep only the best KEEP_ROWS rows, return the top 10."""
    with closing(_connect()) as conn:
        try:
            conn.execute(
                """
                INSERT INTO scores (name, score, lines, level, created_UTC)
                VALUES (?, ?, ?, ?, ?)
                """,
                (name, score, lines, level, _utc_now()),
            )
            conn.execute(
                """
                DELETE FROM scores WHERE id NOT IN (
                    SELECT id FROM scores ORDER BY score DESC, id ASC LIMIT ?
                )
                """,
                (KEEP_ROWS,),
            )
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        return _top(conn, 10)

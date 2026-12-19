"""FastAPI app: static Blokke frontend + SQLite high-score API.

SPDX-License-Identifier: CC-BY-NC-SA-4.0
Copyright (C) 2026 UncleJS
"""

from __future__ import annotations

import logging
import math
import re
import threading
import time
from collections import deque
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator, model_validator

from db import init_db, insert_score, top_scores

logger = logging.getLogger("blokke")

ROOT = Path(__file__).resolve().parent.parent
NAME_RE = re.compile(r"^[A-Za-z0-9 ]{1,12}$")

# --- Game rules, mirrored from the frontend. Keep in sync with: ----------------
#   js/pieces.js: COLS, ROWS, HIDDEN_ROWS
#   js/game.js:   LINE_SCORES, hard drop adds dropped*2,
#                 a clear adds LINE_SCORES[cleared]*level,
#                 level = floor(lines / 10) + 1
COLS = 10
ROWS = 20
HIDDEN_ROWS = 2
LINE_SCORES = (0, 100, 300, 500, 800)

BOARD_ROWS = ROWS + HIDDEN_ROWS
MAX_LINE_POINTS_PER_LINE = max(LINE_SCORES[c] / c for c in range(1, 5))  # 200 (a 4-line clear)
MAX_DROP_POINTS_PER_PIECE = 2 * BOARD_ROWS
MAX_LINES = 100_000
MAX_LEVEL = MAX_LINES // 10 + 1


def expected_level(lines: int) -> int:
    return lines // 10 + 1


def max_score(lines: int) -> int:
    """Generous upper bound on the score of any real game that cleared `lines` lines.

    Line points: every clear scores LINE_SCORES[c] * level <= 200 * c * level,
    and level never goes down, so the sum is <= 200 * lines * final_level.

    Drop points: each piece adds 4 cells to the board; a cleared line removes
    COLS cells; at most COLS * BOARD_ROWS cells remain at the end. So
    4 * pieces <= lines * COLS + COLS * BOARD_ROWS. Each hard drop moves a piece
    fewer than BOARD_ROWS rows, so it adds less than 2 * BOARD_ROWS points.
    """
    line_points = int(MAX_LINE_POINTS_PER_LINE) * lines * expected_level(lines)
    max_pieces = math.ceil((lines * COLS + COLS * BOARD_ROWS) / 4)
    return line_points + MAX_DROP_POINTS_PER_PIECE * max_pieces


# --- Rate limit -------------------------------------------------------------------
class RateLimiter:
    """Sliding-window limit per client IP, in memory, safe across threadpool workers."""

    def __init__(self, limit: int, window_s: float, max_tracked: int = 10_000) -> None:
        self.limit = limit
        self.window_s = window_s
        self.max_tracked = max_tracked
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()
        self._last_sweep = time.monotonic()

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()

    def _sweep(self, now: float) -> None:
        cutoff = now - self.window_s
        stale = [ip for ip, hits in self._hits.items() if not hits or hits[-1] <= cutoff]
        for ip in stale:
            del self._hits[ip]
        self._last_sweep = now

    def check(self, key: str) -> float | None:
        """Record a hit. Return None if allowed, else seconds until a slot frees."""
        now = time.monotonic()
        with self._lock:
            if now - self._last_sweep >= self.window_s or len(self._hits) >= self.max_tracked:
                self._sweep(now)
            if key not in self._hits and len(self._hits) >= self.max_tracked:
                # Hard cap on tracked clients: refuse new keys until a slot frees.
                return self.window_s
            hits = self._hits.setdefault(key, deque())
            cutoff = now - self.window_s
            while hits and hits[0] <= cutoff:
                hits.popleft()
            if len(hits) >= self.limit:
                return hits[0] + self.window_s - now
            hits.append(now)
            return None


score_limiter = RateLimiter(limit=10, window_s=60.0)


def limit_score_posts(request: Request) -> None:
    client = request.client.host if request.client else "unknown"
    retry_after = score_limiter.check(client)
    if retry_after is not None:
        raise HTTPException(
            status_code=429,
            detail="Too many scores submitted; try again later",
            headers={"Retry-After": str(max(1, math.ceil(retry_after)))},
        )


# --- App --------------------------------------------------------------------------
@asynccontextmanager
async def lifespan(_app: FastAPI) -> AsyncIterator[None]:
    init_db()
    yield


app = FastAPI(
    title="Blokke",
    lifespan=lifespan,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)


class ScoreIn(BaseModel):
    name: str = Field(min_length=1, max_length=12)
    score: int = Field(ge=0, le=2**53 - 1)
    lines: int = Field(ge=0, le=MAX_LINES)
    level: int = Field(ge=1, le=MAX_LEVEL)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        name = " ".join(value.strip().split())
        if not NAME_RE.fullmatch(name):
            raise ValueError("Name must be 1–12 alphanumeric characters or spaces")
        return name

    @model_validator(mode="after")
    def check_plausible(self) -> ScoreIn:
        if self.level != expected_level(self.lines):
            raise ValueError("level does not match lines")
        if self.score > max_score(self.lines):
            raise ValueError("score is not possible for the lines cleared")
        return self


@app.get("/api/scores")
def get_scores() -> list[dict]:
    try:
        return top_scores()
    except Exception:
        logger.exception("Failed to read scores")
        raise HTTPException(status_code=500, detail="internal error") from None


@app.post("/api/scores", dependencies=[Depends(limit_score_posts)])
def post_score(body: ScoreIn) -> list[dict]:
    try:
        return insert_score(body.name, body.score, body.lines, body.level)
    except Exception:
        logger.exception("Failed to save score")
        raise HTTPException(status_code=500, detail="internal error") from None


@app.get("/")
def index() -> FileResponse:
    return FileResponse(ROOT / "index.html")


app.mount("/css", StaticFiles(directory=ROOT / "css"), name="css")
app.mount("/js", StaticFiles(directory=ROOT / "js"), name="js")

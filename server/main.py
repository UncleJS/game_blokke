"""FastAPI app: static Blokke frontend + SQLite high-score API."""

from __future__ import annotations

import re
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field, field_validator

from db import init_db, insert_score, top_scores

ROOT = Path(__file__).resolve().parent.parent
NAME_RE = re.compile(r"^[A-Za-z0-9 ]{1,12}$")

app = FastAPI(title="Blokke")


class ScoreIn(BaseModel):
    name: str = Field(min_length=1, max_length=12)
    score: int = Field(ge=0, le=10_000_000)
    lines: int = Field(ge=0, le=100_000)
    level: int = Field(ge=1, le=1000)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        name = " ".join(value.strip().split())
        if not NAME_RE.fullmatch(name):
            raise ValueError("Name must be 1–12 alphanumeric characters or spaces")
        return name


@app.on_event("startup")
def on_startup() -> None:
    init_db()


@app.get("/api/scores")
def get_scores() -> list[dict]:
    return top_scores()


@app.post("/api/scores")
def post_score(body: ScoreIn) -> list[dict]:
    try:
        return insert_score(body.name, body.score, body.lines, body.level)
    except Exception as exc:  # pragma: no cover
        raise HTTPException(status_code=500, detail=str(exc)) from exc


@app.get("/")
def index() -> FileResponse:
    return FileResponse(ROOT / "index.html")


app.mount("/css", StaticFiles(directory=ROOT / "css"), name="css")
app.mount("/js", StaticFiles(directory=ROOT / "js"), name="js")

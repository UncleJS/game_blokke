// SPDX-License-Identifier: CC-BY-NC-SA-4.0
// Copyright (C) 2026 UncleJS
const NAME_RE = /^[A-Za-z0-9 ]{1,12}$/;

export function normalizeName(raw) {
  return String(raw ?? "").trim().replace(/\s+/g, " ");
}

export function isValidName(name) {
  return NAME_RE.test(name);
}

export async function fetchScores() {
  const res = await fetch("/api/scores");
  if (!res.ok) throw new Error("Failed to load scores");
  return res.json();
}

export async function submitScore({ name, score, lines, level }) {
  const res = await fetch("/api/scores", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, score, lines, level }),
  });
  if (!res.ok) {
    const detail = await res.text();
    const err = new Error(detail || "Failed to save score");
    err.status = res.status;
    throw err;
  }
  return res.json();
}

export function renderLeaderboard(listEl, scores) {
  listEl.replaceChildren();
  if (!scores || scores.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No scores yet";
    listEl.append(empty);
    return;
  }
  scores.forEach((entry, index) => {
    const li = document.createElement("li");
    const rank = document.createElement("span");
    rank.className = "rank";
    rank.textContent = String(index + 1);
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = entry.name;
    const score = document.createElement("span");
    score.className = "score";
    score.textContent = String(entry.score);
    li.append(rank, name, score);
    listEl.append(li);
  });
}

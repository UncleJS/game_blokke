// SPDX-License-Identifier: CC-BY-NC-SA-4.0
// Copyright (C) 2026 UncleJS
import {
  createBag,
  spawnPiece,
} from "./pieces.js";
import {
  clearLines,
  collides,
  createBoard,
  hardDropY,
  isLockOut,
  lockPiece,
  tryRotate,
} from "./board.js";
import { createInput } from "./input.js";

const LINE_SCORES = [0, 100, 300, 500, 800];
// Longest frame step fed to gravity, so a long-hidden tab can't fast-forward the game.
const MAX_FRAME_MS = 250;
// Rotations per piece that may kick the piece upward; stops pieces climbing forever.
const MAX_UP_KICKS = 15;

function gravityMs(level) {
  return Math.max(80, 800 - (level - 1) * 70);
}

export function createGame({
  renderer,
  onStats,
  onState,
  onController,
  onEscape,
  onPlayAgain,
  onUiKey,
  onStartRequest,
  isInputBlocked,
}) {
  let board = createBoard();
  let bag = createBag();
  let nextType = bag.pop();
  let active = null;
  let score = 0;
  let lines = 0;
  let level = 1;
  let state = "idle"; // idle | playing | paused | over
  let dropAcc = 0;
  let lastTs = 0;
  let raf = 0;
  let suspended = false;
  let upKicks = 0;
  let gameId = 0;

  // True while a modal (the confirm dialog) owns input: game actions are ignored.
  const blocked = () => Boolean(isInputBlocked?.());

  function hardDrop() {
    if (state !== "playing" || !active) return;
    const y = hardDropY(board, active);
    const dropped = y - active.y;
    active = { ...active, y };
    score += dropped * 2;
    lockAndSpawn();
  }

  const input = createInput({
    move: (dir) => {
      if (blocked() || state !== "playing" || !active) return;
      const next = { ...active, x: active.x + dir };
      if (!collides(board, next)) {
        active = next;
        paint();
      }
    },
    rotate: (dir) => {
      if (blocked() || state !== "playing" || !active) return;
      const rotated = tryRotate(board, active, dir, upKicks < MAX_UP_KICKS);
      if (rotated) {
        if (rotated.y < active.y) upKicks += 1;
        active = rotated;
        paint();
      }
    },
    hardDrop: () => {
      if (blocked()) return;
      hardDrop();
    },
    padA: () => {
      if (blocked()) return;
      if (state === "idle") onStartRequest?.();
      else hardDrop();
    },
    pause: () => {
      if (blocked()) return;
      togglePause();
    },
    restart: () => {
      if (blocked() || suspended) return;
      if (state === "over") onPlayAgain?.();
    },
    startButton: () => {
      if (blocked() || suspended) return;
      if (state === "over") onPlayAgain?.();
      else if (state === "idle") onStartRequest?.();
      else togglePause();
    },
    escape: () => onEscape?.(),
    playAgain: () => {
      if (blocked() || suspended) return;
      if (state === "over") onPlayAgain?.();
    },
    uiKey: (event) => Boolean(onUiKey?.(event)),
    controller: (connected, id) => onController?.(connected, id),
  });

  function togglePause() {
    if (suspended) return;
    if (state === "playing") {
      setState("paused");
    } else if (state === "paused") {
      setState("playing");
      lastTs = performance.now();
    }
  }

  function setState(next) {
    state = next;
    onState?.(state);
  }

  function emitStats() {
    onStats?.({ score, lines, level, next: nextType });
  }

  function takeFromBag() {
    if (bag.length === 0) bag = createBag();
    const type = nextType;
    nextType = bag.pop();
    return type;
  }

  function autoPause() {
    if (state === "playing" && !suspended) setState("paused");
  }

  function spawn() {
    upKicks = 0;
    active = spawnPiece(takeFromBag());
    if (collides(board, active)) {
      active = null;
      setState("over");
      emitStats();
      paint();
      return false;
    }
    dropAcc = 0;
    emitStats();
    return true;
  }

  function lockAndSpawn() {
    const lockedOut = isLockOut(active);
    lockPiece(board, active);
    if (lockedOut) {
      // Locked entirely above the visible field: top out.
      active = null;
      setState("over");
      emitStats();
      paint();
      return;
    }
    const cleared = clearLines(board);
    if (cleared) {
      score += LINE_SCORES[cleared] * level;
      lines += cleared;
      level = Math.floor(lines / 10) + 1;
    }
    active = null;
    emitStats();
    if (state === "playing") spawn();
    paint();
  }

  function softStep() {
    if (!active) return;
    const next = { ...active, y: active.y + 1 };
    if (!collides(board, next)) {
      active = next;
    } else {
      lockAndSpawn();
    }
  }

  function paint() {
    renderer.drawBoard(board, active);
    renderer.drawNext(nextType);
  }

  // Runs for as long as the game is attached, including at the title screen,
  // so the gamepad keeps being polled. Gravity only advances while playing.
  function loop(ts) {
    input.update(ts);
    if (state === "playing") {
      const dt = Math.min(Math.max(ts - lastTs, 0), MAX_FRAME_MS);
      lastTs = ts;
      dropAcc += dt;
      const interval = gravityMs(level);
      while (dropAcc >= interval && state === "playing") {
        dropAcc -= interval;
        softStep();
      }
      paint();
    }
    raf = requestAnimationFrame(loop);
  }

  function reset() {
    board = createBoard();
    bag = createBag();
    nextType = bag.pop();
    active = null;
    score = 0;
    lines = 0;
    level = 1;
    dropAcc = 0;
    emitStats();
    paint();
  }

  function start() {
    suspended = false;
    gameId += 1;
    reset();
    setState("playing");
    if (!spawn()) return;
    lastTs = performance.now();
  }

  function quitToTitle() {
    suspended = false;
    active = null;
    reset();
    setState("idle");
  }

  function suspend() {
    if (state === "playing") {
      suspended = true;
      state = "paused";
    }
  }

  function unsuspend() {
    if (suspended && state === "paused") {
      suspended = false;
      state = "playing";
      lastTs = performance.now();
    }
  }

  function getSnapshot() {
    return { score, lines, level, state, suspended, gameId };
  }

  function onVisibilityChange() {
    if (document.visibilityState === "hidden") autoPause();
  }

  function attach() {
    input.attach();
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("blur", autoPause);
    paint();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(loop);
  }

  function detach() {
    cancelAnimationFrame(raf);
    input.detach();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("blur", autoPause);
  }

  return {
    attach,
    detach,
    start,
    quitToTitle,
    suspend,
    unsuspend,
    autoPause,
    getSnapshot,
    paint,
  };
}

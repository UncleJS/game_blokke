import {
  createBag,
  spawnPiece,
} from "./pieces.js";
import {
  clearLines,
  collides,
  createBoard,
  hardDropY,
  lockPiece,
  tryRotate,
} from "./board.js";
import { createInput } from "./input.js";

const LINE_SCORES = [0, 100, 300, 500, 800];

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

  const input = createInput({
    move: (dir) => {
      if (state !== "playing" || !active) return;
      const next = { ...active, x: active.x + dir };
      if (!collides(board, next)) {
        active = next;
        paint();
      }
    },
    rotate: (dir) => {
      if (state !== "playing" || !active) return;
      const rotated = tryRotate(board, active, dir);
      if (rotated) {
        active = rotated;
        paint();
      }
    },
    hardDrop: () => {
      if (state !== "playing" || !active) return;
      const y = hardDropY(board, active);
      const dropped = y - active.y;
      active = { ...active, y };
      score += dropped * 2;
      lockAndSpawn();
    },
    pause: () => togglePause(),
    restart: () => {
      if (suspended) return;
      if (state === "over") onPlayAgain?.();
    },
    startButton: () => {
      if (suspended) return;
      if (state === "over") onPlayAgain?.();
      else togglePause();
    },
    escape: () => onEscape?.(),
    playAgain: () => {
      if (suspended) return;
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

  function spawn() {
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
    lockPiece(board, active);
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

  function loop(ts) {
    if (state !== "playing" && state !== "paused" && state !== "over") return;
    input.update(ts);
    if (state === "playing") {
      const dt = ts - lastTs;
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
    cancelAnimationFrame(raf);
    reset();
    setState("playing");
    if (!spawn()) return;
    lastTs = performance.now();
    raf = requestAnimationFrame(loop);
  }

  function quitToTitle() {
    cancelAnimationFrame(raf);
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
    return { score, lines, level, state, suspended };
  }

  function attach() {
    input.attach();
    paint();
  }

  function detach() {
    cancelAnimationFrame(raf);
    input.detach();
  }

  return { attach, detach, start, quitToTitle, suspend, unsuspend, getSnapshot, paint };
}

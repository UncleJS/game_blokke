import { createRenderer } from "./render.js";
import { createGame } from "./game.js";
import {
  fetchScores,
  isValidName,
  normalizeName,
  renderLeaderboard,
  submitScore,
} from "./scores.js";

const boardCanvas = document.getElementById("board-canvas");
const nextCanvas = document.getElementById("next-canvas");
const themeToggle = document.getElementById("theme-toggle");
const controllerStatus = document.getElementById("controller-status");
const overlayStart = document.getElementById("overlay-start");
const overlayPause = document.getElementById("overlay-pause");
const overlayOver = document.getElementById("overlay-over");
const overlayConfirm = document.getElementById("overlay-confirm");
const confirmTitle = document.getElementById("confirm-title");
const confirmCopy = document.getElementById("confirm-copy");
const btnConfirm = document.getElementById("btn-confirm");
const btnCancel = document.getElementById("btn-cancel");
const playerNameInput = document.getElementById("player-name");
const nameError = document.getElementById("name-error");
const btnStart = document.getElementById("btn-start");
const btnAgain = document.getElementById("btn-again");
const finalScore = document.getElementById("final-score");
const leaderboards = [
  document.getElementById("leaderboard-start"),
  document.getElementById("leaderboard-side"),
  document.getElementById("leaderboard-over"),
];

const statScore = document.getElementById("stat-score");
const statLevel = document.getElementById("stat-level");
const statLines = document.getElementById("stat-lines");

let playerName = "";
let submitting = false;
let confirmMode = null; // "title" | "exit" | "dismiss" | null
let resumeAfterConfirm = null; // "playing" | "paused" | "over" | "idle" | null

function syncThemeButton() {
  const theme = document.documentElement.getAttribute("data-theme") || "dark";
  themeToggle.textContent = theme === "dark" ? "Light" : "Dark";
}

themeToggle.addEventListener("click", () => {
  const current = document.documentElement.getAttribute("data-theme") || "dark";
  const next = current === "dark" ? "light" : "dark";
  document.documentElement.setAttribute("data-theme", next);
  try {
    localStorage.setItem("blokke-theme", next);
  } catch (_) {}
  syncThemeButton();
  game.paint();
});
syncThemeButton();

async function refreshLeaderboards(scores) {
  const list = scores ?? (await fetchScores().catch(() => []));
  for (const el of leaderboards) {
    renderLeaderboard(el, list);
  }
}

function validateNameField() {
  const name = normalizeName(playerNameInput.value);
  const ok = isValidName(name);
  btnStart.disabled = !ok;
  nameError.hidden = ok || name.length === 0;
  return ok ? name : null;
}

playerNameInput.addEventListener("input", validateNameField);
playerNameInput.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !btnStart.disabled) {
    event.preventDefault();
    beginGame();
  }
});

function hideAllOverlays() {
  overlayStart.hidden = true;
  overlayPause.hidden = true;
  overlayOver.hidden = true;
  overlayConfirm.hidden = true;
}

function showOnly(overlay) {
  overlayStart.hidden = overlay !== overlayStart;
  overlayPause.hidden = overlay !== overlayPause;
  overlayOver.hidden = overlay !== overlayOver;
  overlayConfirm.hidden = overlay !== overlayConfirm;
}

function beginGame() {
  const name = validateNameField();
  if (!name) return;
  playerName = name;
  hideAllOverlays();
  game.start();
}

function openConfirm() {
  const snap = game.getSnapshot();
  const effective =
    snap.suspended && snap.state === "paused" ? "playing" : snap.state;
  resumeAfterConfirm = effective;

  if (effective === "idle") {
    confirmMode = "exit";
    confirmTitle.textContent = "Exit Blokke?";
    confirmCopy.textContent = "Close this game session and leave the page?";
    btnConfirm.textContent = "Exit";
  } else {
    confirmMode = "title";
    confirmTitle.textContent = "Leave game?";
    confirmCopy.textContent =
      effective === "over"
        ? "Return to the title screen?"
        : "Return to the title screen? Progress in this round will be lost.";
    btnConfirm.textContent = "Return";
  }

  if (effective === "playing") {
    game.suspend();
  }

  btnCancel.hidden = false;
  showOnly(overlayConfirm);
}

function closeConfirm(cancelled) {
  overlayConfirm.hidden = true;
  confirmMode = null;
  const resume = resumeAfterConfirm;
  resumeAfterConfirm = null;

  if (!cancelled) return;

  if (resume === "playing") {
    game.unsuspend();
    hideAllOverlays();
  } else if (resume === "idle") {
    showOnly(overlayStart);
    playerNameInput.focus();
  } else if (resume === "paused") {
    showOnly(overlayPause);
  } else if (resume === "over") {
    showOnly(overlayOver);
  }
}

function confirmAction() {
  const mode = confirmMode;
  closeConfirm(false);
  if (mode === "title") {
    game.quitToTitle();
    playerNameInput.value = playerName;
    validateNameField();
    showOnly(overlayStart);
    refreshLeaderboards();
    playerNameInput.focus();
  } else if (mode === "exit") {
    window.close();
    setTimeout(() => {
      if (!window.closed) {
        confirmTitle.textContent = "Unable to exit";
        confirmCopy.textContent =
          "This tab could not be closed automatically. You can close it manually.";
        btnConfirm.textContent = "OK";
        btnCancel.hidden = true;
        confirmMode = "dismiss";
        showOnly(overlayConfirm);
      }
    }, 50);
  } else if (mode === "dismiss") {
    showOnly(overlayStart);
    playerNameInput.focus();
  }
}

btnConfirm.addEventListener("click", confirmAction);
btnCancel.addEventListener("click", () => closeConfirm(true));

function playAgain() {
  game.quitToTitle();
  playerNameInput.value = playerName;
  validateNameField();
  showOnly(overlayStart);
  refreshLeaderboards();
  playerNameInput.focus();
}

btnStart.addEventListener("click", beginGame);
btnAgain.addEventListener("click", playAgain);

const renderer = createRenderer(boardCanvas, nextCanvas);
const game = createGame({
  renderer,
  onStats({ score, lines, level }) {
    statScore.textContent = String(score);
    statLevel.textContent = String(level);
    statLines.textContent = String(lines);
  },
  onEscape() {
    if (!overlayConfirm.hidden) {
      if (confirmMode === "dismiss") {
        confirmAction();
        return;
      }
      closeConfirm(true);
      return;
    }
    openConfirm();
  },
  onPlayAgain() {
    playAgain();
  },
  async onState(state) {
    if (!overlayConfirm.hidden) return;
    if (state === "playing") {
      hideAllOverlays();
    } else if (state === "paused") {
      showOnly(overlayPause);
    } else if (state === "over") {
      const snap = game.getSnapshot();
      finalScore.textContent = String(snap.score);
      showOnly(overlayOver);
      if (!submitting && playerName) {
        submitting = true;
        try {
          const scores = await submitScore({
            name: playerName,
            score: snap.score,
            lines: snap.lines,
            level: snap.level,
          });
          await refreshLeaderboards(scores);
        } catch (err) {
          console.error(err);
          await refreshLeaderboards();
        } finally {
          submitting = false;
        }
      }
    } else if (state === "idle") {
      showOnly(overlayStart);
    }
  },
  onController(connected) {
    controllerStatus.dataset.state = connected ? "on" : "off";
    controllerStatus.textContent = connected
      ? "Controller: connected"
      : "Controller: disconnected";
  },
});

game.attach();
validateNameField();
refreshLeaderboards();
playerNameInput.focus();

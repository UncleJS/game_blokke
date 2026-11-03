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
const btnExit = document.getElementById("btn-exit");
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
let confirmFocusIndex = 0;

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

function confirmButtons() {
  return [btnConfirm, btnExit, btnCancel].filter((btn) => !btn.hidden);
}

function setConfirmFocus(index) {
  const buttons = confirmButtons();
  if (buttons.length === 0) return;
  confirmFocusIndex = ((index % buttons.length) + buttons.length) % buttons.length;
  buttons.forEach((btn, i) => {
    const selected = i === confirmFocusIndex;
    btn.classList.toggle("btn-primary", selected);
    btn.classList.toggle("theme-toggle", !selected);
    btn.classList.toggle("is-selected", selected);
    btn.setAttribute("aria-selected", selected ? "true" : "false");
  });
  buttons[confirmFocusIndex].focus();
}

function activateConfirmFocus() {
  const buttons = confirmButtons();
  const btn = buttons[confirmFocusIndex];
  if (!btn) return;
  btn.click();
}

function openConfirm() {
  const snap = game.getSnapshot();
  const effective =
    snap.suspended && snap.state === "paused" ? "playing" : snap.state;
  resumeAfterConfirm = effective;

  btnExit.textContent = "Exit";

  if (effective === "idle") {
    confirmMode = "exit";
    confirmTitle.textContent = "Exit Blokke?";
    confirmCopy.textContent = "Close this game session and leave the page?";
    btnConfirm.hidden = true;
    btnExit.hidden = false;
    btnCancel.hidden = false;
  } else {
    confirmMode = "leave";
    confirmTitle.textContent = "Leave game?";
    confirmCopy.textContent =
      effective === "over"
        ? "Return to the title screen, or exit Blokke?"
        : "Return to the title screen, or exit Blokke? Progress in this round will be lost.";
    btnConfirm.hidden = false;
    btnConfirm.textContent = "Return";
    btnExit.hidden = false;
    btnCancel.hidden = false;
  }

  if (effective === "playing") {
    game.suspend();
  }

  showOnly(overlayConfirm);
  setConfirmFocus(0);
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

function returnToTitle() {
  game.quitToTitle();
  playerNameInput.value = playerName;
  validateNameField();
  showOnly(overlayStart);
  refreshLeaderboards();
  playerNameInput.focus();
}

function exitGame() {
  window.close();
  setTimeout(() => {
    if (!window.closed) {
      confirmTitle.textContent = "Unable to exit";
      confirmCopy.textContent =
        "This tab could not be closed automatically. You can close it manually.";
      btnConfirm.hidden = true;
      btnExit.hidden = false;
      btnExit.textContent = "OK";
      btnCancel.hidden = true;
      confirmMode = "dismiss";
      showOnly(overlayConfirm);
      setConfirmFocus(0);
    }
  }, 50);
}

function confirmAction() {
  const mode = confirmMode;
  closeConfirm(false);
  if (mode === "leave") {
    returnToTitle();
  } else if (mode === "exit") {
    exitGame();
  } else if (mode === "dismiss") {
    showOnly(overlayStart);
    playerNameInput.focus();
  }
}

function exitAction() {
  const mode = confirmMode;
  if (mode === "dismiss") {
    confirmAction();
    return;
  }
  closeConfirm(false);
  exitGame();
}

btnConfirm.addEventListener("click", confirmAction);
btnExit.addEventListener("click", exitAction);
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
  onUiKey(event) {
    if (overlayConfirm.hidden) return false;
    const key = event.key;
    if (key === "ArrowLeft" || key === "ArrowRight") {
      event.preventDefault();
      if (event.repeat) return true;
      const buttons = confirmButtons();
      if (buttons.length < 2) return true;
      setConfirmFocus(confirmFocusIndex + (key === "ArrowLeft" ? -1 : 1));
      return true;
    }
    if (key === "Enter") {
      event.preventDefault();
      if (!event.repeat) activateConfirmFocus();
      return true;
    }
    return false;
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

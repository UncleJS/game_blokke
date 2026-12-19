// SPDX-License-Identifier: CC-BY-NC-SA-4.0
// Copyright (C) 2026 UncleJS
/** Keyboard + Xbox Gamepad input with DAS / edge triggers. */

const DAS_DELAY = 170;
const DAS_REPEAT = 50;
const TRIGGER_THRESHOLD = 0.45;

function isTextEntryTarget(target) {
  if (!target || !(target instanceof Element)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  return target.isContentEditable;
}

function buttonValue(button) {
  if (!button) return 0;
  if (typeof button.value === "number") return button.value;
  return button.pressed ? 1 : 0;
}

export function createInput(handlers) {
  const keyHold = {
    left: { held: false, next: 0, started: 0 },
    right: { held: false, next: 0, started: 0 },
  };

  const pad = {
    connected: false,
    id: "",
    moveDir: 0,
    moveNext: 0,
    ltWasDown: false,
    rtWasDown: false,
    aWasDown: false,
    xWasDown: false,
    startWasDown: false,
  };

  function onKeyDown(event) {
    if (event.key === "Escape") {
      event.preventDefault();
      handlers.escape?.();
      return;
    }

    if (handlers.uiKey?.(event)) {
      return;
    }

    if (isTextEntryTarget(event.target)) {
      return;
    }

    if (event.repeat) return;
    const key = event.key;
    if (
      ["ArrowLeft", "ArrowRight", "ArrowDown", "a", "A", "d", "D", "p", "P", "r", "R", "Enter"].includes(
        key,
      )
    ) {
      event.preventDefault();
    }

    if (key === "ArrowLeft") startHold("left", performance.now());
    if (key === "ArrowRight") startHold("right", performance.now());
    if (key === "a" || key === "A") handlers.rotate(-1);
    if (key === "d" || key === "D") handlers.rotate(1);
    if (key === "ArrowDown") handlers.hardDrop();
    if (key === "p" || key === "P") handlers.pause();
    if (key === "r" || key === "R") handlers.restart();
    if (key === "Enter") handlers.playAgain?.();
  }

  function onKeyUp(event) {
    if (isTextEntryTarget(event.target)) {
      stopHold("left");
      stopHold("right");
      return;
    }
    if (event.key === "ArrowLeft") stopHold("left");
    if (event.key === "ArrowRight") stopHold("right");
  }

  function startHold(side, now) {
    const state = keyHold[side];
    if (state.held) return;
    state.held = true;
    state.started = now;
    state.next = now + DAS_DELAY;
    handlers.move(side === "left" ? -1 : 1);
  }

  function stopHold(side) {
    keyHold[side].held = false;
  }

  // Losing focus means keyup / button-release events may never arrive.
  function onBlur() {
    stopHold("left");
    stopHold("right");
    pad.moveDir = 0;
    pad.moveNext = 0;
  }

  function pollGamepad(now) {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    let gp = null;
    for (const candidate of pads) {
      if (candidate) {
        gp = candidate;
        break;
      }
    }

    const connected = Boolean(gp);
    if (connected !== pad.connected || (gp && gp.id !== pad.id)) {
      pad.connected = connected;
      pad.id = gp ? gp.id : "";
      handlers.controller(connected, pad.id);
      pad.moveDir = 0;
      pad.ltWasDown = false;
      pad.rtWasDown = false;
      pad.aWasDown = false;
      pad.xWasDown = false;
      pad.startWasDown = false;
    }
    if (!gp) return;

    // Bumpers: LB = move left, RB = move right (buttons 4 / 5 on standard mapping).
    const lbHeld = Boolean(gp.buttons[4]?.pressed);
    const rbHeld = Boolean(gp.buttons[5]?.pressed);
    let move = 0;
    if (lbHeld && !rbHeld) move = -1;
    else if (rbHeld && !lbHeld) move = 1;

    if (move !== pad.moveDir) {
      pad.moveDir = move;
      if (move !== 0) {
        pad.moveNext = now + DAS_DELAY;
        handlers.move(move);
      }
    } else if (move !== 0 && now >= pad.moveNext) {
      handlers.move(move);
      pad.moveNext = now + DAS_REPEAT;
    }

    // Triggers: LT = rotate CCW, RT = rotate CW (buttons 6 / 7).
    const ltDown = buttonValue(gp.buttons[6]) >= TRIGGER_THRESHOLD;
    const rtDown = buttonValue(gp.buttons[7]) >= TRIGGER_THRESHOLD;
    if (ltDown && !pad.ltWasDown) handlers.rotate(-1);
    if (rtDown && !pad.rtWasDown) handlers.rotate(1);
    pad.ltWasDown = ltDown;
    pad.rtWasDown = rtDown;

    const aDown = Boolean(gp.buttons[0]?.pressed);
    // A — hard drop in play, start a game at the title.
    if (aDown && !pad.aWasDown) (handlers.padA ?? handlers.hardDrop)();
    pad.aWasDown = aDown;

    // X button (standard mapping index 2) — Play again on game over.
    const xDown = Boolean(gp.buttons[2]?.pressed);
    if (xDown && !pad.xWasDown) handlers.playAgain?.();
    pad.xWasDown = xDown;

    const startDown = Boolean(gp.buttons[9]?.pressed);
    if (startDown && !pad.startWasDown) {
      handlers.startButton();
    }
    pad.startWasDown = startDown;
  }

  function update(now) {
    for (const side of ["left", "right"]) {
      const state = keyHold[side];
      if (state.held && now >= state.next) {
        handlers.move(side === "left" ? -1 : 1);
        state.next = now + DAS_REPEAT;
      }
    }
    pollGamepad(now);
  }

  function onGamepadConnected(event) {
    pad.connected = true;
    pad.id = event.gamepad.id;
    handlers.controller(true, pad.id);
  }

  function onGamepadDisconnected() {
    const still = [...(navigator.getGamepads?.() || [])].some(Boolean);
    pad.connected = still;
    if (!still) {
      pad.id = "";
      handlers.controller(false, "");
    }
  }

  function attach() {
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    window.addEventListener("gamepadconnected", onGamepadConnected);
    window.addEventListener("gamepaddisconnected", onGamepadDisconnected);
  }

  function detach() {
    window.removeEventListener("keydown", onKeyDown);
    window.removeEventListener("keyup", onKeyUp);
    window.removeEventListener("blur", onBlur);
    window.removeEventListener("gamepadconnected", onGamepadConnected);
    window.removeEventListener("gamepaddisconnected", onGamepadDisconnected);
  }

  return { attach, detach, update, get connected() { return pad.connected; } };
}

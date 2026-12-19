// SPDX-License-Identifier: CC-BY-NC-SA-4.0
// Copyright (C) 2026 UncleJS
import { COLORS, COLS, ROWS, HIDDEN_ROWS, cellsOf, getMatrix } from "./pieces.js";
import { hardDropY } from "./board.js";

function cssVar(name, fallback) {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value || fallback;
}

export function createRenderer(boardCanvas, nextCanvas) {
  const boardCtx = boardCanvas.getContext("2d");
  const nextCtx = nextCanvas.getContext("2d");
  const cell = boardCanvas.width / COLS;

  function drawCell(ctx, x, y, color, alpha = 1) {
    const pad = 1.5;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(x * cell + pad, y * cell + pad, cell - pad * 2, cell - pad * 2);
    ctx.globalAlpha = 1;
  }

  function clear(ctx, canvas) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = cssVar("--board-bg", "#070b16");
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  function drawGrid() {
    boardCtx.strokeStyle = cssVar("--line", "rgba(157,184,255,0.18)");
    boardCtx.lineWidth = 1;
    for (let x = 0; x <= COLS; x += 1) {
      boardCtx.beginPath();
      boardCtx.moveTo(x * cell + 0.5, 0);
      boardCtx.lineTo(x * cell + 0.5, boardCanvas.height);
      boardCtx.stroke();
    }
    for (let y = 0; y <= ROWS; y += 1) {
      boardCtx.beginPath();
      boardCtx.moveTo(0, y * cell + 0.5);
      boardCtx.lineTo(boardCanvas.width, y * cell + 0.5);
      boardCtx.stroke();
    }
  }

  function drawBoard(board, active) {
    clear(boardCtx, boardCanvas);
    drawGrid();

    for (let y = HIDDEN_ROWS; y < board.length; y += 1) {
      for (let x = 0; x < COLS; x += 1) {
        const type = board[y][x];
        if (type) {
          drawCell(boardCtx, x, y - HIDDEN_ROWS, COLORS[type]);
        }
      }
    }

    if (active) {
      const ghostY = hardDropY(board, active);
      for (const cellPos of cellsOf({ ...active, y: ghostY })) {
        if (cellPos.y >= HIDDEN_ROWS) {
          drawCell(boardCtx, cellPos.x, cellPos.y - HIDDEN_ROWS, COLORS[active.type], 0.25);
        }
      }
      for (const cellPos of cellsOf(active)) {
        if (cellPos.y >= HIDDEN_ROWS) {
          drawCell(boardCtx, cellPos.x, cellPos.y - HIDDEN_ROWS, COLORS[active.type]);
        }
      }
    }
  }

  function drawNext(type) {
    clear(nextCtx, nextCanvas);
    if (!type) return;
    const matrix = getMatrix(type, 0);
    const size = Math.min(nextCanvas.width, nextCanvas.height) / 6;
    const offsetX = (nextCanvas.width - matrix[0].length * size) / 2;
    const offsetY = (nextCanvas.height - matrix.length * size) / 2;
    nextCtx.fillStyle = COLORS[type];
    for (let y = 0; y < matrix.length; y += 1) {
      for (let x = 0; x < matrix[y].length; x += 1) {
        if (!matrix[y][x]) continue;
        nextCtx.fillRect(
          offsetX + x * size + 1,
          offsetY + y * size + 1,
          size - 2,
          size - 2,
        );
      }
    }
  }

  return { drawBoard, drawNext };
}

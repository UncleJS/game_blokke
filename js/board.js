// SPDX-License-Identifier: CC-BY-NC-SA-4.0
// Copyright (C) 2026 UncleJS
import { COLS, ROWS, HIDDEN_ROWS, cellsOf, getMatrix } from "./pieces.js";

export function createBoard() {
  const totalRows = ROWS + HIDDEN_ROWS;
  return Array.from({ length: totalRows }, () => Array(COLS).fill(null));
}

export function collides(board, piece) {
  for (const cell of cellsOf(piece)) {
    if (cell.x < 0 || cell.x >= COLS || cell.y >= board.length) {
      return true;
    }
    if (cell.y >= 0 && board[cell.y][cell.x]) {
      return true;
    }
  }
  return false;
}

export function lockPiece(board, piece) {
  for (const cell of cellsOf(piece)) {
    if (cell.y >= 0 && cell.y < board.length && cell.x >= 0 && cell.x < COLS) {
      board[cell.y][cell.x] = piece.type;
    }
  }
}

export function clearLines(board) {
  let cleared = 0;
  for (let y = board.length - 1; y >= 0; y -= 1) {
    if (board[y].every((cell) => cell)) {
      board.splice(y, 1);
      board.unshift(Array(COLS).fill(null));
      cleared += 1;
      y += 1;
    }
  }
  return cleared;
}

export function isGameOver(board, piece) {
  return collides(board, piece);
}

/** True when every cell of the piece sits in the hidden rows above the field. */
export function isLockOut(piece) {
  // Top out if the piece locks wholly in the hidden rows, or with any cell
  // above the board (y < 0), which lockPiece would otherwise drop silently.
  const cells = cellsOf(piece);
  return cells.every((cell) => cell.y < HIDDEN_ROWS) || cells.some((cell) => cell.y < 0);
}

/**
 * Rotate with simple wall kicks. Kicks with dy < 0 lift the piece; pass
 * allowUpKick = false to forbid them (the caller caps them per piece).
 */
export function tryRotate(board, piece, dir, allowUpKick = true) {
  const next = {
    ...piece,
    rotation: piece.rotation + dir,
  };
  const kicks = [
    [0, 0],
    [-1, 0],
    [1, 0],
    [0, -1],
    [-1, -1],
    [1, -1],
    [-2, 0],
    [2, 0],
  ];
  for (const [dx, dy] of kicks) {
    if (dy < 0 && !allowUpKick) continue;
    const candidate = { ...next, x: piece.x + dx, y: piece.y + dy };
    if (!collides(board, candidate)) {
      return candidate;
    }
  }
  return null;
}

export function hardDropY(board, piece) {
  let ghost = { ...piece };
  while (!collides(board, { ...ghost, y: ghost.y + 1 })) {
    ghost = { ...ghost, y: ghost.y + 1 };
  }
  return ghost.y;
}

export function visibleBoard(board) {
  return board.slice(HIDDEN_ROWS);
}

export function matrixPreview(type) {
  return getMatrix(type, 0);
}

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

export function tryRotate(board, piece, dir) {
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

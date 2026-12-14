// Board layout: classic 10x10 serpentine board, cell 1 bottom-left, cell 100 top-left.

// head (higher) -> tail (lower)
export const SNAKES: Record<number, number> = {
  16: 6,
  47: 26,
  49: 11,
  56: 53,
  62: 19,
  64: 60,
  87: 24,
  93: 73,
  95: 75,
  98: 78,
};

// bottom -> top
export const LADDERS: Record<number, number> = {
  1: 38,
  4: 14,
  9: 31,
  21: 42,
  28: 84,
  36: 44,
  51: 67,
  71: 91,
  80: 100,
};

export const JUMPS: Record<number, number> = { ...SNAKES, ...LADDERS };

/** Board is drawn in a 100 x 108 viewBox: 100x100 grid + an 8 unit "start" strip below. */
export const BOARD_W = 100;
export const BOARD_H = 108;

export function cellRowCol(n: number) {
  const i = n - 1;
  const row = Math.floor(i / 10); // 0 = bottom
  const c = i % 10;
  const col = row % 2 === 0 ? c : 9 - c;
  return { row, col };
}

/** Center of cell in viewBox units. */
export function cellXY(n: number) {
  const { row, col } = cellRowCol(n);
  return { x: col * 10 + 5, y: (9 - row) * 10 + 5 };
}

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

/* ------------------------------ special squares ------------------------------ */

export type SpecialKind = "shield" | "double" | "bonus" | "swap" | "skip";

export interface SpecialInfo {
  kind: SpecialKind;
  icon: string;
  title: string;
  short: string;
  desc: string;
  /** SVG / UI colours */
  fill: string;
  stroke: string;
  good: boolean;
}

export const SPECIAL_INFO: Record<SpecialKind, SpecialInfo> = {
  shield: {
    kind: "shield",
    icon: "🛡️",
    title: "Shield",
    short: "Shield",
    desc: "Blocks the next snake bite or the next triple-six penalty.",
    fill: "#99f6e4",
    stroke: "#0d9488",
    good: true,
  },
  double: {
    kind: "double",
    icon: "⚡",
    title: "Double Move",
    short: "×2 Roll",
    desc: "Your next roll moves you twice as far.",
    fill: "#fde68a",
    stroke: "#d97706",
    good: true,
  },
  bonus: {
    kind: "bonus",
    icon: "⭐",
    title: "Bonus Roll",
    short: "Roll again",
    desc: "Roll the dice again right away.",
    fill: "#fbcfe8",
    stroke: "#db2777",
    good: true,
  },
  swap: {
    kind: "swap",
    icon: "🔄",
    title: "Swap",
    short: "Swap",
    desc: "Trade places with the player furthest ahead of you.",
    fill: "#ddd6fe",
    stroke: "#7c3aed",
    good: true,
  },
  skip: {
    kind: "skip",
    icon: "💤",
    title: "Sleepy Square",
    short: "Lose turn",
    desc: "You miss your next turn.",
    fill: "#fecaca",
    stroke: "#dc2626",
    good: false,
  },
};

export const SPECIALS: Record<number, SpecialKind> = {
  8: "double",
  12: "shield",
  18: "bonus",
  29: "skip",
  33: "shield",
  35: "swap",
  40: "bonus",
  46: "double",
  55: "skip",
  58: "shield",
  65: "swap",
  69: "double",
  74: "bonus",
  77: "shield",
  81: "skip",
  83: "double",
  90: "bonus",
};

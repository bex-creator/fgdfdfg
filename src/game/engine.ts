import { JUMPS } from "./board";

export const MAX_PLAYERS = 6;
export const ROLL_MS = 800;
export const STEP_MS = 260;
export const SLIDE_MS = 900;

export const COLORS = [
  { name: "Red", main: "#ef4444", light: "#fca5a5", dark: "#991b1b" },
  { name: "Blue", main: "#3b82f6", light: "#93c5fd", dark: "#1e40af" },
  { name: "Green", main: "#22c55e", light: "#86efac", dark: "#166534" },
  { name: "Amber", main: "#f59e0b", light: "#fcd34d", dark: "#92400e" },
  { name: "Purple", main: "#a855f7", light: "#d8b4fe", dark: "#6b21a8" },
  { name: "Pink", main: "#ec4899", light: "#f9a8d4", dark: "#9d174d" },
];

export type Phase = "lobby" | "playing" | "finished";

export interface Player {
  id: string;
  name: string;
  color: number;
  /** who controls this player: 'host' (host device), a peer id (remote guest) or 'bot' */
  owner: string;
  bot: boolean;
  connected: boolean;
}

export interface MoveEvent {
  seq: number;
  playerId: string;
  dice: number;
  from: number;
  landed: number;
  to: number;
  kind: "snake" | "ladder" | null;
  blocked: boolean;
  extra: boolean;
  won: boolean;
}

export interface LogEntry {
  seq: number;
  playerId: string;
  text: string;
}

export interface GameState {
  phase: Phase;
  players: Player[];
  positions: Record<string, number>;
  turn: number;
  last: MoveEvent | null;
  winnerId: string | null;
  seq: number;
  log: LogEntry[];
  rules: { extraTurn: boolean };
}

export function firstFreeColor(players: Player[]) {
  for (let i = 0; i < COLORS.length; i++) {
    if (!players.some((p) => p.color === i)) return i;
  }
  return 0;
}

export function cleanName(name: string, fallback = "Player") {
  const n = (name ?? "").toString().replace(/\s+/g, " ").trim().slice(0, 14);
  return n || fallback;
}

export function createLobby(players: Player[]): GameState {
  return {
    phase: "lobby",
    players,
    positions: {},
    turn: 0,
    last: null,
    winnerId: null,
    seq: 0,
    log: [],
    rules: { extraTurn: true },
  };
}

export function addPlayer(s: GameState, p: Omit<Player, "color" | "connected">): GameState {
  if (s.players.length >= MAX_PLAYERS) return s;
  const player: Player = { ...p, color: firstFreeColor(s.players), connected: true };
  return { ...s, players: [...s.players, player] };
}

export function removePlayer(s: GameState, id: string): GameState {
  return { ...s, players: s.players.filter((p) => p.id !== id) };
}

export function renamePlayer(s: GameState, id: string, name: string): GameState {
  return {
    ...s,
    players: s.players.map((p) => (p.id === id ? { ...p, name: name.slice(0, 14) } : p)),
  };
}

export function startGame(s: GameState): GameState {
  const players = s.players.filter((p) => p.connected).map((p) => ({ ...p, name: cleanName(p.name) }));
  const positions: Record<string, number> = {};
  players.forEach((p) => (positions[p.id] = 0));
  return {
    ...s,
    phase: "playing",
    players,
    positions,
    turn: 0,
    last: null,
    winnerId: null,
    seq: s.seq + 1,
    log: [],
  };
}

export function toLobby(s: GameState): GameState {
  return {
    ...s,
    phase: "lobby",
    players: s.players.filter((p) => p.connected),
    positions: {},
    turn: 0,
    last: null,
    winnerId: null,
    seq: s.seq + 1,
    log: [],
  };
}

function nextConnected(players: Player[], from: number) {
  const n = players.length;
  for (let i = 1; i <= n; i++) {
    const idx = (from + i) % n;
    if (players[idx].connected) return idx;
  }
  return from;
}

export function applyRoll(s: GameState, dice: number): GameState {
  const player = s.players[s.turn];
  const from = s.positions[player.id] ?? 0;
  let landed = from + dice;
  let blocked = false;
  if (landed > 100) {
    landed = from;
    blocked = true;
  }
  let to = landed;
  let kind: MoveEvent["kind"] = null;
  if (!blocked && JUMPS[landed]) {
    to = JUMPS[landed];
    kind = to > landed ? "ladder" : "snake";
  }
  const won = to === 100;
  const extra = !won && dice === 6 && s.rules.extraTurn;
  const seq = s.seq + 1;

  let text = `rolled a ${dice}`;
  if (blocked) text += ` — needs an exact roll to reach 100`;
  else text += ` → ${landed}`;
  if (kind === "ladder") text += ` 🪜 climbed up to ${to}`;
  if (kind === "snake") text += ` 🐍 slid down to ${to}`;
  if (won) text += ` 🏆 reached 100!`;
  if (extra) text += ` 🎲 bonus roll`;

  const event: MoveEvent = { seq, playerId: player.id, dice, from, landed, to, kind, blocked, extra, won };
  const log = [...s.log, { seq, playerId: player.id, text }].slice(-30);

  return {
    ...s,
    seq,
    positions: { ...s.positions, [player.id]: to },
    last: event,
    log,
    phase: won ? "finished" : "playing",
    winnerId: won ? player.id : null,
    turn: won || extra ? s.turn : nextConnected(s.players, s.turn),
  };
}

/** A player dropped out. In lobby they're removed, mid-game they're marked disconnected. */
export function playerLeft(s: GameState, id: string): GameState {
  if (s.phase === "lobby") return removePlayer(s, id);
  const players = s.players.map((p) => (p.id === id ? { ...p, connected: false } : p));
  let next: GameState = { ...s, players };
  if (s.phase === "playing") {
    const alive = players.filter((p) => p.connected);
    if (alive.length <= 1) {
      next = { ...next, phase: "finished", winnerId: alive[0]?.id ?? null, seq: s.seq + 1 };
    } else if (s.players[s.turn]?.id === id) {
      next = { ...next, turn: nextConnected(players, s.turn) };
    }
  }
  return next;
}

export function moveDuration(ev: MoveEvent) {
  const steps = Math.max(0, ev.landed - ev.from);
  return (
    ROLL_MS + steps * STEP_MS + (ev.blocked ? 500 : 0) + (ev.kind ? 300 + SLIDE_MS : 150)
  );
}

import { JUMPS, SPECIALS, type SpecialKind } from "./board";

export const MAX_PLAYERS = 6;
export const ROLL_MS = 800;
export const STEP_MS = 260;
export const SLIDE_MS = 900;
export const FX_MS = 900;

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

export interface SwapInfo {
  withId: string;
  myTo: number;
  theirTo: number;
}

export interface MoveEvent {
  seq: number;
  playerId: string;
  /** the number shown on the dice */
  dice: number;
  /** squares actually moved (dice, or dice x2 with Double Move) */
  move: number;
  from: number;
  /** square reached after walking (and bouncing back from 100) */
  landed: number;
  /** final square after snakes / ladders / triple six / specials */
  to: number;
  /** every square stepped on, in order (can pass 100 and come back) */
  path: number[];
  kind: "snake" | "ladder" | null;
  bounced: boolean;
  doubled: boolean;
  tripleSix: boolean;
  shieldUsed: "snake" | "triple" | null;
  special: SpecialKind | null;
  swap: SwapInfo | null;
  extra: boolean;
  won: boolean;
}

export interface Abilities {
  shield: boolean;
  double: boolean;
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
  /** stored power-ups per player */
  abilities: Record<string, Abilities>;
  /** players that will miss their next turn */
  skip: Record<string, boolean>;
  /** consecutive sixes rolled per player */
  sixes: Record<string, number>;
}

export const NO_ABILITIES: Abilities = { shield: false, double: false };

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
    abilities: {},
    skip: {},
    sixes: {},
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
    abilities: {},
    skip: {},
    sixes: {},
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
    abilities: {},
    skip: {},
    sixes: {},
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

/** Next connected player, skipping anyone who has a "lose a turn" penalty pending. */
function advanceTurn(s: GameState, skip: Record<string, boolean>) {
  const skipped: string[] = [];
  const nextSkip = { ...skip };
  let turn = nextConnected(s.players, s.turn);
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[turn];
    if (nextSkip[p.id]) {
      delete nextSkip[p.id];
      skipped.push(p.name);
      turn = nextConnected(s.players, turn);
    } else break;
  }
  return { turn, skip: nextSkip, skipped };
}

export function applyRoll(s: GameState, dice: number): GameState {
  const player = s.players[s.turn];
  const from = s.positions[player.id] ?? 0;
  const abil: Abilities = { ...NO_ABILITIES, ...(s.abilities[player.id] ?? {}) };
  const positions = { ...s.positions };
  const abilities = { ...s.abilities };
  let skip = { ...s.skip };
  const sixes = { ...s.sixes };

  // ---- consecutive sixes ----
  const sixCount = dice === 6 ? (sixes[player.id] ?? 0) + 1 : 0;
  sixes[player.id] = sixCount;
  let tripleSix = false;
  let shieldUsed: MoveEvent["shieldUsed"] = null;
  if (sixCount >= 3) {
    sixes[player.id] = 0;
    if (abil.shield) {
      abil.shield = false;
      shieldUsed = "triple";
    } else {
      tripleSix = true;
    }
  }

  let move = dice;
  let doubled = false;
  let landed = from;
  let to = from;
  const path: number[] = [];
  let bounced = false;
  let kind: MoveEvent["kind"] = null;
  let special: SpecialKind | null = null;
  let swap: SwapInfo | null = null;
  let bonus = false;
  let text = `rolled a ${dice}`;

  if (tripleSix) {
    to = 0;
    landed = 0;
    move = 0;
    text += ` — three 6s in a row! 💥 Back to the start`;
  } else {
    if (abil.double) {
      doubled = true;
      abil.double = false;
      move = dice * 2;
    }
    // walk forward, bouncing back from 100 if we overshoot
    let pos = from;
    let dir = 1;
    for (let i = 0; i < move; i++) {
      if (pos === 100) dir = -1;
      pos += dir;
      path.push(pos);
    }
    bounced = from + move > 100;
    landed = path.length ? path[path.length - 1] : from;
    to = landed;

    if (doubled) text += ` ⚡ ×2 = ${move}`;
    text += ` → ${bounced ? `bounced back from 100 to ${landed}` : landed}`;

    if (JUMPS[landed]) {
      const dest = JUMPS[landed];
      if (dest > landed) {
        kind = "ladder";
        to = dest;
        text += ` 🪜 climbed up to ${to}`;
      } else if (abil.shield) {
        abil.shield = false;
        shieldUsed = "snake";
        text += ` 🛡️ shield blocked the snake!`;
      } else {
        kind = "snake";
        to = dest;
        text += ` 🐍 slid down to ${to}`;
      }
    }
    if (shieldUsed === "triple") text += ` 🛡️ shield cancelled the triple-six penalty`;

    const won = to === 100;
    const sp = !won && !kind ? SPECIALS[to] : undefined;
    if (sp) {
      special = sp;
      if (sp === "shield") {
        abil.shield = true;
        text += ` 🛡️ got a Shield`;
      } else if (sp === "double") {
        abil.double = true;
        text += ` ⚡ got Double Move for the next roll`;
      } else if (sp === "bonus") {
        bonus = true;
        text += ` ⭐ bonus roll`;
      } else if (sp === "skip") {
        skip[player.id] = true;
        text += ` 💤 will miss the next turn`;
      } else if (sp === "swap") {
        let leader: Player | null = null;
        for (const o of s.players) {
          if (o.id === player.id || !o.connected) continue;
          const op = positions[o.id] ?? 0;
          if (op > to && (!leader || op > (positions[leader.id] ?? 0))) leader = o;
        }
        if (leader) {
          const theirs = positions[leader.id];
          swap = { withId: leader.id, myTo: theirs, theirTo: to };
          text += ` 🔄 swapped places with ${leader.name}`;
        } else {
          text += ` 🔄 swap — nobody ahead to swap with`;
        }
      }
    }
  }

  const won = to === 100;
  abilities[player.id] = abil;
  positions[player.id] = to;
  if (swap) {
    positions[player.id] = swap.myTo;
    positions[swap.withId] = swap.theirTo;
  }
  if (won) text += ` 🏆 reached 100!`;

  const sixBonus = dice === 6 && s.rules.extraTurn && !tripleSix && shieldUsed !== "triple";
  const rollAgain = !won && !skip[player.id] && (sixBonus || bonus);
  if (rollAgain && sixBonus && !bonus) text += ` 🎲 bonus roll`;

  let turn = s.turn;
  if (!won && !rollAgain) {
    const adv = advanceTurn(s, skip);
    turn = adv.turn;
    skip = adv.skip;
    if (adv.skipped.length) text += ` · ${adv.skipped.join(", ")} sleeps through a turn 💤`;
  }

  const seq = s.seq + 1;
  const event: MoveEvent = {
    seq,
    playerId: player.id,
    dice,
    move,
    from,
    landed,
    to,
    path,
    kind,
    bounced,
    doubled,
    tripleSix,
    shieldUsed,
    special,
    swap,
    extra: rollAgain,
    won,
  };
  const log = [...s.log, { seq, playerId: player.id, text }].slice(-30);

  return {
    ...s,
    seq,
    positions,
    abilities,
    skip,
    sixes,
    last: event,
    log,
    phase: won ? "finished" : "playing",
    winnerId: won ? player.id : null,
    turn,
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
  let t = ROLL_MS + ev.path.length * STEP_MS + 150;
  if (ev.doubled) t += FX_MS;
  if (ev.bounced) t += 600;
  if (ev.tripleSix) t += FX_MS + SLIDE_MS;
  if (ev.shieldUsed) t += FX_MS;
  if (ev.kind) t += 300 + SLIDE_MS;
  if (ev.special) t += FX_MS + (ev.swap ? SLIDE_MS : 0);
  return t;
}

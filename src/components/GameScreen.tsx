import { useEffect, useRef, useState } from "react";
import type { Session } from "../game/useSession";
import type { GameState } from "../game/engine";
import { COLORS, NO_ABILITIES } from "../game/engine";
import { SPECIAL_INFO } from "../game/board";
import { useMoveAnimation } from "../game/useMoveAnimation";
import { sfx } from "../game/sound";
import Board, { Token } from "./Board";
import Dice from "./Dice";
import Confetti from "./Confetti";
import { cn } from "../utils/cn";

export default function GameScreen({ session, state }: { session: Session; state: GameState }) {
  const { mode, myOwner, roomCode } = session;
  const anim = useMoveAnimation(state);
  const [waiting, setWaiting] = useState(false);
  const [muted, setMuted] = useState(sfx.isMuted());
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [showGuide, setShowGuide] = useState(false);
  const online = mode === "host" || mode === "guest";
  const isHost = mode === "host" || mode === "offline";

  const current = state.players[state.turn];
  const turnPlayer = anim.stage !== "idle" && anim.mover ? state.players.find((p) => p.id === anim.mover) ?? current : current;
  const mine = !!current && current.owner === myOwner && !current.bot;
  const playing = state.phase === "playing";
  const busy = !anim.settled || waiting;
  const canRoll = playing && mine && !busy;

  // stop the "waiting" shake once the host's response is animating
  useEffect(() => {
    if (anim.stage !== "idle") setWaiting(false);
  }, [anim.stage]);

  const rollRef = useRef<() => void>(() => {});
  rollRef.current = () => {
    if (!canRoll) return;
    sfx.click();
    if (mode === "guest") {
      setWaiting(true);
      setTimeout(() => setWaiting(false), 2500);
    }
    session.requestRoll();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.code === "Space" || e.code === "Enter") && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLInputElement)) {
        e.preventDefault();
        rollRef.current();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const winner = state.winnerId ? state.players.find((p) => p.id === state.winnerId) : null;
  const showWinner = state.phase === "finished" && anim.settled && !!winner;

  const log = state.log.filter((l) => l.seq <= anim.doneSeq).slice(-6).reverse();

  let banner: string;
  if (!playing) banner = "Game over";
  else if (mine && online) banner = "Your turn!";
  else if (current?.bot) banner = `${current.name} is thinking…`;
  else banner = `${turnPlayer?.name ?? ""}'s turn`;
  if (playing && mine && !online && state.players.filter((p) => !p.bot).length > 1) banner = `${current.name}, your turn!`;

  return (
    <div className="app-bg">
      <div className="game-layout">
        {/* top bar */}
        <div className="game-top flex items-center gap-2">
          <button
            onClick={() => setConfirmLeave(true)}
            className="rounded-xl border border-white/20 px-3 py-2 text-sm text-indigo-100 hover:bg-white/10"
            aria-label="Leave game"
          >
            ✕ Leave
          </button>
          <div className="flex-1 truncate text-center text-sm font-bold text-amber-200">
            {online ? (
              <>
                Room <span className="font-mono tracking-widest text-white">{roomCode}</span>
              </>
            ) : (
              "Snakes & Ladders"
            )}
          </div>
          <button
            onClick={() => {
              sfx.setMuted(!muted);
              setMuted(!muted);
            }}
            className="rounded-xl border border-white/20 px-3 py-2 text-sm hover:bg-white/10"
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? "🔇" : "🔊"}
          </button>
        </div>

        {/* board */}
        <div className="board-wrap">
          <Board
            players={state.players}
            display={anim.display}
            turnId={playing ? turnPlayer?.id ?? null : null}
            slidingIds={anim.slideIds}
          >
            {anim.diceVisible && (
              <div key={anim.rollId} className="dice-overlay">
                <Dice value={anim.dice} rollId={anim.rollId} />
              </div>
            )}
            {anim.fx && (
              <div key={anim.fx.id} className="fx-banner">
                <div
                  className={cn(
                    "flex items-center gap-3 rounded-2xl border-2 px-4 py-2.5 text-left shadow-2xl backdrop-blur",
                    anim.fx.tone === "good" && "border-emerald-300 bg-emerald-950/90",
                    anim.fx.tone === "bad" && "border-rose-300 bg-rose-950/90",
                    anim.fx.tone === "info" && "border-sky-300 bg-sky-950/90"
                  )}
                >
                  <span className="text-3xl leading-none">{anim.fx.icon}</span>
                  <div>
                    <p className="text-sm font-black leading-tight text-white sm:text-base">{anim.fx.title}</p>
                    {anim.fx.text && <p className="text-xs leading-snug text-white/80 sm:text-sm">{anim.fx.text}</p>}
                  </div>
                </div>
              </div>
            )}
          </Board>
        </div>

        {/* panel */}
        <div className="game-panel space-y-3">
          <div className="glass flex items-center gap-3 rounded-2xl p-3">
            <div className="relative shrink-0">
              <Dice value={anim.dice} rollId={anim.rollId} shaking={waiting} className="w-24 sm:w-28" />
              {anim.dice && anim.stage !== "rolling" && (
                <span className="absolute -right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-amber-300 text-sm font-black text-slate-900 shadow-lg">
                  {anim.dice}
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="mb-2 flex items-center gap-2">
                {turnPlayer && (
                  <div className="shrink-0 text-xl">
                    <Token player={turnPlayer} size="1.6rem" />
                  </div>
                )}
                <p className="truncate text-base font-extrabold sm:text-lg">{banner}</p>
              </div>
              <button
                onClick={() => rollRef.current()}
                disabled={!canRoll}
                className={cn(
                  "w-full rounded-xl px-4 py-3 text-base font-black transition active:scale-[0.97]",
                  canRoll
                    ? "pulse-glow bg-gradient-to-r from-amber-300 to-orange-400 text-slate-900 hover:brightness-110"
                    : "bg-white/10 text-white/50"
                )}
              >
                {canRoll
                  ? "🎲 Roll dice"
                  : !playing
                    ? "Game finished"
                    : busy
                      ? "Rolling…"
                      : current?.bot
                        ? "Bot's turn"
                        : `Waiting for ${current?.name ?? "player"}…`}
              </button>
            </div>
          </div>

          <ul className="glass divide-y divide-white/10 rounded-2xl">
            {state.players.map((p) => {
              const pos = anim.display[p.id] ?? 0;
              const isTurn = playing && turnPlayer?.id === p.id;
              const ab = { ...NO_ABILITIES, ...(state.abilities?.[p.id] ?? {}) };
              return (
                <li key={p.id} className={cn("flex items-center gap-3 px-3 py-2", isTurn && "bg-white/10")}>
                  <div className="text-xl">
                    <Token player={p} size="1.9rem" active={isTurn} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold">
                      {p.name}
                      {p.owner === myOwner && online && !p.bot && <span className="ml-1 text-xs font-semibold text-emerald-300">(you)</span>}
                      {p.bot && <span className="ml-1 text-xs font-semibold text-indigo-300">bot</span>}
                      {!p.connected && <span className="ml-1 text-xs font-semibold text-red-300">left</span>}
                    </p>
                    <div className="mt-0.5 flex flex-wrap gap-1 empty:hidden">
                      {ab.shield && <Chip icon="🛡️" label="Shield" tone="good" />}
                      {ab.double && <Chip icon="⚡" label="×2 next roll" tone="good" />}
                      {state.skip[p.id] && <Chip icon="💤" label="Misses a turn" tone="bad" />}
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{ width: `${pos}%`, background: COLORS[p.color].main }}
                      />
                    </div>
                  </div>
                  <div className="w-12 text-right text-sm font-black tabular-nums">{pos === 0 ? "—" : pos}</div>
                </li>
              );
            })}
          </ul>

          <div className="glass rounded-2xl p-3">
            <button
              onClick={() => setShowGuide((v) => !v)}
              className="flex w-full items-center justify-between text-xs font-bold uppercase tracking-wider text-indigo-300"
            >
              <span>✨ Special squares &amp; rules</span>
              <span>{showGuide ? "▲" : "▼"}</span>
            </button>
            {showGuide && (
              <ul className="mt-2 space-y-1.5">
                {Object.values(SPECIAL_INFO).map((info) => (
                  <li key={info.kind} className="flex items-start gap-2 text-sm">
                    <span
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-base"
                      style={{ background: info.fill, borderColor: info.stroke }}
                    >
                      {info.icon}
                    </span>
                    <span className="leading-snug">
                      <b>{info.title}</b> <span className="text-indigo-200">— {info.desc}</span>
                    </span>
                  </li>
                ))}
                <li className="flex items-start gap-2 text-sm">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/30 bg-white/10 text-base">🎲</span>
                  <span className="leading-snug text-indigo-200">
                    <b className="text-white">Three 6s in a row</b> sends you back to the start (a Shield cancels it).
                  </span>
                </li>
                <li className="flex items-start gap-2 text-sm">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/30 bg-white/10 text-base">↩️</span>
                  <span className="leading-snug text-indigo-200">
                    <b className="text-white">Overshoot 100</b> and you bounce back the extra squares.
                  </span>
                </li>
              </ul>
            )}
          </div>

          <div className="glass rounded-2xl p-3">
            <h3 className="mb-1 text-xs font-bold uppercase tracking-wider text-indigo-300">Activity</h3>
            {log.length === 0 ? (
              <p className="text-sm text-indigo-200">Game started — roll the dice!</p>
            ) : (
              <ul className="space-y-1">
                {log.map((l, i) => {
                  const p = state.players.find((x) => x.id === l.playerId);
                  return (
                    <li key={l.seq} className={cn("text-sm leading-snug", i === 0 ? "text-white" : "text-indigo-200/80")}>
                      <b style={{ color: p ? COLORS[p.color].light : undefined }}>{p?.name ?? "Player"}</b> {l.text}
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>

      {confirmLeave && (
        <Modal>
          <h2 className="text-xl font-black">Leave this game?</h2>
          <p className="mt-1 text-sm text-indigo-200">
            {mode === "host" ? "You're the host — the game will end for everyone." : "Your progress will be lost."}
          </p>
          <div className="mt-5 flex gap-3">
            <button onClick={() => setConfirmLeave(false)} className="flex-1 rounded-xl bg-white/15 py-3 font-bold hover:bg-white/25">
              Stay
            </button>
            <button onClick={() => session.leave()} className="flex-1 rounded-xl bg-red-500 py-3 font-bold hover:brightness-110">
              Leave
            </button>
          </div>
        </Modal>
      )}

      {showWinner && winner && (
        <Modal confetti>
          <div className="text-6xl float-y">🏆</div>
          <h2 className="mt-2 text-3xl font-black text-amber-200">
            {winner.owner === myOwner && !winner.bot && online ? "You win!" : `${winner.name} wins!`}
          </h2>
          <div className="my-3 flex justify-center text-3xl">
            <Token player={winner} size="3.2rem" />
          </div>
          <p className="text-sm text-indigo-200">
            {(state.positions[winner.id] ?? 0) >= 100 ? "Reached square 100 first." : "Everyone else left the game."}
          </p>
          <div className="mt-5 flex flex-col gap-2">
            {isHost ? (
              <>
                <button
                  onClick={() => session.rematch()}
                  className="rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 py-3 font-black text-slate-900 hover:brightness-110"
                >
                  🔁 Play again
                </button>
                <button onClick={() => session.backToLobby()} className="rounded-xl bg-white/15 py-3 font-bold hover:bg-white/25">
                  Back to lobby
                </button>
              </>
            ) : (
              <p className="rounded-xl bg-white/10 py-3 text-sm">Waiting for the host to start another round…</p>
            )}
            <button onClick={() => session.leave()} className="rounded-xl py-2 text-sm text-indigo-200 hover:text-white">
              Leave game
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function Chip({ icon, label, tone }: { icon: string; label: string; tone: "good" | "bad" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[0.65rem] font-bold leading-none",
        tone === "good" ? "bg-emerald-400/25 text-emerald-200" : "bg-rose-400/25 text-rose-200"
      )}
    >
      {icon} {label}
    </span>
  );
}

function Modal({ children, confetti }: { children: React.ReactNode; confetti?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      {confetti && <Confetti />}
      <div className="pop-in relative w-full max-w-sm rounded-3xl border border-white/20 bg-indigo-950/95 p-6 text-center shadow-2xl">
        {children}
      </div>
    </div>
  );
}

import { useState } from "react";
import type { Session } from "../game/useSession";
import { COLORS, MAX_PLAYERS } from "../game/engine";
import { Token } from "./Board";
import { sfx } from "../game/sound";
import { cn } from "../utils/cn";

function useCopy() {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        /* ignore */
      }
      ta.remove();
    }
    setCopied(key);
    setTimeout(() => setCopied(null), 1600);
  };
  return { copied, copy };
}

export default function Lobby({ session }: { session: Session }) {
  const { state, mode, roomCode, myOwner } = session;
  const { copied, copy } = useCopy();
  if (!state) return null;

  const isHost = mode === "host" || mode === "offline";
  const online = mode === "host" || mode === "guest";
  const link = `${window.location.origin}${window.location.pathname}?room=${roomCode}`;
  const canStart = state.players.length >= 2;
  const full = state.players.length >= MAX_PLAYERS;

  const share = async () => {
    const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
    if (nav.share) {
      try {
        await nav.share({ title: "Snakes & Ladders", text: `Join my Snakes & Ladders game! Code: ${roomCode}`, url: link });
        return;
      } catch {
        /* cancelled -> fall back to copy */
      }
    }
    copy(link, "link");
  };

  return (
    <div className="app-bg flex items-start justify-center px-3 py-4 sm:items-center sm:px-4 sm:py-8">
      <div className="pop-in w-full max-w-lg">
        <div className="mb-4 flex items-center justify-between">
          <button
            onClick={() => {
              sfx.click();
              session.leave();
            }}
            className="rounded-xl border border-white/20 px-3 py-2 text-sm text-indigo-100 hover:bg-white/10"
          >
            ← Leave
          </button>
          <h1 className="text-lg font-extrabold text-amber-200 sm:text-xl">🐍 Game Lobby 🪜</h1>
          <div className="w-[4.5rem]" />
        </div>

        {online && (
          <div className="glass mb-4 rounded-3xl p-4 text-center sm:p-5">
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-200">Room code</p>
            <button
              onClick={() => copy(roomCode, "code")}
              className="my-1 font-mono text-4xl font-black tracking-[0.25em] text-white transition hover:text-amber-200 sm:text-5xl"
              title="Copy code"
            >
              {roomCode}
            </button>
            {isHost ? (
              <>
                <p className="mb-3 text-sm text-indigo-200">Friends can join with this code or the invite link.</p>
                <div className="flex flex-wrap justify-center gap-2">
                  <button
                    onClick={() => copy(roomCode, "code")}
                    className="rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold hover:bg-white/25"
                  >
                    {copied === "code" ? "✅ Copied!" : "📋 Copy code"}
                  </button>
                  <button
                    onClick={share}
                    className="rounded-xl bg-amber-400 px-4 py-2 text-sm font-bold text-slate-900 hover:brightness-110"
                  >
                    {copied === "link" ? "✅ Link copied!" : "🔗 Invite link"}
                  </button>
                </div>
              </>
            ) : (
              <p className="text-sm text-emerald-300">✅ Connected to the host</p>
            )}
          </div>
        )}

        <div className="glass rounded-3xl p-4 sm:p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">
              Players <span className="text-indigo-300">({state.players.length}/{MAX_PLAYERS})</span>
            </h2>
            {mode === "offline" && <span className="text-xs text-indigo-300">Pass &amp; play</span>}
          </div>

          <ul className="space-y-2">
            {state.players.map((p) => {
              const editable = isHost && p.owner !== "bot" ? p.owner === "host" : isHost && p.bot;
              const removable = isHost && p.id !== "host" && p.id !== "p1";
              const c = COLORS[p.color];
              return (
                <li key={p.id} className="flex items-center gap-3 rounded-2xl bg-white/10 p-2 pr-3">
                  <div className="text-2xl">
                    <Token player={p} size="2.5rem" />
                  </div>
                  {editable ? (
                    <input
                      value={p.name}
                      maxLength={14}
                      onChange={(e) => session.rename(p.id, e.target.value)}
                      aria-label={`Name for ${c.name} player`}
                      className="min-w-0 flex-1 rounded-lg border border-transparent bg-transparent px-2 py-1 font-semibold outline-none hover:border-white/20 focus:border-amber-300 focus:bg-white/10"
                    />
                  ) : (
                    <span className="min-w-0 flex-1 truncate px-2 font-semibold">{p.name}</span>
                  )}
                  <div className="flex items-center gap-1 text-[10px] font-bold uppercase">
                    {p.id === "host" && online && <span className="rounded-full bg-amber-400 px-2 py-0.5 text-slate-900">Host</span>}
                    {p.owner === myOwner && online && p.id !== "host" && (
                      <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-slate-900">You</span>
                    )}
                    {p.id === "host" && mode === "host" && <span className="rounded-full bg-emerald-400 px-2 py-0.5 text-slate-900">You</span>}
                    {p.bot && <span className="rounded-full bg-white/20 px-2 py-0.5">Bot</span>}
                  </div>
                  {removable && (
                    <button
                      onClick={() => {
                        sfx.click();
                        session.kick(p.id);
                      }}
                      className="rounded-lg px-2 py-1 text-red-300 hover:bg-red-500/20"
                      aria-label={`Remove ${p.name}`}
                    >
                      ✕
                    </button>
                  )}
                </li>
              );
            })}
          </ul>

          {isHost && (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                onClick={() => session.addBot()}
                disabled={full}
                className="flex-1 rounded-xl border border-dashed border-white/30 px-3 py-2 text-sm font-semibold text-indigo-100 hover:bg-white/10 disabled:opacity-40"
              >
                🤖 Add bot
              </button>
              {mode === "offline" && (
                <button
                  onClick={() => session.addLocal()}
                  disabled={full}
                  className="flex-1 rounded-xl border border-dashed border-white/30 px-3 py-2 text-sm font-semibold text-indigo-100 hover:bg-white/10 disabled:opacity-40"
                >
                  👤 Add player
                </button>
              )}
            </div>
          )}

          {online && mode === "host" && state.players.length < 2 && (
            <p className="mt-3 flex items-center gap-2 text-sm text-indigo-200">
              <span className="h-2 w-2 animate-pulse rounded-full bg-amber-300" /> Waiting for players to join…
            </p>
          )}
        </div>

        <div className="glass mt-4 rounded-3xl p-4 sm:p-5">
          <h2 className="mb-2 font-bold">Rules</h2>
          <label className={cn("flex items-center justify-between gap-3 rounded-xl bg-white/10 px-3 py-2", isHost ? "cursor-pointer" : "opacity-80")}>
            <span className="text-sm">
              🎲 Roll a 6, get a bonus turn
            </span>
            <input
              type="checkbox"
              checked={state.rules.extraTurn}
              disabled={!isHost}
              onChange={(e) => session.setExtraTurn(e.target.checked)}
              className="h-5 w-5 accent-amber-400"
            />
          </label>
          <p className="mt-2 text-xs text-indigo-300">Land on a ladder to climb, a snake to slide. Overshoot 100 and you bounce back. Three 6s in a row sends you to the start! Special squares give shields, double moves, bonus rolls, swaps — or a lost turn.</p>
        </div>

        <div className="mt-4">
          {isHost ? (
            <button
              onClick={() => {
                sfx.click();
                session.start();
              }}
              disabled={!canStart}
              className="w-full rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-400 py-4 text-lg font-black text-slate-900 shadow-lg transition active:scale-[0.98] enabled:hover:brightness-110 disabled:opacity-40"
            >
              {canStart ? "🚀 Start game" : "Need at least 2 players"}
            </button>
          ) : (
            <div className="glass flex items-center justify-center gap-3 rounded-2xl py-4 text-indigo-100">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-white/20 border-t-amber-300" />
              Waiting for the host to start…
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

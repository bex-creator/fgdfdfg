import { useState } from "react";
import type { Session } from "../game/useSession";
import { sfx } from "../game/sound";
import { cn } from "../utils/cn";

type View = "main" | "online";

function initialRoom() {
  try {
    return (new URLSearchParams(window.location.search).get("room") ?? "").toUpperCase().slice(0, 8);
  } catch {
    return "";
  }
}

export default function Home({ session }: { session: Session }) {
  const { connecting, error, setError } = session;
  const roomParam = initialRoom();
  const [view, setView] = useState<View>(roomParam ? "online" : "main");
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem("snl-name") ?? "";
    } catch {
      return "";
    }
  });
  const [code, setCode] = useState(roomParam);

  const finalName = name.trim() || "Player";
  const saveName = () => {
    try {
      localStorage.setItem("snl-name", name.trim());
    } catch {
      /* ignore */
    }
  };

  const go = (fn: () => void) => {
    sfx.click();
    saveName();
    setError(null);
    fn();
  };

  return (
    <div className="app-bg flex items-center justify-center px-4 py-6">
      <div className="pop-in w-full max-w-md">
        <div className="mb-6 text-center">
          <div className="float-y mb-2 text-5xl sm:text-6xl">🐍🎲🪜</div>
          <h1 className="title-shimmer text-4xl font-black tracking-tight drop-shadow sm:text-5xl">
            Snakes &amp; Ladders
          </h1>
          <p className="mt-2 text-sm text-indigo-200 sm:text-base">Race to 100 — power-ups, shields & swaps, with friends anywhere.</p>
        </div>

        <div className="glass rounded-3xl p-5 shadow-2xl sm:p-6">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-indigo-200" htmlFor="name">
            Your name
          </label>
          <input
            id="name"
            value={name}
            maxLength={14}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your name"
            className="mb-5 w-full rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-lg font-semibold text-white placeholder-white/40 outline-none focus:border-amber-300 focus:ring-2 focus:ring-amber-300/40"
          />

          {error && (
            <div className="mb-4 flex items-start gap-2 rounded-xl border border-red-400/40 bg-red-500/15 px-3 py-2 text-sm text-red-100" role="alert">
              <span>⚠️</span>
              <span className="flex-1">{error}</span>
              <button onClick={() => setError(null)} className="text-red-200 hover:text-white" aria-label="Dismiss">
                ✕
              </button>
            </div>
          )}

          {connecting ? (
            <div className="flex flex-col items-center gap-4 py-6">
              <div className="h-10 w-10 animate-spin rounded-full border-4 border-white/20 border-t-amber-300" />
              <p className="text-indigo-100">Connecting…</p>
              <button
                onClick={() => session.cancelConnect()}
                className="rounded-xl border border-white/20 px-4 py-2 text-sm text-indigo-100 hover:bg-white/10"
              >
                Cancel
              </button>
            </div>
          ) : view === "main" ? (
            <div className="space-y-3">
              <BigButton
                emoji="🌍"
                title="Play Online"
                sub="Create or join a room with a code"
                primary
                onClick={() => {
                  sfx.click();
                  setView("online");
                }}
              />
              <BigButton
                emoji="🤖"
                title="Vs Computer"
                sub="Practice against a bot"
                onClick={() => go(() => session.startOffline("bot", finalName))}
              />
              <BigButton
                emoji="👥"
                title="Pass & Play"
                sub="Share one device with friends"
                onClick={() => go(() => session.startOffline("local", finalName))}
              />
            </div>
          ) : (
            <div className="space-y-4">
              <button
                onClick={() => go(() => session.hostOnline(finalName))}
                className="flex w-full items-center gap-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 px-4 py-4 text-left font-bold text-slate-900 shadow-lg transition active:scale-[0.98] hover:brightness-110"
              >
                <span className="text-3xl">🏠</span>
                <span className="flex-1">
                  <span className="block text-lg leading-tight">Create a room</span>
                  <span className="block text-xs font-medium text-slate-800/80">You'll get a code to share</span>
                </span>
              </button>

              <div className="flex items-center gap-3 text-xs uppercase tracking-widest text-indigo-300">
                <div className="h-px flex-1 bg-white/15" />
                or join
                <div className="h-px flex-1 bg-white/15" />
              </div>

              <form
                className="flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  go(() => session.joinOnline(code, finalName));
                }}
              >
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
                  placeholder="ROOM CODE"
                  autoCapitalize="characters"
                  autoComplete="off"
                  spellCheck={false}
                  aria-label="Room code"
                  className="min-w-0 flex-1 rounded-xl border border-white/20 bg-white/10 px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.3em] text-white placeholder-white/30 outline-none focus:border-emerald-300 focus:ring-2 focus:ring-emerald-300/40"
                />
                <button
                  type="submit"
                  disabled={code.length < 4}
                  className={cn(
                    "rounded-xl px-5 py-3 font-bold transition active:scale-95",
                    code.length < 4 ? "bg-white/10 text-white/40" : "bg-emerald-400 text-slate-900 hover:brightness-110"
                  )}
                >
                  Join
                </button>
              </form>

              <button
                onClick={() => {
                  sfx.click();
                  setView("main");
                }}
                className="w-full rounded-xl py-2 text-sm text-indigo-200 hover:text-white"
              >
                ← Back
              </button>
            </div>
          )}
        </div>

        <p className="mt-4 text-center text-xs text-indigo-300/80">
          Online games connect players directly with WebRTC (PeerJS). Roll a 6 for a bonus turn (but three in a row sends you home!) and collect power-ups from special squares.
        </p>
      </div>
    </div>
  );
}

function BigButton({
  emoji,
  title,
  sub,
  onClick,
  primary,
}: {
  emoji: string;
  title: string;
  sub: string;
  onClick: () => void;
  primary?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-4 rounded-2xl px-4 py-4 text-left shadow-lg transition active:scale-[0.98]",
        primary
          ? "bg-gradient-to-r from-amber-400 to-orange-500 text-slate-900 hover:brightness-110"
          : "border border-white/15 bg-white/10 text-white hover:bg-white/20"
      )}
    >
      <span className="text-3xl">{emoji}</span>
      <span className="flex-1">
        <span className="block text-lg font-bold leading-tight">{title}</span>
        <span className={cn("block text-xs", primary ? "text-slate-800/80" : "text-indigo-200")}>{sub}</span>
      </span>
      <span className="text-xl opacity-60">›</span>
    </button>
  );
}

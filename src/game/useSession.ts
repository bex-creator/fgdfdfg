import { useCallback, useEffect, useRef, useState } from "react";
import Peer, { type DataConnection } from "peerjs";
import {
  MAX_PLAYERS,
  addPlayer,
  applyRoll,
  cleanName,
  createLobby,
  moveDuration,
  playerLeft,
  removePlayer,
  renamePlayer,
  startGame,
  toLobby,
  type GameState,
  type Player,
} from "./engine";

export type Mode = "menu" | "offline" | "host" | "guest";

const PREFIX = "snl-arena-";
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PEER_OPTS = {
  debug: 0,
  config: {
    iceServers: [
      { urls: "stun:stun.l.google.com:19302" },
      { urls: "stun:stun1.l.google.com:19302" },
      { urls: "stun:global.stunprotocol.org:3478" },
    ],
  },
};
const BOT_NAMES = ["Ada", "Bolt", "Chip", "Dot", "Echo", "Fizz"];

function genCode() {
  let s = "";
  for (let i = 0; i < 5; i++) s += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return s;
}

interface PeerErr {
  type?: string;
  message?: string;
}

function openPeer(id?: string): Promise<Peer> {
  return new Promise((resolve, reject) => {
    const peer = id ? new Peer(id, PEER_OPTS) : new Peer(PEER_OPTS);
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      peer.destroy();
      reject({ type: "network", message: "timeout" } as PeerErr);
    }, 12000);
    peer.on("open", () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(peer);
    });
    peer.on("error", (e) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      peer.destroy();
      reject(e);
    });
  });
}

function friendlyError(e: unknown): string {
  const err = e as PeerErr;
  switch (err?.type) {
    case "network":
    case "server-error":
    case "socket-error":
    case "socket-closed":
      return "Could not reach the matchmaking server. Check your internet connection and try again.";
    case "peer-unavailable":
      return "Room not found. Check the code and try again.";
    case "browser-incompatible":
      return "This browser doesn't support WebRTC.";
    default:
      return err?.message || "Something went wrong. Please try again.";
  }
}

export function useSession() {
  const [mode, setMode] = useState<Mode>("menu");
  const [state, setState] = useState<GameState | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [roomCode, setRoomCode] = useState("");
  const [myOwner, setMyOwner] = useState("host");

  const stateRef = useRef<GameState | null>(null);
  const modeRef = useRef<Mode>("menu");
  const peerRef = useRef<Peer | null>(null);
  const connsRef = useRef(new Map<string, DataConnection>());
  const hostConnRef = useRef<DataConnection | null>(null);
  const lockUntil = useRef(0);
  const attemptRef = useRef(0);
  const idCounter = useRef(1);

  /* ------------------------------ core helpers ------------------------------ */

  const commit = useCallback((next: GameState) => {
    stateRef.current = next;
    setState(next);
    const msg = { t: "state", state: next };
    connsRef.current.forEach((c) => {
      if (c.open) c.send(msg);
    });
  }, []);

  const teardown = useCallback(() => {
    attemptRef.current++;
    connsRef.current.forEach((c) => {
      try {
        c.close();
      } catch {
        /* ignore */
      }
    });
    connsRef.current.clear();
    try {
      hostConnRef.current?.close();
    } catch {
      /* ignore */
    }
    hostConnRef.current = null;
    try {
      peerRef.current?.destroy();
    } catch {
      /* ignore */
    }
    peerRef.current = null;
    stateRef.current = null;
    modeRef.current = "menu";
    lockUntil.current = 0;
    setState(null);
    setMode("menu");
    setConnecting(false);
    setRoomCode("");
  }, []);

  useEffect(() => () => teardown(), [teardown]);

  /** Host-side: try to roll the dice for the current player on behalf of `owner`. */
  const tryRoll = useCallback(
    (owner: string) => {
      const s = stateRef.current;
      if (!s || s.phase !== "playing") return;
      const cur = s.players[s.turn];
      if (!cur || cur.owner !== owner || !cur.connected) return;
      if (Date.now() < lockUntil.current - 120) return;
      const dice = 1 + Math.floor(Math.random() * 6);
      const next = applyRoll(s, dice);
      if (next.last) lockUntil.current = Date.now() + moveDuration(next.last);
      commit(next);
    },
    [commit]
  );

  /* ------------------------------ host: guests ------------------------------ */

  const onGuestData = useCallback(
    (conn: DataConnection, raw: unknown) => {
      const msg = raw as { t?: string; name?: string };
      const s = stateRef.current;
      if (!s || !msg) return;
      if (msg.t === "join") {
        if (s.players.some((p) => p.id === conn.peer)) return;
        if (s.phase !== "lobby") {
          conn.send({ t: "reject", reason: "That game has already started." });
          setTimeout(() => conn.close(), 400);
          return;
        }
        if (s.players.length >= MAX_PLAYERS) {
          conn.send({ t: "reject", reason: "That room is full." });
          setTimeout(() => conn.close(), 400);
          return;
        }
        connsRef.current.set(conn.peer, conn);
        commit(
          addPlayer(s, {
            id: conn.peer,
            name: cleanName(msg.name ?? ""),
            owner: conn.peer,
            bot: false,
          })
        );
      } else if (msg.t === "roll") {
        tryRoll(conn.peer);
      }
    },
    [commit, tryRoll]
  );

  const onGuestGone = useCallback(
    (peerId: string) => {
      connsRef.current.delete(peerId);
      const s = stateRef.current;
      if (!s || !s.players.some((p) => p.id === peerId)) return;
      commit(playerLeft(s, peerId));
    },
    [commit]
  );

  /* ------------------------------ entry points ------------------------------ */

  const startOffline = useCallback(
    (preset: "local" | "bot", name: string) => {
      teardown();
      setError(null);
      idCounter.current = 1;
      const me: Player = {
        id: "p1",
        name: cleanName(name),
        color: 0,
        owner: "host",
        bot: false,
        connected: true,
      };
      let s = createLobby([me]);
      if (preset === "bot") {
        s = addPlayer(s, { id: "bot1", name: "Bot " + BOT_NAMES[0], owner: "bot", bot: true });
      } else {
        s = addPlayer(s, { id: "p2", name: "Player 2", owner: "host", bot: false });
      }
      idCounter.current = 3;
      modeRef.current = "offline";
      stateRef.current = s;
      setMyOwner("host");
      setState(s);
      setMode("offline");
    },
    [teardown]
  );

  const hostOnline = useCallback(
    async (name: string) => {
      teardown();
      const attempt = attemptRef.current;
      setError(null);
      setConnecting(true);
      try {
        let peer: Peer | null = null;
        let code = "";
        for (let i = 0; i < 6 && !peer; i++) {
          code = genCode();
          try {
            peer = await openPeer(PREFIX + code);
          } catch (e) {
            if ((e as PeerErr).type !== "unavailable-id") throw e;
          }
        }
        if (!peer) throw { message: "Could not allocate a room code. Please try again." };
        if (attempt !== attemptRef.current) {
          peer.destroy();
          return;
        }
        const p = peer;
        peerRef.current = p;
        p.on("connection", (conn) => {
          conn.on("data", (d) => onGuestData(conn, d));
          conn.on("close", () => onGuestGone(conn.peer));
          conn.on("error", () => onGuestGone(conn.peer));
        });
        p.on("disconnected", () => {
          if (!p.destroyed) p.reconnect();
        });
        p.on("error", (e) => console.warn("peer error", e));

        const me: Player = {
          id: "host",
          name: cleanName(name),
          color: 0,
          owner: "host",
          bot: false,
          connected: true,
        };
        const s = createLobby([me]);
        modeRef.current = "host";
        stateRef.current = s;
        setMyOwner("host");
        setRoomCode(code);
        setState(s);
        setMode("host");
        setConnecting(false);
      } catch (e) {
        teardown();
        setError(friendlyError(e));
      }
    },
    [teardown, onGuestData, onGuestGone]
  );

  const joinOnline = useCallback(
    async (rawCode: string, name: string) => {
      teardown();
      const attempt = attemptRef.current;
      setError(null);
      const code = rawCode.trim().toUpperCase();
      if (code.length < 4) {
        setError("Enter the room code your friend shared.");
        return;
      }
      setConnecting(true);
      try {
        const peer = await openPeer();
        if (attempt !== attemptRef.current) {
          peer.destroy();
          return;
        }
        peerRef.current = peer;
        const conn = peer.connect(PREFIX + code, { reliable: true, serialization: "json" });
        hostConnRef.current = conn;

        await new Promise<void>((resolve, reject) => {
          let joined = false;
          const timer = setTimeout(
            () => reject({ message: "Could not connect to that room. Is the code right and the host online?" }),
            15000
          );
          peer.on("error", (e) => {
            if (!joined) {
              clearTimeout(timer);
              reject(e);
            }
          });
          conn.on("open", () => conn.send({ t: "join", name: cleanName(name) }));
          conn.on("data", (raw) => {
            if (attempt !== attemptRef.current) return;
            const msg = raw as { t: string; state?: GameState; reason?: string };
            if (msg.t === "state" && msg.state) {
              stateRef.current = msg.state;
              setState(msg.state);
              if (!joined) {
                joined = true;
                clearTimeout(timer);
                resolve();
              }
            } else if (msg.t === "reject") {
              clearTimeout(timer);
              reject({ message: msg.reason });
            } else if (msg.t === "kick") {
              teardown();
              setError("You were removed from the room by the host.");
            }
          });
          const gone = () => {
            if (attempt !== attemptRef.current) return;
            if (!joined) {
              clearTimeout(timer);
              reject({ message: "Connection to the host failed." });
            } else {
              teardown();
              setError("Lost connection to the host.");
            }
          };
          conn.on("close", gone);
          conn.on("error", gone);
          peer.on("disconnected", () => {
            // signalling server lost; data channel may still be fine
            if (!peer.destroyed) peer.reconnect();
          });
        });

        if (attempt !== attemptRef.current) return;
        modeRef.current = "guest";
        setMyOwner(peer.id);
        setRoomCode(code);
        setMode("guest");
        setConnecting(false);
      } catch (e) {
        if (attempt !== attemptRef.current) return;
        teardown();
        setError(friendlyError(e));
      }
    },
    [teardown]
  );

  const cancelConnect = useCallback(() => {
    teardown();
  }, [teardown]);

  const leave = useCallback(() => {
    teardown();
  }, [teardown]);

  /* ------------------------------ host actions ------------------------------ */

  const hostEdit = useCallback(
    (fn: (s: GameState) => GameState) => {
      const s = stateRef.current;
      if (!s || (modeRef.current !== "host" && modeRef.current !== "offline")) return;
      commit(fn(s));
    },
    [commit]
  );

  const addBot = useCallback(() => {
    hostEdit((s) => {
      const bots = s.players.filter((p) => p.bot).length;
      const id = "bot" + idCounter.current++;
      return addPlayer(s, { id, name: "Bot " + BOT_NAMES[bots % BOT_NAMES.length], owner: "bot", bot: true });
    });
  }, [hostEdit]);

  const addLocal = useCallback(() => {
    hostEdit((s) => {
      const id = "p" + idCounter.current++;
      return addPlayer(s, { id, name: `Player ${s.players.length + 1}`, owner: "host", bot: false });
    });
  }, [hostEdit]);

  const kick = useCallback(
    (id: string) => {
      const conn = connsRef.current.get(id);
      if (conn) {
        try {
          conn.send({ t: "kick" });
        } catch {
          /* ignore */
        }
        connsRef.current.delete(id);
        setTimeout(() => conn.close(), 300);
      }
      hostEdit((s) => removePlayer(s, id));
    },
    [hostEdit]
  );

  const rename = useCallback((id: string, name: string) => hostEdit((s) => renamePlayer(s, id, name)), [hostEdit]);
  const setExtraTurn = useCallback(
    (v: boolean) => hostEdit((s) => ({ ...s, rules: { ...s.rules, extraTurn: v } })),
    [hostEdit]
  );
  const start = useCallback(() => {
    lockUntil.current = 0;
    hostEdit((s) => (s.players.filter((p) => p.connected).length >= 2 ? startGame(s) : s));
  }, [hostEdit]);
  const rematch = useCallback(() => {
    lockUntil.current = 0;
    hostEdit((s) => (s.players.filter((p) => p.connected).length >= 2 ? startGame(s) : toLobby(s)));
  }, [hostEdit]);
  const backToLobby = useCallback(() => hostEdit((s) => toLobby(s)), [hostEdit]);

  /* --------------------------------- rolling -------------------------------- */

  const requestRoll = useCallback(() => {
    if (modeRef.current === "host" || modeRef.current === "offline") {
      tryRoll("host");
    } else if (modeRef.current === "guest") {
      const c = hostConnRef.current;
      if (c?.open) c.send({ t: "roll" });
    }
  }, [tryRoll]);

  /* ------------------------------- bot driver ------------------------------- */

  useEffect(() => {
    if ((mode !== "host" && mode !== "offline") || !state || state.phase !== "playing") return;
    const cur = state.players[state.turn];
    if (!cur || !cur.bot) return;
    const wait = Math.max(0, lockUntil.current - Date.now()) + 700 + Math.random() * 600;
    const t = setTimeout(() => tryRoll("bot"), wait);
    return () => clearTimeout(t);
  }, [state, mode, tryRoll]);

  return {
    mode,
    state,
    connecting,
    error,
    setError,
    roomCode,
    myOwner,
    startOffline,
    hostOnline,
    joinOnline,
    cancelConnect,
    leave,
    addBot,
    addLocal,
    kick,
    rename,
    setExtraTurn,
    start,
    rematch,
    backToLobby,
    requestRoll,
  };
}

export type Session = ReturnType<typeof useSession>;

import { memo } from "react";
import { BOARD_H, LADDERS, SNAKES, SPECIALS, SPECIAL_INFO, cellRowCol, cellXY } from "../game/board";
import { COLORS, type Player } from "../game/engine";

const SNAKE_COLORS = ["#dc2626", "#7c3aed", "#16a34a", "#db2777", "#0d9488", "#ea580c", "#2563eb", "#65a30d", "#c026d3", "#0891b2"];

function Ladder({ from, to }: { from: number; to: number }) {
  const a = cellXY(from);
  const b = cellXY(to);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const pad = 2.6;
  const p1 = { x: a.x + ux * pad, y: a.y + uy * pad };
  const p2 = { x: b.x - ux * pad, y: b.y - uy * pad };
  const inner = len - pad * 2;
  const w = 1.55;
  const rungs = Math.max(2, Math.floor(inner / 4.4));
  return (
    <g filter="url(#shadow)">
      {Array.from({ length: rungs }, (_, i) => {
        const t = (i + 0.5) / rungs;
        const cx = p1.x + (p2.x - p1.x) * t;
        const cy = p1.y + (p2.y - p1.y) * t;
        return (
          <line
            key={i}
            x1={cx + nx * w}
            y1={cy + ny * w}
            x2={cx - nx * w}
            y2={cy - ny * w}
            stroke="#b45309"
            strokeWidth={0.8}
            strokeLinecap="round"
          />
        );
      })}
      {[1, -1].map((s) => (
        <g key={s}>
          <line
            x1={p1.x + nx * w * s}
            y1={p1.y + ny * w * s}
            x2={p2.x + nx * w * s}
            y2={p2.y + ny * w * s}
            stroke="#78350f"
            strokeWidth={1.2}
            strokeLinecap="round"
          />
          <line
            x1={p1.x + nx * w * s}
            y1={p1.y + ny * w * s}
            x2={p2.x + nx * w * s}
            y2={p2.y + ny * w * s}
            stroke="#d97706"
            strokeWidth={0.6}
            strokeLinecap="round"
          />
        </g>
      ))}
    </g>
  );
}

function Snake({ head, tail, color, seed }: { head: number; tail: number; color: string; seed: number }) {
  const a = cellXY(head);
  const b = cellXY(tail);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const nx = -uy;
  const ny = ux;
  const waves = Math.max(1, Math.round(len / 16));
  const amp = Math.min(4.4, 1.8 + len * 0.05) * (seed % 2 ? 1 : -1);
  const N = 56;

  const pts: { x: number; y: number; t: number }[] = [];
  for (let k = 0; k <= N; k++) {
    const t = k / N;
    const env = Math.min(1, Math.sin(Math.PI * t) * 2);
    const wob = Math.sin(t * waves * 2 * Math.PI) * amp * env;
    pts.push({ x: a.x + dx * t + nx * wob, y: a.y + dy * t + ny * wob, t });
  }
  const left: string[] = [];
  const right: string[] = [];
  pts.forEach((p, k) => {
    const p0 = pts[Math.max(0, k - 1)];
    const p1 = pts[Math.min(N, k + 1)];
    const tx = p1.x - p0.x;
    const ty = p1.y - p0.y;
    const tl = Math.hypot(tx, ty) || 1;
    const px = -ty / tl;
    const py = tx / tl;
    const wd = (0.45 + 1.75 * Math.pow(1 - p.t, 0.85)) / 2;
    left.push(`${(p.x + px * wd).toFixed(2)} ${(p.y + py * wd).toFixed(2)}`);
    right.push(`${(p.x - px * wd).toFixed(2)} ${(p.y - py * wd).toFixed(2)}`);
  });
  const body = `M${left.join(" L")} L${right.reverse().join(" L")} Z`;
  const center = "M" + pts.slice(3, N - 2).map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join(" L");

  const h0 = pts[0];
  const h1 = pts[2];
  const ang = (Math.atan2(h0.y - h1.y, h0.x - h1.x) * 180) / Math.PI;

  return (
    <g filter="url(#shadow)">
      <path d={body} fill={color} stroke="rgba(0,0,0,0.35)" strokeWidth={0.25} strokeLinejoin="round" />
      <path d={center} fill="none" stroke="rgba(255,255,255,0.65)" strokeWidth={0.6} strokeLinecap="round" strokeDasharray="0.01 2.2" />
      <g transform={`translate(${h0.x.toFixed(2)} ${h0.y.toFixed(2)}) rotate(${ang.toFixed(1)})`}>
        <path d="M2 0 L4 0 M4 0 L5 -0.8 M4 0 L5 0.8" stroke="#e11d48" strokeWidth={0.35} strokeLinecap="round" fill="none" />
        <ellipse cx={0.4} cy={0} rx={2.4} ry={1.95} fill={color} stroke="rgba(0,0,0,0.35)" strokeWidth={0.25} />
        <circle cx={1} cy={-1} r={0.62} fill="#fff" />
        <circle cx={1} cy={1} r={0.62} fill="#fff" />
        <circle cx={1.2} cy={-1} r={0.3} fill="#111827" />
        <circle cx={1.2} cy={1} r={0.3} fill="#111827" />
      </g>
    </g>
  );
}

const BoardArt = memo(function BoardArt() {
  const cells = [];
  for (let n = 1; n <= 100; n++) {
    const { row, col } = cellRowCol(n);
    const dark = (row + col) % 2 === 0;
    const x = col * 10;
    const y = (9 - row) * 10;
    const sp = SPECIALS[n];
    const info = sp ? SPECIAL_INFO[sp] : null;
    cells.push(
      <g key={n}>
        <rect
          x={x}
          y={y}
          width={10}
          height={10}
          fill={n === 100 ? "url(#gold)" : dark ? "url(#cellA)" : "url(#cellB)"}
          stroke="rgba(15,23,42,0.14)"
          strokeWidth={0.2}
        />
        {info && (
          <g>
            <rect x={x + 0.7} y={y + 0.7} width={8.6} height={8.6} rx={1.6} fill={info.fill} stroke={info.stroke} strokeWidth={0.45} opacity={0.96} />
            <rect x={x + 0.7} y={y + 0.7} width={8.6} height={3.6} rx={1.6} fill="rgba(255,255,255,0.35)" />
            <text x={x + 5} y={y + 6.5} fontSize={4.6} textAnchor="middle">
              {info.icon}
            </text>
            <text
              x={x + 5}
              y={y + 9}
              fontSize={1.55}
              fontWeight={800}
              textAnchor="middle"
              fill={info.stroke}
              fontFamily="ui-sans-serif, system-ui, sans-serif"
              letterSpacing={0.1}
            >
              {info.short.toUpperCase()}
            </text>
          </g>
        )}
        <text
          x={x + 0.9}
          y={y + 3.3}
          fontSize={2.7}
          fontWeight={800}
          fill={info ? info.stroke : "rgba(30,41,59,0.62)"}
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          {n}
        </text>
      </g>
    );
  }
  return (
    <svg viewBox={`0 0 100 ${BOARD_H}`} className="absolute inset-0 h-full w-full" aria-hidden>
      <defs>
        <filter id="shadow" filterUnits="userSpaceOnUse" x="0" y="0" width="100" height={BOARD_H}>
          <feDropShadow dx="0.25" dy="0.4" stdDeviation="0.3" floodColor="#0f172a" floodOpacity="0.35" />
        </filter>
        <linearGradient id="cellA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#e0f2fe" />
          <stop offset="1" stopColor="#7dd3fc" />
        </linearGradient>
        <linearGradient id="cellB" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#fffbeb" />
          <stop offset="1" stopColor="#fde68a" />
        </linearGradient>
        <radialGradient id="gold" cx="0.5" cy="0.5" r="0.8">
          <stop offset="0" stopColor="#fef9c3" />
          <stop offset="1" stopColor="#f59e0b" />
        </radialGradient>
        <linearGradient id="startStrip" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#4338ca" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
      </defs>
      <rect x={0} y={0} width={100} height={BOARD_H} fill="#1e1b4b" />
      {cells}
      <text x={95} y={9.2} fontSize={6} textAnchor="middle">
        🏆
      </text>
      {/* start strip */}
      <rect x={0} y={100} width={100} height={8} fill="url(#startStrip)" />
      <rect x={0} y={100} width={100} height={0.5} fill="rgba(255,255,255,0.35)" />
      <text x={2.5} y={105.2} fontSize={3.2} fontWeight={800} fill="#e0e7ff" fontFamily="ui-sans-serif, system-ui, sans-serif" letterSpacing={0.4}>
        START ➜
      </text>
      <text x={97.5} y={105} fontSize={2.5} fontWeight={700} textAnchor="end" fill="#c7d2fe" fontFamily="ui-sans-serif, system-ui, sans-serif">
        overshoot 100 = bounce back ↩
      </text>
      {Object.entries(LADDERS).map(([f, t]) => (
        <Ladder key={f} from={+f} to={t} />
      ))}
      {Object.entries(SNAKES).map(([h, t], i) => (
        <Snake key={h} head={+h} tail={t} color={SNAKE_COLORS[i % SNAKE_COLORS.length]} seed={i} />
      ))}
    </svg>
  );
});

const OFFSETS: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [[-2.4, 0], [2.4, 0]],
  3: [[-2.4, -2.2], [2.4, -2.2], [0, 2.4]],
  4: [[-2.4, -2.4], [2.4, -2.4], [-2.4, 2.4], [2.4, 2.4]],
  5: [[-3, -2.4], [0, -2.4], [3, -2.4], [-1.5, 2.4], [1.5, 2.4]],
  6: [[-3, -2.4], [0, -2.4], [3, -2.4], [-3, 2.4], [0, 2.4], [3, 2.4]],
};

function placement(pos: number, idx: number, n: number) {
  if (pos <= 0) return { x: 26 + idx * 7, y: 104, size: 5.6 };
  const c = cellXY(pos);
  const [ox, oy] = OFFSETS[Math.min(6, n)][idx];
  return { x: c.x + ox, y: c.y + oy + (n === 1 ? 0.6 : 0.8), size: n === 1 ? 6.4 : 4.6 };
}

export function Token({ player, size, active }: { player: Player; size?: string; active?: boolean }) {
  const c = COLORS[player.color % COLORS.length];
  return (
    <div
      className="flex items-center justify-center rounded-full font-extrabold text-white"
      style={{
        width: size ?? "100%",
        ...(size ? { height: size } : { aspectRatio: "1" }),
        background: `radial-gradient(circle at 30% 28%, ${c.light}, ${c.main} 55%, ${c.dark})`,
        boxShadow: `0 0 0 2px #fff, inset 0 -3px 5px rgba(0,0,0,.3), 0 4px 7px rgba(0,0,0,.5)${active ? ", 0 0 0 5px rgba(255,255,255,.35)" : ""}`,
        fontSize: "0.6em",
      }}
    >
      {player.bot ? "🤖" : player.name.charAt(0).toUpperCase()}
    </div>
  );
}

interface BoardProps {
  players: Player[];
  display: Record<string, number>;
  turnId: string | null;
  slidingIds: string[];
  children?: React.ReactNode;
}

export default function Board({ players, display, turnId, slidingIds, children }: BoardProps) {
  const groups = new Map<number, string[]>();
  players.forEach((p) => {
    const pos = display[p.id] ?? 0;
    groups.set(pos, [...(groups.get(pos) ?? []), p.id]);
  });

  return (
    <div
      className="relative w-full select-none overflow-hidden rounded-2xl shadow-[0_20px_50px_rgba(0,0,0,0.55)] ring-4 ring-amber-200/70 outline outline-4 outline-offset-0 outline-indigo-950"
      style={{ aspectRatio: `100 / ${BOARD_H}`, containerType: "inline-size" }}
    >
      <BoardArt />
      {players.map((p) => {
        const pos = display[p.id] ?? 0;
        const group = groups.get(pos)!;
        const { x, y, size } = placement(pos, group.indexOf(p.id), group.length);
        const sliding = slidingIds.includes(p.id);
        const isTurn = turnId === p.id;
        return (
          <div
            key={p.id}
            className="absolute"
            style={{
              left: `${x}%`,
              top: `${(y / BOARD_H) * 100}%`,
              width: `${size}%`,
              aspectRatio: "1",
              transform: "translate(-50%, -50%)",
              transition: sliding
                ? "left .9s ease-in-out, top .9s ease-in-out, width .2s"
                : "left .24s ease-out, top .24s ease-out, width .2s",
              zIndex: isTurn ? 20 : 10,
              opacity: p.connected ? 1 : 0.45,
              fontSize: "4cqw",
            }}
          >
            <div className={isTurn ? "token-bounce w-full" : "w-full"}>
              <Token player={p} active={isTurn} />
            </div>
          </div>
        );
      })}
      {children}
    </div>
  );
}

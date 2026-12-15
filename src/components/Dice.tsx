import { useEffect, useRef, useState } from "react";
import { cn } from "../utils/cn";

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [2, 6],
  3: [2, 4, 6],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

/** [rotateX, rotateY] that brings each face to the front */
const FACE_ROT: Record<number, [number, number]> = {
  1: [0, 0],
  2: [0, -90],
  3: [-90, 0],
  4: [90, 0],
  5: [0, 90],
  6: [0, 180],
};

const FACE_TRANSFORM: Record<number, string> = {
  1: "rotateY(0deg)",
  2: "rotateY(90deg)",
  3: "rotateX(90deg)",
  4: "rotateX(-90deg)",
  5: "rotateY(-90deg)",
  6: "rotateY(180deg)",
};

function nextAngle(prev: number, target: number, spins: number) {
  const diff = (((target - prev) % 360) + 360) % 360;
  return prev + spins * 360 + diff;
}

function Face({ n }: { n: number }) {
  const pips = PIPS[n];
  return (
    <div
      className="dice-face"
      style={{ transform: `${FACE_TRANSFORM[n]} translateZ(31cqw)` }}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex items-center justify-center">
          {pips.includes(i) && <span className={cn("dice-pip", n === 1 && "dice-pip-one")} />}
        </div>
      ))}
    </div>
  );
}

interface DiceProps {
  value: number | null;
  /** changes on every roll so the cube tumbles even when the same number comes up twice */
  rollId: number;
  shaking?: boolean;
  tumbleMs?: number;
  className?: string;
}

export default function Dice({ value, rollId, shaking, tumbleMs = 800, className }: DiceProps) {
  const [rot, setRot] = useState<{ x: number; y: number; animate: boolean }>(() => {
    const [x, y] = FACE_ROT[value ?? 1];
    // freshly mounted mid-roll: start off-face so the cube visibly tumbles into place
    return rollId > 0 ? { x: x - 300, y: y - 200, animate: false } : { x, y, animate: false };
  });
  const last = useRef(0);

  useEffect(() => {
    if (last.current === rollId || !value) return;
    last.current = rollId;
    const [tx, ty] = FACE_ROT[value];
    const id = setTimeout(() => setRot((r) => ({ x: nextAngle(r.x, tx, 2), y: nextAngle(r.y, ty, 3), animate: true })), 30);
    return () => clearTimeout(id);
  }, [rollId, value]);

  return (
    <div className={cn("dice-scene aspect-square", shaking && "dice-shaking", className)} role="img" aria-label={value ? `Dice showing ${value}` : "Dice"}>
      <div className="dice-shadow" />
      <div className="dice-tilt">
        <div
          className="dice-cube"
          style={{
            transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)`,
            transition: rot.animate ? `transform ${tumbleMs}ms cubic-bezier(0.2, 0.7, 0.2, 1)` : "none",
          }}
        >
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Face key={n} n={n} />
          ))}
        </div>
      </div>
    </div>
  );
}

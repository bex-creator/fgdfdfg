import { useEffect, useState } from "react";
import { cn } from "../utils/cn";

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export default function Dice({ value, rolling, className }: { value: number | null; rolling: boolean; className?: string }) {
  const [face, setFace] = useState(value ?? 1);

  useEffect(() => {
    if (!rolling) {
      if (value) setFace(value);
      return;
    }
    const id = setInterval(() => setFace(1 + Math.floor(Math.random() * 6)), 90);
    return () => clearInterval(id);
  }, [rolling, value]);

  const pips = PIPS[face] ?? [];
  return (
    <div
      className={cn(
        "grid aspect-square grid-cols-3 grid-rows-3 gap-[7%] rounded-[22%] bg-gradient-to-br from-white to-slate-200 p-[13%] shadow-[0_6px_0_#94a3b8,0_10px_18px_rgba(0,0,0,0.35)]",
        rolling && "dice-rolling",
        className
      )}
      role="img"
      aria-label={value ? `Dice showing ${value}` : "Dice"}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <div key={i} className="flex items-center justify-center">
          {pips.includes(i) && <div className="aspect-square w-full rounded-full bg-slate-800 shadow-inner" />}
        </div>
      ))}
    </div>
  );
}

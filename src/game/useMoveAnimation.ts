import { useCallback, useEffect, useRef, useState } from "react";
import { ROLL_MS, SLIDE_MS, STEP_MS, type GameState, type MoveEvent } from "./engine";
import { sfx } from "./sound";

export type Stage = "idle" | "rolling" | "moving" | "sliding";

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Plays back move events (dice roll -> hop square by square -> snake/ladder slide)
 * on every device, regardless of who made the move.
 */
export function useMoveAnimation(state: GameState) {
  const [display, setDisplay] = useState<Record<string, number>>(state.positions);
  const [stage, setStage] = useState<Stage>("idle");
  const [dice, setDice] = useState<number | null>(state.last?.dice ?? null);
  const [doneSeq, setDoneSeq] = useState(state.last?.seq ?? 0);
  const [mover, setMover] = useState<string | null>(null);

  const handled = useRef(state.last?.seq ?? 0);
  const queue = useRef<MoveEvent[]>([]);
  const running = useRef(false);
  const alive = useRef(true);
  const latest = useRef(state);
  latest.current = state;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const pump = useCallback(async () => {
    if (running.current) return;
    running.current = true;
    while (alive.current && queue.current.length) {
      const ev = queue.current.shift()!;
      setMover(ev.playerId);
      setDice(ev.dice);
      setStage("rolling");
      sfx.roll();
      await sleep(ROLL_MS);
      if (!alive.current) break;

      setStage("moving");
      for (let p = ev.from + 1; p <= ev.landed; p++) {
        setDisplay((d) => ({ ...d, [ev.playerId]: p }));
        sfx.step();
        await sleep(STEP_MS);
        if (!alive.current) break;
      }
      if (ev.blocked) {
        sfx.blocked();
        await sleep(500);
      }
      if (ev.kind) {
        await sleep(300);
        setStage("sliding");
        setDisplay((d) => ({ ...d, [ev.playerId]: ev.to }));
        if (ev.kind === "snake") sfx.snake();
        else sfx.ladder();
        await sleep(SLIDE_MS);
      } else {
        await sleep(150);
      }
      if (ev.won) sfx.win();
      setDoneSeq(ev.seq);
    }
    running.current = false;
    if (alive.current) {
      setStage("idle");
      setMover(null);
      setDisplay({ ...latest.current.positions });
    }
  }, []);

  useEffect(() => {
    const last = state.last;
    if (!last) {
      // fresh game / rematch
      queue.current = [];
      handled.current = state.seq;
      if (!running.current) {
        setDisplay({ ...state.positions });
        setDice(null);
        setDoneSeq(0);
      }
      return;
    }
    if (last.seq > handled.current) {
      handled.current = last.seq;
      queue.current.push(last);
      void pump();
    }
  }, [state, pump]);

  const settled = stage === "idle" && doneSeq >= (state.last?.seq ?? 0) && queue.current.length === 0;

  return { display, stage, dice, mover, doneSeq, settled };
}

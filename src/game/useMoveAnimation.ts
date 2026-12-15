import { useCallback, useEffect, useRef, useState } from "react";
import { FX_MS, ROLL_MS, SLIDE_MS, STEP_MS, type GameState, type MoveEvent } from "./engine";
import { SPECIAL_INFO } from "./board";
import { sfx } from "./sound";

export type Stage = "idle" | "rolling" | "moving" | "sliding";

export interface Fx {
  id: number;
  icon: string;
  title: string;
  text?: string;
  tone: "good" | "bad" | "info";
}

const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/**
 * Plays back move events (dice roll -> hop square by square -> bounce / snake / ladder / specials)
 * on every device, regardless of who made the move.
 */
export function useMoveAnimation(state: GameState) {
  const [display, setDisplay] = useState<Record<string, number>>(state.positions);
  const [stage, setStage] = useState<Stage>("idle");
  const [dice, setDice] = useState<number | null>(state.last?.dice ?? null);
  const [rollId, setRollId] = useState(0);
  const [diceVisible, setDiceVisible] = useState(false);
  const [doneSeq, setDoneSeq] = useState(state.last?.seq ?? 0);
  const [mover, setMover] = useState<string | null>(null);
  const [slideIds, setSlideIds] = useState<string[]>([]);
  const [fx, setFx] = useState<Fx | null>(null);

  const handled = useRef(state.last?.seq ?? 0);
  const queue = useRef<MoveEvent[]>([]);
  const running = useRef(false);
  const alive = useRef(true);
  const fxId = useRef(0);
  const diceTimer = useRef(0);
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

    const flash = async (icon: string, title: string, text: string | undefined, tone: Fx["tone"], ms = FX_MS) => {
      setFx({ id: ++fxId.current, icon, title, text, tone });
      await sleep(ms);
      setFx(null);
    };

    while (alive.current && queue.current.length) {
      const ev = queue.current.shift()!;
      const names = latest.current.players;
      const nameOf = (id: string) => names.find((p) => p.id === id)?.name ?? "Player";

      setMover(ev.playerId);
      setDice(ev.dice);
      setRollId(ev.seq);
      setDiceVisible(true);
      const t = ++diceTimer.current;
      setTimeout(() => {
        if (alive.current && diceTimer.current === t) setDiceVisible(false);
      }, ROLL_MS + 750);
      setStage("rolling");
      sfx.roll();
      await sleep(ROLL_MS);
      if (!alive.current) break;

      if (ev.tripleSix) {
        sfx.blocked();
        await flash("🎲🎲🎲", "Three 6s in a row!", "Back to the start…", "bad");
        setStage("sliding");
        setSlideIds([ev.playerId]);
        setDisplay((d) => ({ ...d, [ev.playerId]: 0 }));
        sfx.snake();
        await sleep(SLIDE_MS);
        setSlideIds([]);
      } else {
        if (ev.shieldUsed === "triple") {
          sfx.power();
          await flash("🛡️", "Shield saved you!", "Third 6 ignored — no penalty.", "good");
        }
        if (ev.doubled) {
          sfx.power();
          await flash("⚡", "Double Move!", `${ev.dice} × 2 = ${ev.move} squares`, "good");
        }

        setStage("moving");
        let bounceShown = false;
        let prev = ev.from;
        for (const p of ev.path) {
          if (p < prev && !bounceShown) {
            bounceShown = true;
            sfx.blocked();
            setFx({ id: ++fxId.current, icon: "↩️", title: "Bounce back!", text: "Overshot 100", tone: "info" });
            await sleep(450);
            setFx(null);
          }
          prev = p;
          setDisplay((d) => ({ ...d, [ev.playerId]: p }));
          sfx.step();
          await sleep(STEP_MS);
          if (!alive.current) break;
        }
        if (!alive.current) break;

        if (ev.shieldUsed === "snake") {
          sfx.power();
          await flash("🛡️", "Shield blocked the snake!", "Your shield is used up.", "good");
        }
        if (ev.kind) {
          await sleep(300);
          setStage("sliding");
          setSlideIds([ev.playerId]);
          setDisplay((d) => ({ ...d, [ev.playerId]: ev.to }));
          if (ev.kind === "snake") sfx.snake();
          else sfx.ladder();
          await sleep(SLIDE_MS);
          setSlideIds([]);
        }
        if (ev.special) {
          const info = SPECIAL_INFO[ev.special];
          if (info.good) sfx.power();
          else sfx.blocked();
          let text = info.desc;
          if (ev.special === "swap") {
            text = ev.swap ? `Swapping places with ${nameOf(ev.swap.withId)}!` : "Nobody is ahead of you to swap with.";
          }
          await flash(info.icon, info.title, text, info.good ? "good" : "bad");
          if (ev.swap) {
            setStage("sliding");
            setSlideIds([ev.playerId, ev.swap.withId]);
            setDisplay((d) => ({ ...d, [ev.playerId]: ev.swap!.myTo, [ev.swap!.withId]: ev.swap!.theirTo }));
            sfx.swap();
            await sleep(SLIDE_MS);
            setSlideIds([]);
          }
        }
        await sleep(150);
      }
      if (ev.won) sfx.win();
      setDoneSeq(ev.seq);
    }
    running.current = false;
    if (alive.current) {
      setStage("idle");
      setMover(null);
      setSlideIds([]);
      setFx(null);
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
        setDiceVisible(false);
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

  return { display, stage, dice, rollId, diceVisible, mover, doneSeq, settled, slideIds, fx };
}

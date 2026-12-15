let ctx: AudioContext | null = null;
let muted = false;
try {
  muted = localStorage.getItem("snl-muted") === "1";
} catch {
  /* ignore */
}

function ac() {
  if (muted) return null;
  try {
    if (!ctx) {
      const C = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!C) return null;
      ctx = new C();
    }
    if (ctx.state === "suspended") void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.07, delay = 0, slideTo?: number) {
  const c = ac();
  if (!c) return;
  const t0 = c.currentTime + delay;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export const sfx = {
  isMuted: () => muted,
  setMuted(m: boolean) {
    muted = m;
    try {
      localStorage.setItem("snl-muted", m ? "1" : "0");
    } catch {
      /* ignore */
    }
  },
  click: () => tone(520, 0.08, "triangle", 0.05),
  roll() {
    for (let i = 0; i < 7; i++) tone(200 + Math.random() * 300, 0.05, "square", 0.03, i * 0.1);
  },
  step: () => tone(660, 0.07, "triangle", 0.06),
  blocked: () => tone(180, 0.2, "sawtooth", 0.05),
  power() {
    [660, 880, 1175].forEach((f, i) => tone(f, 0.12, "sine", 0.07, i * 0.07));
  },
  swap() {
    tone(400, 0.25, "triangle", 0.06, 0, 900);
    tone(900, 0.25, "triangle", 0.05, 0.12, 400);
  },
  ladder() {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.14, "triangle", 0.07, i * 0.09));
  },
  snake() {
    tone(500, 0.7, "sawtooth", 0.05, 0, 90);
  },
  win() {
    [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, 0.2, "triangle", 0.08, i * 0.13));
  },
};

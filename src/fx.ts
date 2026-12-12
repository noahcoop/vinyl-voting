import confetti from "canvas-confetti";

export const prefersReducedMotion = () =>
  typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

// ─── Tiny WebAudio synth: no audio files needed ─────────────────────
let ctx: AudioContext | null = null;
let muted = false;
export const setMuted = (m: boolean) => { muted = m; };

function tone(freq: number, start: number, dur: number, type: OscillatorType = "sine", gain = 0.12, slideTo?: number) {
  if (muted) return;
  try {
    ctx ??= new AudioContext();
    const t = ctx.currentTime + start;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  } catch {
    /* audio is a bonus */
  }
}

export const sfx = {
  /** Coin clink + little "ding" arpeggio. */
  coin() {
    tone(1568, 0, 0.08, "square", 0.05);
    tone(2093, 0.07, 0.25, "square", 0.05);
    tone(523, 0.12, 0.12, "triangle", 0.08);
    tone(659, 0.2, 0.12, "triangle", 0.08);
    tone(784, 0.28, 0.2, "triangle", 0.08);
  },
  /** Record-scratch-ish slide down. */
  takeBack() {
    tone(600, 0, 0.22, "sawtooth", 0.04, 120);
  },
  /** Sad trombone-lite. */
  nope() {
    tone(330, 0, 0.18, "triangle", 0.09, 300);
    tone(294, 0.18, 0.35, "triangle", 0.09, 250);
  },
  pop() {
    tone(880, 0, 0.06, "sine", 0.06, 1400);
  },
  disco() {
    [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.09, 0.12, "square", 0.04));
  },
};

// ─── Confetti ───────────────────────────────────────────────────────
const PARTY = ["#ff3cac", "#2bd2ff", "#ffd23f", "#ff8a3d", "#7cff6b", "#b388ff"];

export function burst(el: Element | null, big = false) {
  if (prefersReducedMotion()) return;
  const r = el?.getBoundingClientRect();
  const origin = r
    ? { x: (r.left + r.width / 2) / innerWidth, y: (r.top + r.height / 2) / innerHeight }
    : { x: 0.5, y: 0.6 };
  confetti({
    particleCount: big ? 160 : 60,
    spread: big ? 120 : 75,
    startVelocity: big ? 45 : 32,
    origin,
    colors: PARTY,
    shapes: ["circle", "square"],
    scalar: 0.9,
    disableForReducedMotion: true,
  });
}

// ─── Coin flight: a quarter arcs from the tray into the record ──────
export function flyCoin(from: Element | null, to: Element | null, reverse = false) {
  if (!from || !to || prefersReducedMotion()) return Promise.resolve();
  const a = from.getBoundingClientRect();
  const b = to.getBoundingClientRect();
  const [src, dst] = reverse ? [b, a] : [a, b];
  const coin = document.createElement("div");
  coin.className = "flying-coin";
  coin.textContent = "25";
  document.body.appendChild(coin);
  const x0 = src.left + src.width / 2 - 16, y0 = src.top + src.height / 2 - 16;
  const x1 = dst.left + dst.width / 2 - 16, y1 = dst.top + dst.height / 2 - 16;
  const peak = Math.min(y0, y1) - 120;
  const anim = coin.animate(
    [
      { transform: `translate(${x0}px, ${y0}px) rotateY(0deg) scale(1)` },
      { transform: `translate(${(x0 + x1) / 2}px, ${peak}px) rotateY(540deg) scale(1.4)`, offset: 0.5 },
      { transform: `translate(${x1}px, ${y1}px) rotateY(1080deg) scale(0.6)`, opacity: 0.2 },
    ],
    { duration: 650, easing: "cubic-bezier(.3,.7,.4,1)" }
  );
  return anim.finished.then(() => coin.remove()).catch(() => coin.remove());
}

export function shake(el: Element | null) {
  el?.animate(
    [
      { transform: "translateX(0)" },
      { transform: "translateX(-8px) rotate(-2deg)" },
      { transform: "translateX(8px) rotate(2deg)" },
      { transform: "translateX(-5px)" },
      { transform: "translateX(0)" },
    ],
    { duration: 380 }
  );
}

import { useMemo } from "react";

const NOTES = ["♪", "♫", "♬", "♩", "✦", "★"];

/** Floating notes + sparkles behind everything. Pure CSS animation. */
export default function Backdrop() {
  const bits = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        ch: NOTES[i % NOTES.length],
        left: Math.random() * 100,
        delay: -Math.random() * 30,
        dur: 18 + Math.random() * 22,
        size: 14 + Math.random() * 22,
        hue: Math.floor(Math.random() * 360),
      })),
    []
  );
  return (
    <div className="backdrop" aria-hidden>
      <div className="backdrop-glow" />
      {bits.map((b, i) => (
        <span
          key={i}
          className="float-note"
          style={{
            left: `${b.left}%`,
            animationDelay: `${b.delay}s`,
            animationDuration: `${b.dur}s`,
            fontSize: b.size,
            color: `hsl(${b.hue} 100% 70% / .35)`,
          }}
        >
          {b.ch}
        </span>
      ))}
    </div>
  );
}

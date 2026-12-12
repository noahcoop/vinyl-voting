import { forwardRef, useRef, useState } from "react";
import { type Album, coverUrl } from "../data/albums";

type Props = {
  album: Album;
  code: string;
  voted: boolean;
  heat: 0 | 1 | 2 | 3;
  wiggle: boolean;
  onToggle: (album: Album, target: HTMLElement) => void;
};

const HEAT_LABEL = ["", "Warming up", "On fire", "Hottest pick"];

const RecordCard = forwardRef<HTMLLIElement, Props>(function RecordCard(
  { album, code, voted, heat, wiggle, onToggle },
  ref
) {
  const sleeveRef = useRef<HTMLButtonElement>(null);
  const [imgOk, setImgOk] = useState(true);
  // Stable per-card hue for the fallback sleeve & vinyl label tint.
  const hue = [...album.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 7);

  return (
    <li ref={ref} className={`record ${voted ? "is-voted" : ""} ${wiggle ? "wiggle" : ""} heat-${heat}`}>
      <button
        ref={sleeveRef}
        className="sleeve-wrap"
        onClick={() => onToggle(album, sleeveRef.current!)}
        tabIndex={-1}
        aria-hidden // the labelled coin button below is the accessible control
      >
        <div className="vinyl" aria-hidden>
          <div className="vinyl-grooves" />
          <div
            className="vinyl-label"
            style={imgOk ? { backgroundImage: `url(${coverUrl(album.id)})` } : { background: `hsl(${hue} 80% 60%)` }}
          />
          <div className="vinyl-shine" />
        </div>
        <div className="sleeve">
          {imgOk ? (
            <img src={coverUrl(album.id)} alt="" loading="lazy" decoding="async" onError={() => setImgOk(false)} />
          ) : (
            <div className="sleeve-fallback" style={{ background: `linear-gradient(135deg, hsl(${hue} 80% 55%), hsl(${(hue + 60) % 360} 80% 45%))` }}>
              {album.title}
            </div>
          )}
          <span className="code-badge">{code}</span>
          {heat > 0 && (
            <span className="heat-badge" title={HEAT_LABEL[heat]}>
              {"🔥".repeat(heat)}
            </span>
          )}
          {voted && <span className="voted-stamp">Your pick!</span>}
        </div>
      </button>

      <div className="record-meta">
        <h3 className="record-title">{album.title}</h3>
        <p className="record-artist">{album.artist}</p>
        <p className="record-tags">
          <span className="tag">{album.year}</span>
          <span className="tag">{album.genre}</span>
        </p>
        <button
          className={`coin-button ${voted ? "on" : ""}`}
          onClick={() => onToggle(album, sleeveRef.current!)}
          aria-pressed={voted}
          aria-label={`${voted ? "Take back your quarter from" : "Drop a quarter on"} ${album.title} by ${album.artist}`}
        >
          {voted ? "✓ Queued · take back" : "🪙 Drop a quarter"}
        </button>
      </div>
    </li>
  );
});

export default RecordCard;

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { ApiError, type PublicState, type TickerItem, api, session } from "../api";
import { ALBUMS, type Album, CODES } from "../data/albums";
import { burst, flyCoin, prefersReducedMotion, setMuted, sfx, shake } from "../fx";
import RecordCard from "./RecordCard";
import Footer from "./Footer";

type SortKey = "artist" | "year" | "genre" | "hot";
const SORTS: { key: SortKey; label: string }[] = [
  { key: "artist", label: "Artist" },
  { key: "year", label: "Year" },
  { key: "genre", label: "Genre" },
  { key: "hot", label: "🔥 Hot" },
];

const GREETINGS = [
  "the dance floor missed you",
  "your quarters are burning a hole in your pocket",
  "what are we spinning?",
  "the needle awaits your command",
  "pick something that slaps",
];

const POLL_MS = 6000;
const byId = new Map(ALBUMS.map((a) => [a.id, a]));

export default function Jukebox({ name, onSignOut }: { name: string; onSignOut: () => void }) {
  const [state, setState] = useState<PublicState | null>(null);
  const [myVotes, setMyVotes] = useState<string[]>([]);
  const [sort, setSort] = useState<SortKey>(() => (session.pref("sort") as SortKey) || "artist");
  const [muted, setMutedState] = useState(() => session.pref("muted") === "1");
  const [toast, setToast] = useState<{ msg: string; id: number } | null>(null);
  const [popup, setPopup] = useState<TickerItem | null>(null);
  const [wiggleId, setWiggleId] = useState<string | null>(null);
  const [disco, setDisco] = useState(false);
  const [greeting] = useState(() => GREETINGS[Math.floor(Math.random() * GREETINGS.length)]);

  const trayRef = useRef<HTMLDivElement>(null);
  const coinRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const seenTicker = useRef<Set<string> | null>(null);
  const pending = useRef(0); // in-flight votes: don't let polls clobber optimistic state

  useEffect(() => setMuted(muted), [muted]);

  const showToast = (msg: string) => setToast({ msg, id: Date.now() });
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // ── Polling ──
  const refresh = useCallback(async () => {
    try {
      const s = await api.state();
      setState(s);
      if (pending.current === 0) setMyVotes(s.myVotes);

      // Pop a bubble when someone *else* picks something.
      const key = (t: TickerItem) => `${t.at}|${t.name}|${t.albumId}`;
      if (!seenTicker.current) {
        seenTicker.current = new Set(s.ticker.map(key));
      } else {
        const fresh = s.ticker.filter((t) => !seenTicker.current!.has(key(t)));
        fresh.forEach((t) => seenTicker.current!.add(key(t)));
        const theirs = fresh.find((t) => !t.mine);
        if (theirs) {
          setPopup(theirs);
          sfx.pop();
        }
      }
    } catch {
      /* transient — next poll will retry */
    }
  }, []);

  useEffect(() => {
    refresh();
    const id = setInterval(() => document.visibilityState === "visible" && refresh(), POLL_MS);
    const onVis = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, [refresh]);

  useEffect(() => {
    if (!popup) return;
    const t = setTimeout(() => setPopup(null), 4000);
    return () => clearTimeout(t);
  }, [popup]);

  // ── Idle quirk: a random record gets the wiggles now and then ──
  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = setInterval(() => {
      setWiggleId(ALBUMS[Math.floor(Math.random() * ALBUMS.length)].id);
      setTimeout(() => setWiggleId(null), 900);
    }, 7000);
    return () => clearInterval(id);
  }, []);

  // ── Sorting ──
  const heat = useMemo(() => new Map(state?.trending.map((t) => [t.albumId, t.heat]) ?? []), [state]);
  const sorted = useMemo(() => {
    const rank = new Map(state?.trending.map((t, i) => [t.albumId, i]) ?? []);
    const byArtist = (a: Album, b: Album) => a.sortArtist.localeCompare(b.sortArtist) || a.year - b.year;
    const list = [...ALBUMS];
    switch (sort) {
      case "artist": return list.sort(byArtist);
      case "year": return list.sort((a, b) => b.year - a.year || byArtist(a, b));
      case "genre": return list.sort((a, b) => a.genre.localeCompare(b.genre) || byArtist(a, b));
      case "hot": return list.sort((a, b) => (rank.get(a.id) ?? 99) - (rank.get(b.id) ?? 99) || byArtist(a, b));
    }
  }, [sort, state]);

  // FLIP animation so records glide to their new slots when the order changes.
  const cardEls = useRef(new Map<string, HTMLLIElement>());
  const lastRects = useRef(new Map<string, DOMRect>());
  const orderKey = sorted.map((a) => a.id).join(",");
  useLayoutEffect(() => {
    const next = new Map<string, DOMRect>();
    cardEls.current.forEach((el, id) => next.set(id, el.getBoundingClientRect()));
    if (!prefersReducedMotion()) {
      next.forEach((rect, id) => {
        const prev = lastRects.current.get(id);
        if (!prev) return;
        const dx = prev.left - rect.left, dy = prev.top - rect.top;
        if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
        cardEls.current.get(id)!.animate(
          [{ transform: `translate(${dx}px, ${dy}px) rotate(${dx > 0 ? -4 : 4}deg)` }, { transform: "none" }],
          { duration: 550, easing: "cubic-bezier(.2,1.3,.4,1)" }
        );
      });
    }
    lastRects.current = next;
  }, [orderKey]);

  const quarters = state?.quarters ?? 5;
  const left = Math.max(0, quarters - myVotes.length);

  // ── Voting ──
  async function toggle(album: Album, target: HTMLElement) {
    const voted = myVotes.includes(album.id);
    if (!voted && left === 0) {
      sfx.nope();
      shake(trayRef.current);
      showToast("Out of quarters! Take one back to pick something else. 🪙");
      return;
    }
    const prev = myVotes;
    const coinEl = coinRefs.current[voted ? left : left - 1] ?? trayRef.current;
    setMyVotes(voted ? myVotes.filter((id) => id !== album.id) : [...myVotes, album.id]);
    pending.current++;

    if (voted) {
      sfx.takeBack();
      flyCoin(coinEl, target, true);
    } else {
      sfx.coin();
      flyCoin(coinEl, target).then(() => burst(target));
    }

    try {
      const res = await api.vote(album.id, voted ? "remove" : "add");
      if (pending.current === 1) setMyVotes(res.myVotes);
      if (!voted && res.myVotes.length === quarters) showToast("All quarters spent — great taste! 🎶");
    } catch (err) {
      setMyVotes(prev);
      sfx.nope();
      if (err instanceof ApiError && err.status === 401) {
        onSignOut();
        return;
      }
      showToast(err instanceof ApiError ? err.message : "The jukebox hiccuped. Try again!");
    } finally {
      pending.current--;
    }
  }

  // ── Easter egg: tap the title 5× fast for disco mode ──
  const taps = useRef<number[]>([]);
  function tapTitle() {
    const now = Date.now();
    taps.current = [...taps.current.filter((t) => now - t < 1500), now];
    if (taps.current.length >= 5) {
      taps.current = [];
      setDisco((d) => !d);
      sfx.disco();
      burst(null, true);
    }
  }

  const trending = (state?.trending ?? []).slice(0, 3).map((t) => byId.get(t.albumId)!).filter(Boolean);
  const marqueeItems = trending.length
    ? trending.map((a, i) => `${["🥇", "🥈", "🥉"][i]} ${a.title} — ${a.artist}`)
    : ["Nothing's trending yet", "Be the first to drop a quarter", "The night is young ✨"];

  return (
    <div className={`jukebox ${disco ? "disco" : ""}`}>
      {disco && <div className="disco-ball" aria-hidden>🪩</div>}

      <header className="jb-header">
        <div className="arch">
          <div className="bubble-tube left" aria-hidden />
          <div className="bubble-tube right" aria-hidden />
          <h1 className="neon-title small" onClick={tapTitle}>
            <span>Party</span>
            <span>Jukebox</span>
          </h1>
          <p className="collection">Noah &amp; Jake's joint record collection</p>
          <p className="hello">
            Hey <strong>{name}</strong>, {greeting}
          </p>
          <div className="header-actions">
            <button
              className="chip"
              onClick={() => {
                setMutedState(!muted);
                session.setPref("muted", muted ? "0" : "1");
              }}
              aria-label={muted ? "Unmute sounds" : "Mute sounds"}
            >
              {muted ? "🔇" : "🔊"}
            </button>
            <button className="chip" onClick={onSignOut}>Not {name.split(" ")[0]}?</button>
          </div>
        </div>

        <div className="marquee" aria-label="Trending now">
          <span className="marquee-tag">Trending</span>
          <div className="marquee-track">
            <div className="marquee-inner">
              {[...marqueeItems, ...marqueeItems].map((m, i) => (
                <span key={i} className="marquee-item">{m}</span>
              ))}
            </div>
          </div>
        </div>
      </header>

      <nav className="sort-bar" aria-label="Sort records">
        <span className="sort-label">Sort</span>
        {SORTS.map((s) => (
          <button
            key={s.key}
            className={`jb-key ${sort === s.key ? "down" : ""}`}
            aria-pressed={sort === s.key}
            onClick={() => {
              setSort(s.key);
              session.setPref("sort", s.key);
              sfx.pop();
            }}
          >
            {s.label}
          </button>
        ))}
      </nav>

      <ul className="crate">
        {sorted.map((a) => (
          <RecordCard
            key={a.id}
            ref={(el) => {
              if (el) cardEls.current.set(a.id, el);
              else cardEls.current.delete(a.id);
            }}
            album={a}
            code={CODES[a.id]}
            voted={myVotes.includes(a.id)}
            heat={(heat.get(a.id) ?? 0) as 0 | 1 | 2 | 3}
            wiggle={wiggleId === a.id}
            onToggle={toggle}
          />
        ))}
      </ul>

      <Footer />

      <div ref={trayRef} className="coin-tray" role="status" aria-label={`${left} of ${quarters} quarters left`}>
        <span className="tray-label">{left ? `${left} quarter${left === 1 ? "" : "s"} left` : "All spent!"}</span>
        <div className="coins">
          {Array.from({ length: quarters }, (_, i) => (
            <span key={i} ref={(el) => { coinRefs.current[i] = el; }} className={`coin ${i < left ? "full" : "spent"}`}>
              {i < left ? "25" : ""}
            </span>
          ))}
        </div>
      </div>

      {toast && (
        <div key={toast.id} className="toast" role="alert">
          {toast.msg}
        </div>
      )}

      {popup && byId.get(popup.albumId) && (
        <div className="ticker-pop" key={`${popup.at}${popup.name}`}>
          <img src={`/covers/${popup.albumId}.jpg`} alt="" />
          <span>
            <strong>{popup.name}</strong> just picked <em>{byId.get(popup.albumId)!.title}</em>
          </span>
        </div>
      )}
    </div>
  );
}

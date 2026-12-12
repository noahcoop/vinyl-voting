import { useCallback, useEffect, useState } from "react";
import { type AdminState, ApiError, api, timeAgo } from "../api";
import { ALBUMS, CODES, coverUrl } from "../data/albums";
import Footer from "./Footer";

type Tab = "totals" | "trending" | "recent" | "guests";
const byId = new Map(ALBUMS.map((a) => [a.id, a]));

export default function Admin({ pw, onExit }: { pw: string; onExit: () => void }) {
  const [data, setData] = useState<AdminState | null>(null);
  const [tab, setTab] = useState<Tab>("totals");
  const [error, setError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [, tick] = useState(0);

  const load = useCallback(async () => {
    try {
      setData(await api.adminState(pw));
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return onExit();
      setError(e instanceof Error ? e.message : "Failed to load");
    }
  }, [pw, onExit]);

  useEffect(() => {
    load();
    const id = setInterval(() => {
      if (document.visibilityState === "visible") load();
      tick((n) => n + 1);
    }, 5000);
    return () => clearInterval(id);
  }, [load]);

  async function reset() {
    if (!confirmReset) {
      setConfirmReset(true);
      setTimeout(() => setConfirmReset(false), 4000);
      return;
    }
    setConfirmReset(false);
    await api.adminReset(pw);
    load();
  }

  const totals = data
    ? ALBUMS.map((a) => ({ album: a, n: data.totals[a.id] ?? 0 })).sort((x, y) => y.n - x.n || x.album.sortArtist.localeCompare(y.album.sortArtist))
    : [];
  const maxTotal = Math.max(1, ...totals.map((t) => t.n));
  const maxScore = Math.max(0.0001, ...(data?.trending.map((t) => t.score) ?? []));
  const totalVotes = totals.reduce((s, t) => s + t.n, 0);

  return (
    <main className="admin">
      <header className="admin-header">
        <div>
          <h1 className="neon-title small booth">
            <span>Host</span>
            <span>Booth</span>
          </h1>
          <p className="admin-stats">
            {data ? `${data.guests.length} guests · ${totalVotes} active votes · refreshes every 5s` : "Loading…"}
          </p>
        </div>
        <div className="admin-actions">
          <button className={`chip danger ${confirmReset ? "armed" : ""}`} onClick={reset}>
            {confirmReset ? "Really wipe all votes?" : "Reset votes"}
          </button>
          <button className="chip" onClick={onExit}>Leave booth</button>
        </div>
      </header>

      {data?.storage === "memory" && (
        <p className="admin-warn">
          ⚠️ Running on the in-memory store, so votes reset when the server restarts. Connect Upstash Redis before the party.
        </p>
      )}
      {error && <p className="admin-warn">{error}</p>}

      <nav className="admin-tabs" role="tablist">
        {(["totals", "trending", "recent", "guests"] as Tab[]).map((t) => (
          <button key={t} role="tab" aria-selected={tab === t} className={`jb-key ${tab === t ? "down" : ""}`} onClick={() => setTab(t)}>
            {{ totals: "📊 Totals", trending: "🔥 Trending", recent: "🕒 Recent", guests: "🎟 Guests" }[t]}
          </button>
        ))}
      </nav>

      <section className="admin-panel">
        {tab === "totals" &&
          totals.map(({ album, n }, i) => (
            <div className="bar-row" key={album.id}>
              <span className="rank">{i + 1}</span>
              <img src={coverUrl(album.id)} alt="" />
              <div className="bar-body">
                <div className="bar-label">
                  <strong>{album.title}</strong> <span className="muted">· {album.artist} · {CODES[album.id]}</span>
                </div>
                <div className="bar"><div className="bar-fill" style={{ width: `${(n / maxTotal) * 100}%` }} /></div>
              </div>
              <span className="bar-num">{n}</span>
            </div>
          ))}

        {tab === "trending" &&
          (data?.trending.length ? (
            <>
              <p className="muted small">Recent votes weigh more (20-minute half-life). This is what drives the guests' flames.</p>
              {data.trending.map((t, i) => {
                const album = byId.get(t.albumId);
                if (!album) return null;
                return (
                  <div className="bar-row" key={t.albumId}>
                    <span className="rank">{i + 1}</span>
                    <img src={coverUrl(album.id)} alt="" />
                    <div className="bar-body">
                      <div className="bar-label"><strong>{album.title}</strong> <span className="muted">· {album.artist}</span></div>
                      <div className="bar hot"><div className="bar-fill" style={{ width: `${(t.score / maxScore) * 100}%` }} /></div>
                    </div>
                    <span className="bar-num">{t.score.toFixed(1)}</span>
                  </div>
                );
              })}
            </>
          ) : (
            <p className="empty">Nothing's trending yet.</p>
          ))}

        {tab === "recent" &&
          (data?.events.length ? (
            <ul className="event-list">
              {data.events.map((e, i) => (
                <li key={`${e.at}-${i}`} className={e.action}>
                  <span className="ev-icon">{e.action === "add" ? "🪙" : "↩️"}</span>
                  <span className="ev-text">
                    <strong>{e.name}</strong> {e.action === "add" ? "picked" : "took back"}{" "}
                    <em>{byId.get(e.albumId)?.title ?? e.albumId}</em>
                  </span>
                  <span className="muted small" title={new Date(e.at).toLocaleString()}>{timeAgo(e.at)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">No votes yet. Go mingle. 🍹</p>
          ))}

        {tab === "guests" &&
          (data?.guests.length ? (
            <ul className="guest-list">
              {data.guests.map((g) => (
                <li key={g.id}>
                  <div>
                    <strong>{g.name}</strong>
                    <span className="muted small"> · joined {timeAgo(g.joinedAt)}</span>
                  </div>
                  <div className="guest-picks">
                    {g.picks.length ? (
                      g.picks.map((id) => <img key={id} src={coverUrl(id)} alt={byId.get(id)?.title} title={byId.get(id)?.title} />)
                    ) : (
                      <span className="muted small">no picks yet</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="empty">Guest list is empty.</p>
          ))}
      </section>
      <Footer />
    </main>
  );
}

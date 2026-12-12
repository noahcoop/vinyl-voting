import { useRef, useState } from "react";
import Footer from "./Footer";
import { ApiError, api, session } from "../api";
import { burst, sfx, shake } from "../fx";

const PLACEHOLDERS = ["DJ Your Name", "Funky Fresh Fran", "Sir Spins-a-Lot", "Vinyl Vicky", "Needle Drop Ned"];

type Props = { onGuest: (name: string) => void; onAdmin: (pw: string) => void };

export default function NameGate({ onGuest, onAdmin }: Props) {
  const [name, setName] = useState(session.name ?? "");
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardRef = useRef<HTMLFormElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const [placeholder] = useState(() => PLACEHOLDERS[Math.floor(Math.random() * PLACEHOLDERS.length)]);

  // Secret door: typing "admin" turns the field into the host password box.
  const adminMode = name.trim().toLowerCase() === "admin";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      if (adminMode) {
        await api.adminLogin(pw);
        sfx.disco();
        onAdmin(pw);
      } else {
        const { token, voter } = await api.join(name);
        session.save(token, voter.name);
        sfx.coin();
        burst(cardRef.current, true);
        onGuest(voter.name);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't reach the jukebox. Try again!");
      sfx.nope();
      shake(cardRef.current);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="gate">
      <form ref={cardRef} className={`gate-card ${adminMode ? "is-admin" : ""}`} onSubmit={submit}>
        <div className="gate-lights" aria-hidden>
          {Array.from({ length: 14 }, (_, i) => <i key={i} style={{ animationDelay: `${i * 0.1}s` }} />)}
        </div>
        <div className="gate-disc" aria-hidden>
          <div className="gate-disc-label">💿</div>
        </div>
        <h1 className="neon-title">
          <span>Party</span>
          <span>Jukebox</span>
        </h1>
        <p className="collection">Noah &amp; Jake's joint record collection</p>
        <p className="gate-sub">
          {adminMode ? "🕶️ Ah, the host has arrived." : "Sign the guest list, grab your quarters, pick the tunes."}
        </p>

        <label className="field">
          <span className="field-label">{adminMode ? "Name" : "What do we call you?"}</span>
          <div className="input-wrap">
            <input
              ref={nameRef}
              autoFocus
              value={name}
              maxLength={32}
              placeholder={placeholder}
              onChange={(e) => setName(e.target.value)}
              autoComplete="nickname"
              autoCapitalize="words"
              enterKeyHint={adminMode ? "next" : "go"}
            />
            {name && (
              <button
                type="button"
                className="clear-btn"
                aria-label="Clear name"
                onClick={() => {
                  setName("");
                  setPw("");
                  setError(null);
                  nameRef.current?.focus();
                }}
              >
                ✕
              </button>
            )}
          </div>
        </label>

        <div className={`pw-reveal ${adminMode ? "open" : ""}`}>
          <label className="field">
            <span className="field-label">🔐 Host password</span>
            <input
              type="password"
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              tabIndex={adminMode ? 0 : -1}
              autoComplete="current-password"
            />
          </label>
        </div>

        {error && <p className="gate-error" role="alert">{error}</p>}

        <button className="big-button" disabled={busy || !name.trim() || (adminMode && !pw)}>
          {busy ? "Warming up the tubes…" : adminMode ? "Enter the booth" : "Let me in 🎉"}
        </button>
      </form>
      <Footer />
    </main>
  );
}

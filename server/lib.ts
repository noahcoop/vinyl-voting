import { ALBUMS } from "../src/data/albums.js";
import type { ActiveVote } from "./store.js";

// ─── Tunables ────────────────────────────────────────────────────────
/** How many records each guest can have selected at once ("quarters"). */
export const QUARTERS = 5;
/** Trending decays with this half-life, so fresh votes matter more. */
export const TRENDING_HALF_LIFE_MIN = 120;

export const ALBUM_IDS = new Set(ALBUMS.map((a) => a.id));

// ─── HTTP helpers ────────────────────────────────────────────────────
export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store", ...headers },
  });

export const fail = (status: number, error: string) => json({ error }, status);

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  return (fwd?.split(",")[0] || req.headers.get("x-real-ip") || "local").trim();
}

export async function readBody<T>(req: Request): Promise<Partial<T>> {
  try {
    const text = await req.text();
    if (text.length > 2_000) return {};
    return JSON.parse(text);
  } catch {
    return {};
  }
}

// ─── Signed guest tokens ─────────────────────────────────────────────
// Token = base64url(payload).base64url(hmac). Guests can't mint voter IDs
// without going through /api/join (which is rate-limited per IP).
type TokenPayload = { id: string; name: string; iat: number };

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  Buffer.from(buf instanceof Uint8Array ? buf : new Uint8Array(buf)).toString("base64url");

let warnedSecret = false;
async function hmacKey() {
  let secret = process.env.SESSION_SECRET;
  if (!secret) {
    if (process.env.VERCEL) throw new Error("SESSION_SECRET must be set in production.");
    if (!warnedSecret) console.warn("[vinyl-voting] SESSION_SECRET not set — using an insecure dev secret.");
    warnedSecret = true;
    secret = "dev-only-insecure-secret";
  }
  return crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
    "verify",
  ]);
}

export async function signToken(p: TokenPayload): Promise<string> {
  const body = b64url(enc.encode(JSON.stringify(p)));
  const sig = await crypto.subtle.sign("HMAC", await hmacKey(), enc.encode(body));
  return `${body}.${b64url(sig)}`;
}

export async function readToken(req: Request): Promise<TokenPayload | null> {
  const auth = req.headers.get("authorization") ?? "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  try {
    const ok = await crypto.subtle.verify(
      "HMAC",
      await hmacKey(),
      Buffer.from(sig, "base64url"),
      enc.encode(body)
    );
    if (!ok) return null;
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

// ─── Admin auth ──────────────────────────────────────────────────────
export async function isAdmin(req: Request): Promise<boolean> {
  const expected = process.env.ADMIN_PASSWORD;
  const given = req.headers.get("x-admin-password") ?? "";
  if (!expected || !given) return false;
  // Constant-time compare via HMAC digests (equal length regardless of input).
  const key = await hmacKey();
  const [a, b] = await Promise.all([
    crypto.subtle.sign("HMAC", key, enc.encode(expected)),
    crypto.subtle.sign("HMAC", key, enc.encode(given)),
  ]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

// ─── Names ───────────────────────────────────────────────────────────
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const name = raw
    .normalize("NFKC")
    .replace(/<[^>]*>/g, "") // tags
    .replace(/[\p{C}<>]/gu, "") // control chars & stray angle brackets
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 32);
  return name.length >= 1 ? name : null;
}

// ─── Trending ────────────────────────────────────────────────────────
/** Exponentially-decayed score per album: recent votes count more. */
export function trendingScores(votes: ActiveVote[], now = Date.now()) {
  const lambda = Math.LN2 / (TRENDING_HALF_LIFE_MIN * 60_000);
  const scores = new Map<string, number>();
  for (const v of votes) {
    scores.set(v.albumId, (scores.get(v.albumId) ?? 0) + Math.exp(-lambda * Math.max(0, now - v.at)));
  }
  return [...scores.entries()]
    .map(([albumId, score]) => ({ albumId, score }))
    .filter((s) => s.score > 0.05)
    .sort((a, b) => b.score - a.score);
}

/**
 * What guests see: a ranked shortlist with a "heat" level (1–3 flames),
 * never the raw counts.
 */
export function publicTrending(votes: ActiveVote[]) {
  return trendingScores(votes)
    .slice(0, 5)
    .map((t, i) => ({ albumId: t.albumId, heat: i === 0 ? 3 : i < 3 ? 2 : 1 }));
}

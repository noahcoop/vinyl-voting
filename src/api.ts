export type Trending = { albumId: string; heat: 1 | 2 | 3 };
export type TickerItem = { name: string; albumId: string; at: number; mine: boolean };
export type PublicState = { quarters: number; myVotes: string[]; trending: Trending[]; ticker: TickerItem[] };

export type VoteEvent = { at: number; voterId: string; name: string; albumId: string; action: "add" | "remove" };
export type AdminState = {
  storage: "redis" | "memory";
  totals: Record<string, number>;
  trending: { albumId: string; score: number }[];
  events: VoteEvent[];
  guests: { id: string; name: string; joinedAt: number; picks: string[] }[];
};

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

// ── Local persistence (wrapped: private mode can throw) ──
const safe = {
  get: (s: Storage, k: string) => { try { return s.getItem(k); } catch { return null; } },
  set: (s: Storage, k: string, v: string) => { try { s.setItem(k, v); } catch {} },
  del: (s: Storage, k: string) => { try { s.removeItem(k); } catch {} },
};

export const session = {
  get token() { return safe.get(localStorage, "vv:token"); },
  get name() { return safe.get(localStorage, "vv:name"); },
  save(token: string, name: string) { safe.set(localStorage, "vv:token", token); safe.set(localStorage, "vv:name", name); },
  clear() { safe.del(localStorage, "vv:token"); },
  get adminPw() { return safe.get(sessionStorage, "vv:admin"); },
  set adminPw(v: string | null) { v ? safe.set(sessionStorage, "vv:admin", v) : safe.del(sessionStorage, "vv:admin"); },
  pref: (k: string) => safe.get(localStorage, `vv:pref:${k}`),
  setPref: (k: string, v: string) => safe.set(localStorage, `vv:pref:${k}`, v),
};

async function call<T>(path: string, init: RequestInit = {}, extraHeaders: Record<string, string> = {}): Promise<T> {
  const headers: Record<string, string> = { "content-type": "application/json", ...extraHeaders };
  const token = session.token;
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(path, { ...init, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error ?? "Something scratched the record. Try again!");
  return data as T;
}

export const api = {
  join: (name: string) =>
    call<{ token: string; voter: { id: string; name: string } }>("/api/join", { method: "POST", body: JSON.stringify({ name }) }),
  state: () => call<PublicState>("/api/state"),
  vote: (albumId: string, action: "add" | "remove") =>
    call<{ myVotes: string[] }>("/api/vote", { method: "POST", body: JSON.stringify({ albumId, action }) }),
  adminLogin: (pw: string) =>
    call<{ ok: true }>("/api/admin", { method: "POST", body: JSON.stringify({ action: "login" }) }, { "x-admin-password": pw }),
  adminState: (pw: string) => call<AdminState>("/api/admin", {}, { "x-admin-password": pw }),
  adminReset: (pw: string) =>
    call<{ ok: true }>("/api/admin", { method: "POST", body: JSON.stringify({ action: "reset" }) }, { "x-admin-password": pw }),
};

export function timeAgo(at: number, now = Date.now()) {
  const s = Math.max(0, Math.round((now - at) / 1000));
  if (s < 10) return "just now";
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return `${h}h ago`;
}

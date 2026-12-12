import { Redis } from "@upstash/redis";

export type Voter = { id: string; name: string; createdAt: number };
export type ActiveVote = { voterId: string; albumId: string; at: number };
export type VoteEvent = {
  at: number;
  voterId: string;
  name: string;
  albumId: string;
  action: "add" | "remove";
};
export type AddResult = "ok" | "duplicate" | "limit";

export interface Store {
  kind: "redis" | "memory";
  saveVoter(v: Voter): Promise<void>;
  listVoters(): Promise<Voter[]>;
  /** Atomically-enough adds a vote, enforcing the per-voter cap. */
  addVote(voterId: string, albumId: string, at: number, cap: number): Promise<AddResult>;
  removeVote(voterId: string, albumId: string): Promise<boolean>;
  votesFor(voterId: string): Promise<string[]>;
  allVotes(): Promise<ActiveVote[]>;
  pushEvent(e: VoteEvent): Promise<void>;
  recentEvents(limit: number): Promise<VoteEvent[]>;
  /** Fixed-window rate limiter. Returns true if the request is allowed. */
  hit(key: string, limit: number, windowSec: number): Promise<boolean>;
  resetVotes(): Promise<void>;
}

const MAX_EVENTS = 5000;

// ─── Redis (Upstash, over HTTP — works great in serverless) ───────────
/**
 * With automaticDeserialization off, HGETALL comes back as Redis's raw flat
 * [field, value, field, value, …] array (or null), not an object. Normalize it.
 */
async function hgetallStrings(redis: Redis, key: string): Promise<Record<string, string>> {
  const raw = (await redis.hgetall(key)) as unknown;
  if (!raw) return {};
  if (Array.isArray(raw)) {
    const out: Record<string, string> = {};
    for (let i = 0; i + 1 < raw.length; i += 2) out[String(raw[i])] = String(raw[i + 1]);
    return out;
  }
  return Object.fromEntries(
    Object.entries(raw as Record<string, unknown>).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])
  );
}

function redisStore(redis: Redis): Store {
  const K = {
    voters: "vv:voters", // hash voterId → JSON Voter
    mine: (id: string) => `vv:mine:${id}`, // hash albumId → timestamp
    all: "vv:all", // hash "voterId|albumId" → timestamp
    events: "vv:events", // list of JSON VoteEvent, newest first
    rl: (k: string, w: number) => `vv:rl:${k}:${w}`,
  };
  return {
    kind: "redis",
    async saveVoter(v) {
      await redis.hset(K.voters, { [v.id]: JSON.stringify(v) });
    },
    async listVoters() {
      const all = await hgetallStrings(redis, K.voters);
      return Object.values(all).flatMap((s) => {
        try {
          return [JSON.parse(s) as Voter];
        } catch {
          return []; // skip a corrupt row rather than take down the admin view
        }
      });
    },
    async addVote(voterId, albumId, at, cap) {
      const created = await redis.hsetnx(K.mine(voterId), albumId, String(at));
      if (!created) return "duplicate";
      // Check after insert so two racing requests can't both sneak past the cap.
      const count = await redis.hlen(K.mine(voterId));
      if (count > cap) {
        await redis.hdel(K.mine(voterId), albumId);
        return "limit";
      }
      await redis.hset(K.all, { [`${voterId}|${albumId}`]: String(at) });
      return "ok";
    },
    async removeVote(voterId, albumId) {
      const removed = await redis.hdel(K.mine(voterId), albumId);
      if (!removed) return false;
      await redis.hdel(K.all, `${voterId}|${albumId}`);
      return true;
    },
    async votesFor(voterId) {
      return (await redis.hkeys(K.mine(voterId))) ?? [];
    },
    async allVotes() {
      const all = await hgetallStrings(redis, K.all);
      return Object.entries(all).map(([k, at]) => {
        const [voterId, albumId] = k.split("|");
        return { voterId, albumId, at: Number(at) };
      });
    },
    async pushEvent(e) {
      const p = redis.pipeline();
      p.lpush(K.events, JSON.stringify(e));
      p.ltrim(K.events, 0, MAX_EVENTS - 1);
      await p.exec();
    },
    async recentEvents(limit) {
      const raw = await redis.lrange<string>(K.events, 0, limit - 1);
      return raw.map((s) => JSON.parse(s) as VoteEvent);
    },
    async hit(key, limit, windowSec) {
      const w = Math.floor(Date.now() / 1000 / windowSec);
      const k = K.rl(key, w);
      const p = redis.pipeline();
      p.incr(k);
      p.expire(k, windowSec + 5);
      const [n] = (await p.exec()) as [number, number];
      return n <= limit;
    },
    async resetVotes() {
      const voterIds = (await redis.hkeys(K.voters)) ?? [];
      const keys = [K.all, K.events, ...voterIds.map(K.mine)];
      // DEL accepts many keys; chunk to keep requests small.
      for (let i = 0; i < keys.length; i += 200) await redis.del(...keys.slice(i, i + 200));
    },
  };
}

// ─── In-memory (local dev / fallback) ──────────────────────────────────
function memoryStore(): Store {
  const voters = new Map<string, Voter>();
  const mine = new Map<string, Map<string, number>>();
  let events: VoteEvent[] = [];
  const rl = new Map<string, number>();
  const mineOf = (id: string) => {
    let m = mine.get(id);
    if (!m) mine.set(id, (m = new Map()));
    return m;
  };
  return {
    kind: "memory",
    async saveVoter(v) { voters.set(v.id, v); },
    async listVoters() { return [...voters.values()]; },
    async addVote(voterId, albumId, at, cap) {
      const m = mineOf(voterId);
      if (m.has(albumId)) return "duplicate";
      if (m.size >= cap) return "limit";
      m.set(albumId, at);
      return "ok";
    },
    async removeVote(voterId, albumId) { return mineOf(voterId).delete(albumId); },
    async votesFor(voterId) { return [...mineOf(voterId).keys()]; },
    async allVotes() {
      const out: ActiveVote[] = [];
      for (const [voterId, m] of mine) for (const [albumId, at] of m) out.push({ voterId, albumId, at });
      return out;
    },
    async pushEvent(e) { events.unshift(e); events.length = Math.min(events.length, MAX_EVENTS); },
    async recentEvents(limit) { return events.slice(0, limit); },
    async hit(key, limit, windowSec) {
      const k = `${key}:${Math.floor(Date.now() / 1000 / windowSec)}`;
      const n = (rl.get(k) ?? 0) + 1;
      rl.set(k, n);
      if (rl.size > 10_000) rl.clear();
      return n <= limit;
    },
    async resetVotes() { mine.clear(); events = []; },
  };
}

// Survive Vite HMR reloads in dev by stashing on globalThis.
const g = globalThis as unknown as { __vinylStore?: Store };

export function getStore(): Store {
  if (g.__vinylStore) return g.__vinylStore;
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) {
    g.__vinylStore = redisStore(new Redis({ url, token, automaticDeserialization: false }));
  } else {
    if (process.env.VERCEL) {
      console.warn("[vinyl-voting] No Redis configured — using in-memory store. Votes WILL be lost.");
    }
    g.__vinylStore = memoryStore();
  }
  return g.__vinylStore;
}

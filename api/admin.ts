// GET  /api/admin            (x-admin-password) → full dashboard data
// POST /api/admin {action:"reset"}              → clears all votes
import { getStore } from "../server/store.js";
import { ALBUM_IDS, clientIp, fail, isAdmin, json, readBody, trendingScores } from "../server/lib.js";

async function guard(req: Request) {
  const store = getStore();
  if (!(await store.hit(`admin:${clientIp(req)}`, 30, 60))) return fail(429, "Too many attempts.");
  if (!process.env.ADMIN_PASSWORD) return fail(500, "ADMIN_PASSWORD is not set on the server.");
  if (!(await isAdmin(req))) return fail(401, "Wrong password.");
  return null;
}

export async function GET(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  const store = getStore();
  const [votes, events, voters] = await Promise.all([
    store.allVotes(),
    store.recentEvents(500),
    store.listVoters(),
  ]);

  const totals: Record<string, number> = Object.fromEntries([...ALBUM_IDS].map((id) => [id, 0]));
  for (const v of votes) totals[v.albumId] = (totals[v.albumId] ?? 0) + 1;

  const names = new Map(voters.map((v) => [v.id, v.name]));
  const byVoter = new Map<string, string[]>();
  for (const v of votes) byVoter.set(v.voterId, [...(byVoter.get(v.voterId) ?? []), v.albumId]);

  return json({
    storage: store.kind,
    totals,
    trending: trendingScores(votes),
    events,
    guests: voters
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((v) => ({ id: v.id, name: names.get(v.id), joinedAt: v.createdAt, picks: byVoter.get(v.id) ?? [] })),
  });
}

export async function POST(req: Request) {
  const denied = await guard(req);
  if (denied) return denied;
  const { action } = await readBody<{ action: string }>(req);
  if (action === "reset") {
    await getStore().resetVotes();
    return json({ ok: true });
  }
  return json({ ok: true }); // "login" check: reaching here means the password was right
}

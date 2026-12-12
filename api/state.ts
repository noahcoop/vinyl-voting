// GET /api/state  (optional Bearer token) → what the jukebox screen needs.
// Never exposes vote totals: only a trending shortlist and a recent ticker.
import { getStore } from "../server/store.js";
import { QUARTERS, clientIp, fail, json, publicTrending, readToken } from "../server/lib.js";

export async function GET(req: Request) {
  const store = getStore();
  if (!(await store.hit(`state:${clientIp(req)}`, 600, 60))) return fail(429, "Slow down, DJ.");

  const me = await readToken(req);
  const [votes, events, mine] = await Promise.all([
    store.allVotes(),
    store.recentEvents(12),
    me ? store.votesFor(me.id) : Promise.resolve([] as string[]),
  ]);

  return json({
    quarters: QUARTERS,
    myVotes: mine,
    trending: publicTrending(votes),
    ticker: events
      .filter((e) => e.action === "add")
      .slice(0, 8)
      .map((e) => ({ name: e.name.split(" ")[0], albumId: e.albumId, at: e.at, mine: e.voterId === me?.id })),
  });
}

// POST /api/vote  { albumId, action: "add" | "remove" }  (Bearer token required)
import { getStore } from "../server/store.js";
import { ALBUM_IDS, QUARTERS, clientIp, fail, json, readBody, readToken } from "../server/lib.js";

export async function POST(req: Request) {
  const me = await readToken(req);
  if (!me) return fail(401, "Sign the guest list first!");

  const store = getStore();
  // Per-guest and per-IP throttles. Humans toggling records won't notice.
  const [perVoter, perIp] = await Promise.all([
    store.hit(`vote:v:${me.id}`, 20, 60),
    store.hit(`vote:ip:${clientIp(req)}`, 300, 60),
  ]);
  if (!perVoter || !perIp) return fail(429, "Easy there, button masher! Give it a few seconds.");

  const { albumId, action } = await readBody<{ albumId: string; action: string }>(req);
  if (typeof albumId !== "string" || !ALBUM_IDS.has(albumId)) return fail(400, "That record isn't in the crate.");
  if (action !== "add" && action !== "remove") return fail(400, "Unknown action.");

  const at = Date.now();
  if (action === "add") {
    const res = await store.addVote(me.id, albumId, at, QUARTERS);
    if (res === "limit") {
      return fail(409, `Out of quarters! Take one back to pick something else.`);
    }
    if (res === "ok") await store.pushEvent({ at, voterId: me.id, name: me.name, albumId, action });
  } else {
    const removed = await store.removeVote(me.id, albumId);
    if (removed) await store.pushEvent({ at, voterId: me.id, name: me.name, albumId, action });
  }
  return json({ myVotes: await store.votesFor(me.id) });
}

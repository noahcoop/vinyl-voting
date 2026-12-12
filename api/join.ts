// POST /api/join  { name }  →  { token, voter }
import { getStore } from "../server/store.js";
import { cleanName, clientIp, fail, json, readBody, signToken } from "../server/lib.js";

export async function POST(req: Request) {
  const store = getStore();
  // Generous: a whole party may share one Wi-Fi IP. This stops scripted
  // account-farming, not humans.
  if (!(await store.hit(`join:${clientIp(req)}`, 60, 3600))) {
    return fail(429, "Whoa, that's a lot of new guests from one place. Try again in a bit.");
  }
  const { name: raw } = await readBody<{ name: string }>(req);
  const name = cleanName(raw);
  if (!name) return fail(400, "Give us a name to put on the guest list!");
  if (name.toLowerCase() === "admin") return fail(400, "Nice try 😉");

  const voter = { id: crypto.randomUUID(), name, createdAt: Date.now() };
  await store.saveVoter(voter);
  const token = await signToken({ id: voter.id, name, iat: voter.createdAt });
  return json({ token, voter: { id: voter.id, name } });
}

# 🎶 Party Jukebox

Noah and Jake's joint record collection, as a whimsical jukebox where party guests drop (virtual) quarters on the records they want spun.
Guests see what's **trending** (🔥 flames and a marquee), never the raw totals. The host has the final say.

**Stack:** Vite + React (static frontend) · Vercel Functions (`/api`) · Upstash Redis (storage).

## Run locally

```bash
npm install
cp .env.example .env.local   # set ADMIN_PASSWORD; SESSION_SECRET is optional locally
npm run dev                  # http://localhost:5173 (also on your LAN IP, for testing on a phone)
```

Without Redis credentials, the API uses an in-memory store, so you can test everything locally.
Votes reset whenever the dev server restarts.

## Deploy (Vercel, about 5 minutes)

1. Push this repo to GitHub and **Import** it at vercel.com/new. It's detected as Vite, so keep the defaults.
2. **Storage:** in the project, go to *Storage → Create → Upstash for Redis* (free tier) and connect it to the project.
   That injects `KV_REST_API_URL` / `KV_REST_API_TOKEN` automatically.
3. **Env vars:** in *Settings → Environment Variables*, add:
   - `ADMIN_PASSWORD`: your host password
   - `SESSION_SECRET`: output of `openssl rand -base64 32`
4. Redeploy, then share the URL. 🎉

Before the party, open the Host Booth and make sure there's **no** "in-memory store" warning.

## How it works

| | |
|---|---|
| **Guests** | Enter a name, which is saved in localStorage so returning guests skip the step. The server issues an HMAC-signed token. |
| **Voting** | Each guest gets **5 quarters** and puts one per record. Taking a quarter back frees it up. |
| **Trending** | Active votes, exponentially decayed with a 20-minute half-life. Guests see a top-5 with 1–3 🔥 and no numbers. |
| **Host Booth** | Type `admin` as your name and a password field appears. It shows totals, trending scores, a recent-activity log, each guest's picks, and a reset button. |
| **Sorting** | Artist (default; A–Z, ignores "The", "A" and "Ms."), year (newest first), genre, or 🔥 hot. |

### Spam protection
- Voter IDs are server-issued and HMAC-signed, so they can't be forged or invented.
- The 5-quarter cap is enforced server-side (insert-then-check, so it's safe under concurrent requests).
- Rate limits:
  - 20 votes/min per guest
  - 300 votes/min per IP
  - 60 new guests/hour per IP (generous, because the whole party shares one Wi-Fi IP)
  - 30 admin attempts/min per IP
- Names are sanitized and capped at 32 characters. The name "admin" is reserved.
- The main remaining loophole: someone clearing their storage and rejoining for 5 more quarters. That's
  visible in the Host Booth's guest list, and you're the DJ anyway.

### Easter eggs
- Tap the **Party Jukebox** title 5× quickly for disco mode 🪩
- Records randomly get the wiggles
- Coin clinks and a record scratch, synthesized with WebAudio (🔊 toggle in the header)
- Live "Sam just picked GNX!" pop-ups when other guests vote

## Customizing
- **Records:** edit `src/data/albums.ts`, then run `npm run covers` to fetch art from the iTunes Search API (no key needed).
- **Quarters per guest / trending half-life:** see the constants at the top of `server/lib.ts`.

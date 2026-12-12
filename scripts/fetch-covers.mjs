#!/usr/bin/env node
// Downloads album cover art from the iTunes Search API (no API key needed)
// into public/covers/<id>.jpg. Re-run any time: `npm run covers`.
// Requires Node 22.6+ (runs the TS data file directly). Pass --force to re-download covers that already exist.
import { writeFile, mkdir, access } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const { ALBUMS: albums } = await import(path.join(root, "src/data/albums.ts"));
const outDir = path.join(root, "public/covers");
const force = process.argv.includes("--force");
const SIZE = 600;

await mkdir(outDir, { recursive: true });

const norm = (s) =>
  s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");

const getJSON = async (url) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${res.status} for ${url}`);
  return res.json();
};

async function findCover({ artist, album }) {
  // 1) Find the artist, 2) list their albums, 3) pick the closest title match.
  const artists = await getJSON(
    `https://itunes.apple.com/search?entity=musicArtist&country=US&limit=5&term=${encodeURIComponent(artist)}`
  );
  const target = norm(album);
  for (const a of artists.results) {
    const lookup = await getJSON(
      `https://itunes.apple.com/lookup?id=${a.artistId}&entity=album&limit=200&country=US`
    );
    const candidates = lookup.results
      .filter((r) => r.wrapperType === "collection")
      .map((r) => {
        const n = norm(r.collectionName.replace(/\s*[\(\[].*?[\)\]]/g, ""));
        let score = n === target ? 100 : n.startsWith(target) ? 60 : n.includes(target) ? 40 : 0;
        if (/deluxe|anniversary|edition|remaster/i.test(r.collectionName)) score -= 5;
        if (r.collectionExplicitness === "explicit") score += 1;
        return { r, score };
      })
      .filter((c) => c.score > 0)
      .sort((x, y) => y.score - x.score);
    if (candidates.length) return candidates[0].r;
  }
  return null;
}

let failed = 0;
for (const a of albums) {
  const file = path.join(outDir, `${a.id}.jpg`);
  if (!force) {
    try { await access(file); console.log(`✓ ${a.title} (cached)`); continue; } catch {}
  }
  try {
    const hit = await findCover(a.search);
    if (!hit) throw new Error("no match");
    const art = hit.artworkUrl100.replace(/\/\d+x\d+bb\./, `/${SIZE}x${SIZE}bb.`);
    const img = await fetch(art);
    if (!img.ok) throw new Error(`art ${img.status}`);
    await writeFile(file, Buffer.from(await img.arrayBuffer()));
    console.log(`✓ ${a.title} ← "${hit.collectionName}" (${hit.releaseDate?.slice(0, 4)}, ${hit.primaryGenreName})`);
  } catch (e) {
    failed++;
    console.warn(`✗ ${a.title}: ${e.message}`);
  }
  await new Promise((r) => setTimeout(r, 300)); // be polite to the API
}
if (failed) {
  console.warn(`\n${failed} cover(s) missing — the app falls back to a generated sleeve.`);
}

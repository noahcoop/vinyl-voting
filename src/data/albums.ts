export type Album = {
  id: string;
  title: string;
  artist: string;
  /** Used for A–Z sorting (drops "The", "A", "Ms."). */
  sortArtist: string;
  year: number;
  genre: string;
  /** Used by scripts/fetch-covers.mjs to find cover art on iTunes. */
  search: { artist: string; album: string };
};

export const ALBUMS: Album[] = [
  { id: "savage-mode", title: "Savage Mode", artist: "21 Savage & Metro Boomin", sortArtist: "21 savage", year: 2016, genre: "Hip-Hop", search: { artist: "21 Savage", album: "Savage Mode" } },
  { id: "savage-mode-ii", title: "Savage Mode II", artist: "21 Savage & Metro Boomin", sortArtist: "21 savage", year: 2020, genre: "Hip-Hop", search: { artist: "21 Savage", album: "Savage Mode II" } },
  { id: "clipse-lgsemo", title: "Let God Sort Em Out", artist: "Clipse", sortArtist: "clipse", year: 2025, genre: "Hip-Hop", search: { artist: "Clipse", album: "Let God Sort Em Out" } },
  { id: "getting-killed", title: "Getting Killed", artist: "Geese", sortArtist: "geese", year: 2025, genre: "Indie Rock", search: { artist: "Geese", album: "Getting Killed" } },
  { id: "late-registration", title: "Late Registration", artist: "Kanye West", sortArtist: "kanye west", year: 2005, genre: "Hip-Hop", search: { artist: "Kanye West", album: "Late Registration" } },
  { id: "damn", title: "DAMN.", artist: "Kendrick Lamar", sortArtist: "kendrick lamar", year: 2017, genre: "Hip-Hop", search: { artist: "Kendrick Lamar", album: "DAMN." } },
  { id: "gnx", title: "GNX", artist: "Kendrick Lamar", sortArtist: "kendrick lamar", year: 2024, genre: "Hip-Hop", search: { artist: "Kendrick Lamar", album: "GNX" } },
  { id: "this-is-happening", title: "This Is Happening", artist: "LCD Soundsystem", sortArtist: "lcd soundsystem", year: 2010, genre: "Electronic", search: { artist: "LCD Soundsystem", album: "This Is Happening" } },
  { id: "miseducation", title: "The Miseducation of Lauryn Hill", artist: "Ms. Lauryn Hill", sortArtist: "lauryn hill", year: 1998, genre: "R&B / Soul", search: { artist: "Lauryn Hill", album: "The Miseducation of Lauryn Hill" } },
  { id: "guts", title: "GUTS", artist: "Olivia Rodrigo", sortArtist: "olivia rodrigo", year: 2023, genre: "Pop", search: { artist: "Olivia Rodrigo", album: "GUTS" } },
  { id: "silk-sonic", title: "An Evening with Silk Sonic", artist: "Silk Sonic", sortArtist: "silk sonic", year: 2021, genre: "R&B / Soul", search: { artist: "Silk Sonic", album: "An Evening With Silk Sonic" } },
  { id: "currents", title: "Currents", artist: "Tame Impala", sortArtist: "tame impala", year: 2015, genre: "Psych Pop", search: { artist: "Tame Impala", album: "Currents" } },
  { id: "is-this-it", title: "Is This It", artist: "The Strokes", sortArtist: "strokes", year: 2001, genre: "Indie Rock", search: { artist: "The Strokes", album: "Is This It" } },
  { id: "low-end-theory", title: "The Low End Theory", artist: "A Tribe Called Quest", sortArtist: "tribe called quest", year: 1991, genre: "Hip-Hop", search: { artist: "A Tribe Called Quest", album: "The Low End Theory" } },
  { id: "cmiygl", title: "Call Me If You Get Lost", artist: "Tyler, The Creator", sortArtist: "tyler the creator", year: 2021, genre: "Hip-Hop", search: { artist: "Tyler, The Creator", album: "Call Me If You Get Lost" } },
  { id: "divine-feminine", title: "The Divine Feminine", artist: "Mac Miller", sortArtist: "mac miller", year: 2016, genre: "Hip-Hop", search: { artist: "Mac Miller", album: "The Divine Feminine" } },
  { id: "forest-hills-drive", title: "2014 Forest Hills Drive", artist: "J. Cole", sortArtist: "j. cole", year: 2014, genre: "Hip-Hop", search: { artist: "J. Cole", album: "2014 Forest Hills Drive" } },
  { id: "college-dropout", title: "The College Dropout", artist: "Kanye West", sortArtist: "kanye west", year: 2004, genre: "Hip-Hop", search: { artist: "Kanye West", album: "The College Dropout" } },
];

/** Jukebox selection codes (A1…B7), assigned once in A–Z order so they never shuffle. */
export const CODES: Record<string, string> = Object.fromEntries(
  ALBUMS.map((a, i) => [a.id, `${"ABC"[Math.floor(i / 8)]}${(i % 8) + 1}`])
);

export const coverUrl = (id: string) => `/covers/${id}.jpg`;

// The public download count on the homepage: GitHub's own download counts
// for every CartoVox release, installers only, cumulative across releases.
// It counts files fetched, so in-app updates on Windows and Linux (which
// download the same installer) are included; the page says so.
//
// GitHub allows 60 unauthenticated API calls an hour per IP address, and
// Cloudflare's workers share their outgoing addresses, so an anonymous call
// from here is usually refused. Three layers keep the number on the page:
//   1. With a GITHUB_TOKEN secret (a fine-grained token with read-only access
//      to public repositories), the call is authenticated: 5,000 an hour.
//   2. Every good count is kept in D1, and a refused call serves that.
//   3. Before any good count, the snapshot in download-snapshot.json, taken
//      by tools/build-download-snapshot.py at each site release, is served.
// Counts only grow, so whichever source has the largest total wins.
import SNAPSHOT from './download-snapshot.json' with { type: 'json' };

export const PUBLIC_DOWNLOADS_PATH = /^\/downloads\.json$/;

const RELEASES = 'https://api.github.com/repos/harsit14/cartovox-releases/releases';
const PAGE_SIZE = 100;
const MAX_PAGES = 5;
const CACHE_SECONDS = 3600;
const STALE_CACHE_SECONDS = 600;
const KEYS = ['total', 'windows', 'macos', 'linux'];

const SCHEMA = `CREATE TABLE IF NOT EXISTS public_download_counts (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  total INTEGER NOT NULL, windows INTEGER NOT NULL, macos INTEGER NOT NULL, linux INTEGER NOT NULL,
  updated TEXT NOT NULL)`;

// Which platform an installer is for, or null for files that are not one
// (update manifests, checksums, the Mac in-app update archive).
export function platformOf(name) {
  if (name === 'cartovox-update.json' || /^SHA256SUMS/i.test(name) || /-update\.zip$/.test(name)) return null;
  if (/Windows/.test(name)) return 'windows';
  if (/macOS/.test(name)) return 'macos';
  if (/Linux/.test(name)) return 'linux';
  return null;
}

export function tally(releases) {
  const counts = { total: 0, windows: 0, macos: 0, linux: 0 };
  for (const release of Array.isArray(releases) ? releases : []) {
    for (const asset of release?.assets || []) {
      const platform = platformOf(String(asset?.name || ''));
      const count = Number(asset?.download_count);
      if (!platform || !Number.isFinite(count) || count < 0) continue;
      counts[platform] += count;
      counts.total += count;
    }
  }
  return counts;
}

// A count is usable when every field is a non-negative whole number and
// something has been downloaded.
export function usable(counts) {
  return Boolean(counts)
    && KEYS.every((key) => Number.isInteger(Number(counts[key])) && Number(counts[key]) >= 0)
    && Number(counts.total) > 0;
}

// Of several counts, the usable one with the largest total, or null.
export function largest(...counts) {
  let best = null;
  for (const candidate of counts) {
    if (usable(candidate) && (!best || Number(candidate.total) > Number(best.total))) best = candidate;
  }
  return best;
}

function body(counts, extra) {
  const out = { source: 'github', updated: counts.updated || null, ...extra };
  for (const key of KEYS) out[key] = Number(counts[key]);
  return out;
}

function reply(payload, status = 200, maxAge = CACHE_SECONDS) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${status === 200 ? maxAge : 60}`,
    },
  });
}

async function fromGitHub(fetcher, token) {
  const headers = { 'user-agent': 'cartovox.org', accept: 'application/vnd.github+json' };
  if (token) headers.authorization = `Bearer ${token}`;
  const releases = [];
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const response = await fetcher(`${RELEASES}?per_page=${PAGE_SIZE}&page=${page}`, { headers });
    if (!response.ok) throw new Error(`GitHub ${response.status}`);
    const batch = await response.json();
    if (!Array.isArray(batch)) throw new Error('GitHub sent no release list');
    releases.push(...batch);
    if (batch.length < PAGE_SIZE) break;
  }
  return { ...tally(releases), updated: new Date().toISOString() };
}

async function remembered(db) {
  if (!db) return null;
  try {
    await db.prepare(SCHEMA).run();
    return await db.prepare('SELECT total, windows, macos, linux, updated FROM public_download_counts WHERE id = 1').first();
  } catch (error) {
    console.error('remembered download count unavailable', String(error));
    return null;
  }
}

async function remember(db, counts) {
  if (!db) return;
  try {
    await db.prepare(SCHEMA).run();
    // A smaller count never replaces a larger one.
    await db.prepare(`INSERT INTO public_download_counts (id, total, windows, macos, linux, updated)
      VALUES (1, ?1, ?2, ?3, ?4, ?5)
      ON CONFLICT (id) DO UPDATE SET total = excluded.total, windows = excluded.windows,
        macos = excluded.macos, linux = excluded.linux, updated = excluded.updated
      WHERE excluded.total >= public_download_counts.total`)
      .bind(counts.total, counts.windows, counts.macos, counts.linux, counts.updated).run();
  } catch (error) {
    console.error('could not remember the download count', String(error));
  }
}

function later(ctx, promise) {
  if (ctx?.waitUntil) ctx.waitUntil(promise);
  else return promise;
  return undefined;
}

export async function handlePublicDownloads(request, ctx, env = {}, fetcher = fetch,
  cache = globalThis.caches?.default, snapshot = SNAPSHOT) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply({ error: 'Not found.' }, 404);
  const key = new Request(new URL('/downloads.json', request.url).toString(), { method: 'GET' });
  const hit = cache ? await cache.match(key).catch(() => null) : null;
  if (hit) return hit;

  const db = env?.DB;
  let live = null;
  try {
    live = await fromGitHub(fetcher, env?.GITHUB_TOKEN);
  } catch (error) {
    console.error('live download count unavailable', String(error));
  }
  const saved = await remembered(db);

  let response;
  if (usable(live)) {
    // A live count below the remembered one (a deleted release, say) still
    // shows the remembered total, so the number on the page never drops.
    const best = largest(live, saved, snapshot);
    response = reply(body(best));
    if (best === live) await later(ctx, remember(db, live));
  } else {
    const best = largest(saved, snapshot);
    if (!best) return reply({ error: 'The download count is unavailable right now.' }, 503);
    response = reply(body(best, { stale: true }), 200, STALE_CACHE_SECONDS);
  }
  if (cache) await later(ctx, cache.put(key, response.clone()).catch(() => {}));
  return response;
}

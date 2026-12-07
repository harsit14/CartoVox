// The public download count on the homepage: GitHub's own download counts
// for every CartoVox release, installers only, cached for an hour so the
// GitHub API is asked at most once an hour per Cloudflare location.
// It counts files fetched, so in-app updates on Windows and Linux (which
// download the same installer) are included; the page says so.
export const PUBLIC_DOWNLOADS_PATH = /^\/downloads\.json$/;

const RELEASES = 'https://api.github.com/repos/harsit14/cartovox-releases/releases?per_page=100';
const CACHE_SECONDS = 3600;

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

function reply(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${status === 200 ? CACHE_SECONDS : 60}`,
    },
  });
}

export async function handlePublicDownloads(request, ctx, fetcher = fetch, cache = globalThis.caches?.default) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return reply({ error: 'Not found.' }, 404);
  const key = new Request(new URL('/downloads.json', request.url).toString(), { method: 'GET' });
  const hit = cache ? await cache.match(key).catch(() => null) : null;
  if (hit) return hit;
  let counts;
  try {
    const response = await fetcher(RELEASES, {
      headers: { 'user-agent': 'cartovox.org', accept: 'application/vnd.github+json' },
    });
    if (!response.ok) throw new Error(`GitHub ${response.status}`);
    counts = tally(await response.json());
  } catch (error) {
    console.error('download count unavailable', String(error));
    return reply({ error: 'The download count is unavailable right now.' }, 503);
  }
  const fresh = reply({ ...counts, source: 'github', updated: new Date().toISOString() });
  if (cache) ctx?.waitUntil?.(cache.put(key, fresh.clone()).catch(() => {}));
  return fresh;
}

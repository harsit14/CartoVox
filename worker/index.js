// cartovox.org: the static site, plus the Delta service CartoVox's Delta
// builds talk to. Guide media also reaches this script for byte-range playback,
// download links (/get/…, /download, /beta) to be counted before they redirect
// to GitHub, and the owner's count of them at /stats/downloads (downloads.js);
// other static files are served straight from the assets.
// The service itself is copied from the app repository by
// tools/sync-delta-service.py; never edit worker/delta/ by hand.
import { handle } from './delta/service.js';
import { serveGuideVideo } from './media.js';
import { DOWNLOAD_PATH, STATS_PATH, handleDownload, handleStats } from './downloads.js';
import { PUBLIC_DOWNLOADS_PATH, handlePublicDownloads } from './public-downloads.js';

const SERVICE = /^\/(v1(\/|$)|admin(\/|$))/;

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (SERVICE.test(path)) return handle(request, env);
    if (DOWNLOAD_PATH.test(path)) return handleDownload(request, env, ctx);
    if (STATS_PATH.test(path)) return handleStats(request, env);
    if (PUBLIC_DOWNLOADS_PATH.test(path)) return handlePublicDownloads(request, ctx, env);
    if (/^\/media\/guides\/[^/]+\/[^/]+\.mp4$/.test(path)) return serveGuideVideo(request, env.ASSETS, ctx);
    return env.ASSETS.fetch(request);
  },
};

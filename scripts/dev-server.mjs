// The dev server of this checkout, if one runs: Astro records it in .astro/dev.json.
import { readFileSync } from 'node:fs';
import { root } from './content.mjs';

/** @returns {{ url: string, pid: number } | undefined} the running server, its url without a trailing slash */
export function runningServer() {
  try {
    const { url, pid } = JSON.parse(readFileSync(new URL('.astro/dev.json', root), 'utf8'));
    process.kill(pid, 0);
    return { url: String(url).replace(/\/$/, ''), pid };
  } catch {
    return undefined;
  }
}

/** The drafts viewer's address: VIZ_DRAFTS_URL, else the running server's, else undefined. */
export function draftsViewer() {
  if (process.env.VIZ_DRAFTS_URL) return process.env.VIZ_DRAFTS_URL;
  const running = runningServer();
  return running && `${running.url}/drafts/`;
}

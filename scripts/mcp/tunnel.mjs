// A Cloudflare quick tunnel to the MCP server, for `mise run dev tunnel`: web chats
// reach the server from their own machines, so it needs a public HTTPS address.
// The address changes on every start. As in ../schule.theadoc/dev/run.sh.
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

/**
 * Starts cloudflared towards a local port and resolves with its public URL.
 * @param {number} port
 * @returns {Promise<{ url: string, child: import('node:child_process').ChildProcess }>}
 */
export function startTunnel(port) {
  return new Promise((resolve, reject) => {
    // An empty config keeps a named-tunnel ~/.cloudflared/config.yml out of the way.
    const child = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--config', '/dev/null', '--url', `http://127.0.0.1:${port}`],
      { stdio: ['ignore', 'pipe', 'pipe'] });
    let log = '';
    const timer = setTimeout(() => { child.kill(); reject(new Error(`cloudflared gave no address in 30 s:\n${log.slice(-2000)}`)); }, 30_000);
    const read = (/** @type {Buffer} */ chunk) => {
      log += chunk;
      const url = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/.exec(log)?.[0];
      if (url) {
        clearTimeout(timer);
        child.stdout?.off('data', read);
        child.stderr?.off('data', read);
        // Keep draining its output so it never blocks on a full pipe.
        child.stdout?.resume();
        child.stderr?.resume();
        resolve({ url, child });
      }
    };
    child.stdout?.on('data', read);
    child.stderr?.on('data', read);
    child.on('error', error => {
      clearTimeout(timer);
      reject(/** @type {NodeJS.ErrnoException} */ (error).code === 'ENOENT'
        ? new Error('cloudflared is not installed: https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/downloads/')
        : error);
    });
    child.on('exit', code => { clearTimeout(timer); reject(new Error(`cloudflared exited (${code}):\n${log.slice(-2000)}`)); });
  });
}

/**
 * Waits until `url` answers from the internet. New quick-tunnel names take a few
 * seconds to appear in DNS; resolving over Cloudflare's DoH keeps a local resolver
 * from caching the early "no such host".
 * @param {string} url an address on the tunnel
 * @param {number} [seconds]
 */
export async function waitReachable(url, seconds = 90) {
  for (let i = 0; i < seconds; i++) {
    try {
      const { stdout } = await run('curl', ['-s', '-o', '/dev/null', '-w', '%{http_code}', '--max-time', '5', '--doh-url', 'https://1.1.1.1/dns-query', url]);
      if (/^[2-4]\d\d$/.test(stdout) && stdout !== '404') return true;
    } catch { /* not yet */ }
    await new Promise(resolve => setTimeout(resolve, 1000));
  }
  return false;
}

/** Copies text to the clipboard with whatever tool there is; false if none. @param {string} text */
export async function copy(text) {
  for (const [command, ...args] of [['wl-copy'], ['xclip', '-selection', 'clipboard'], ['xsel', '--clipboard', '--input'], ['pbcopy']]) {
    const found = await run('sh', ['-c', `command -v ${command}`]).then(() => true, () => false);
    if (!found) continue;
    // xclip and wl-copy stay in the background to serve the clipboard.
    const child = spawn(command, args, { stdio: ['pipe', 'ignore', 'ignore'], detached: true });
    child.on('error', () => {});
    child.stdin.end(text);
    child.unref();
    return true;
  }
  return false;
}

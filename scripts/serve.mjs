// Serves dist/ for the headless checks and screenshots, as a static host would:
// /q/<id>/ is /q/<id>/index.html. /harness.html holds one frame for the smoke test.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';

const dist = new URL('../dist/', import.meta.url);
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.xml': 'application/xml',
};

const harness = `<!doctype html><link rel="icon" href="data:,"><body style="margin:0"><iframe id="frame" sandbox="allow-scripts" style="width:420px;height:270px;border:0"></iframe>
<script>window.messages=[];addEventListener('message',e=>{if(e.source===frame.contentWindow)messages.push(e.data)});
window.send=m=>frame.contentWindow.postMessage(m,'*');</script>`;

/** Starts the server on a free port. @param {URL} [folder] what to serve, dist/ by default */
export async function serve(folder = dist) {
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname);
    if (path === '/harness.html') {
      response.writeHead(200, { 'content-type': 'text/html' });
      response.end(harness);
      return;
    }
    const file = path.endsWith('/') ? `${path}index.html` : path;
    try {
      const body = await readFile(new URL(`.${file}`, folder));
      response.writeHead(200, { 'content-type': types[/** @type {keyof typeof types} */ (extname(file))] ?? 'application/octet-stream' });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(undefined)));
  const address = server.address();
  const origin = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
  return { origin, close: () => server.close() };
}

/** Headless Chrome with software WebGL, so three.js vizzes run. CHROME_PATH picks a browser; otherwise the installed Chrome. */
export async function launch() {
  const { chromium } = await import('playwright-core');
  const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  return chromium.launch(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH, args }
    : { channel: 'chrome', args });
}

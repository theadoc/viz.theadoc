import { watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import react from '@astrojs/react';
import sitemap from '@astrojs/sitemap';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'astro/config';
import { buildVizzes } from './scripts/build-vizzes.mjs';

/** In dev, rebuilds the viz frames and graph when content changes, then reloads. */
function vizzes() {
  return /** @type {import('vite').Plugin} */ ({
    name: 'vizzes',
    apply: 'serve',
    configureServer(server) {
      /** @type {ReturnType<typeof setTimeout> | undefined} */
      let timer;
      const rebuild = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          try {
            await buildVizzes();
            server.ws.send({ type: 'full-reload' });
          } catch (error) {
            server.config.logger.error(String(/** @type {Error} */ (error).message));
          }
        }, 100);
      };
      for (const folder of ['vizzes', 'questions', 'lib', 'frame']) {
        watch(fileURLToPath(new URL(folder, import.meta.url)), { recursive: true }, rebuild);
      }
      // Vite learns of new public files from its watcher, which ignores public/, so
      // a viz added while the server runs would be a 404: serve frames from disk.
      server.middlewares.use('/frames/', (request, response, next) => {
        const name = (request.url ?? '').split(/[?#]/)[0].slice(1);
        if (!/^[a-z0-9-]+\.html$/.test(name)) return next();
        readFile(new URL(`public/frames/${name}`, import.meta.url)).then(
          html => response.writeHead(200, { 'content-type': 'text/html' }).end(html),
          () => next(),
        );
      });
    },
  });
}

export default defineConfig({
  site: 'https://viz.theadoc.de',
  integrations: [react(), sitemap()],
  vite: {
    plugins: [tailwindcss(), vizzes()],
    server: { watch: { ignored: ['**/public/**'] } },
  },
});

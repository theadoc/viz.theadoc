import { watch } from 'node:fs';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { buildVizzes } from './scripts/build-vizzes.mjs';

/** In dev, rebuilds the viz frames and graph when content changes, then reloads. */
function vizzes(): Plugin {
  return {
    name: 'vizzes',
    apply: 'serve',
    configureServer(server) {
      if (process.env.VITEST) return;
      let timer: ReturnType<typeof setTimeout> | undefined;
      const rebuild = () => {
        clearTimeout(timer);
        timer = setTimeout(async () => {
          try {
            await buildVizzes();
            server.ws.send({ type: 'full-reload' });
          } catch (error) {
            server.config.logger.error(String((error as Error).message));
          }
        }, 100);
      };
      for (const folder of ['vizzes', 'questions', 'lib', 'frame']) {
        watch(fileURLToPath(new URL(folder, import.meta.url)), { recursive: true }, rebuild);
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), vizzes()],
  server: { watch: { ignored: ['**/public/**'] } },
});

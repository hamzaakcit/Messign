import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, searchForWorkspaceRoot } from 'vite';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig(({ command }) => {
  if (command !== 'serve') throw new Error('The design gallery is a local development entry.');

  return {
    root,
    cacheDir: fileURLToPath(new URL('../../../node_modules/.vite-design-gallery', import.meta.url)),
    resolve: { alias: { '@': fileURLToPath(new URL('../../', import.meta.url)) } },
    publicDir: false,
    envPrefix: 'MESSIGN_DESIGN_GALLERY_',
    css: { postcss: { plugins: [] } },
    plugins: [react(), {
      name: 'design-gallery-response-headers',
      configureServer(server) {
        server.middlewares.use((_request, response, next) => {
          response.setHeader('X-Robots-Tag', 'noindex, nofollow');
          next();
        });
      },
    }],
    server: {
      host: '127.0.0.1',
      port: 4177,
      strictPort: true,
      cors: false,
      fs: { allow: [searchForWorkspaceRoot(root)] },
    },
  };
});

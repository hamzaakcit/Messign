import { fileURLToPath } from 'node:url';
import tailwind from 'tailwindcss';
import { defineConfig } from 'vite';
import gallery from './vite.config';

export default defineConfig(async (environment) => {
  const config = await (typeof gallery === 'function' ? gallery(environment) : gallery);
  return {
    ...config,
    mode: 'sprint03',
    publicDir: fileURLToPath(new URL('../../../public', import.meta.url)),
    server: { ...config.server, port: 4221, watch: { usePolling: true, interval: 650 } },
    css: { postcss: { plugins: [tailwind({
      content: [fileURLToPath(new URL('../**/*.{tsx,ts}', import.meta.url))],
    })] } },
  };
});

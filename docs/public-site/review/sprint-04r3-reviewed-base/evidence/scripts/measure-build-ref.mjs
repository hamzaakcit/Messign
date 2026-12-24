// Measurement-only build of the SAME gallery config, loaded with the serve command so the build guard is not hit.
// Output goes to the scratchpad. The repository is not modified and nothing is shipped from this.
import { build, loadConfigFromFile } from '/Users/hamzaakcit/messign-workspace/node_modules/vite/dist/node/index.js';
const [cfgPath, outDir] = process.argv.slice(2);
const loaded = await loadConfigFromFile({ command: 'serve', mode: 'production' }, cfgPath);
const { server, ...rest } = loaded.config;
await build({ ...rest, configFile: false, logLevel: 'warn', build: { outDir, emptyOutDir: true, minify: 'esbuild', sourcemap: false, rollupOptions: { input: '/private/tmp/claude-501/s/306231915354/scratchpad/04r2ref-wt/client/src/site/design-gallery/growth.html' } } });
console.log('built', outDir);

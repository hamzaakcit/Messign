/**
 * Builds the website SDK into client/public/sdk so the Vite build copies real
 * files into the Vercel output. Vercel's project root is client/, so this
 * script is invoked from the client build and resolves esbuild from the
 * client install (Vite depends on it) or the hoisted workspace root.
 *
 * The API origin is chosen here and compiled in. A page cannot pass one.
 * SDK_ENV=development selects the local API. Every other value, including
 * an unset variable, selects the production API.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const esbuild = require('esbuild');

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const dev = process.env.SDK_ENV === 'development';
const apiOrigin = (dev ? 'http://127.0.0.1:3001' : 'https://server-production-7283.up.railway.app').replace(/\/+$/, '');
const outDir = path.join(repo, 'client', 'public', 'sdk', dev ? 'v1-dev' : 'v1');

fs.rmSync(outDir, { recursive: true, force: true });
if (!dev) fs.rmSync(path.join(repo, 'client', 'public', 'sdk', 'v1-dev'), { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

// Phase 8C: the pop-up renderer is a second, lazily-loaded chunk, built first so its content hash can be
// compiled into the main runtime. A page that never calls Messign('popups') never fetches this file.
const builtPopupChunk = await esbuild.build({
  absWorkingDir: repo,
  entryPoints: [path.join(repo, 'sdk', 'src', 'popup-entry.ts')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2018',
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  write: false,
  banner: { js: '/* Messign website SDK v1 - pop-up campaigns chunk. */' },
});
const popupChunkJs = builtPopupChunk.outputFiles[0].text;
if (popupChunkJs.includes('sourceMappingURL')) {
  throw new Error('Refusing to write a popup chunk that references a source map');
}
const popupChunkHash = crypto.createHash('sha256').update(popupChunkJs).digest('hex').slice(0, 10);
const popupChunkName = `messign-popups.${popupChunkHash}.js`;

const built = await esbuild.build({
  absWorkingDir: repo,
  entryPoints: [path.join(repo, 'sdk', 'src', 'runtime.ts')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2018',
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  write: false,
  define: {
    __MESSIGN_API_ORIGIN__: JSON.stringify(apiOrigin),
    __MESSIGN_SDK_MAJOR__: JSON.stringify('v1'),
    __MESSIGN_POPUP_CHUNK__: JSON.stringify(popupChunkName),
  },
  banner: { js: '/* Messign website SDK v1. The loader URL stays stable. */' },
});

const js = built.outputFiles[0].text;
if (js.includes('sourceMappingURL')) {
  throw new Error('Refusing to write a runtime that references a source map');
}
const hash = crypto.createHash('sha256').update(js).digest('hex').slice(0, 10);
const runtimeName = `messign.${hash}.js`;
const loader = loaderSource(runtimeName);
fs.writeFileSync(path.join(outDir, runtimeName), js);
fs.writeFileSync(path.join(outDir, popupChunkName), popupChunkJs);
// The same file under a fixed name, for a runtime whose own chunk a newer deploy has removed.
fs.writeFileSync(path.join(outDir, 'messign-popups.js'), popupChunkJs);
fs.writeFileSync(path.join(outDir, 'loader.js'), loader);

// The service worker (Phase 7b) is not loaded by the loader above — the tenant copies it to their own
// origin's root (a Web Push platform requirement: a service worker can only control pages on its own
// origin). A stable filename, not content-hashed, since it's downloaded and hosted elsewhere, not served
// from here on every page load.
const builtWorker = await esbuild.build({
  absWorkingDir: repo,
  entryPoints: [path.join(repo, 'sdk', 'src', 'push-worker.ts')],
  bundle: true,
  format: 'iife',
  platform: 'browser',
  target: 'es2018',
  minify: true,
  sourcemap: false,
  legalComments: 'none',
  write: false,
  define: {
    __MESSIGN_API_ORIGIN__: JSON.stringify(apiOrigin),
    __MESSIGN_SDK_MAJOR__: JSON.stringify('v1'),
  },
  banner: { js: '/* Messign website push service worker v1. Host this file at your own site\'s root. */' },
});
const workerJs = builtWorker.outputFiles[0].text;
if (workerJs.includes('sourceMappingURL')) {
  throw new Error('Refusing to write a service worker that references a source map');
}
fs.writeFileSync(path.join(outDir, 'push-sw.js'), workerJs);
// messign.com is a Messign website too, so its own root has the copy every shop hosts (client/src/site/MessignOnSite.tsx).
if (!dev) fs.writeFileSync(path.join(repo, 'client', 'public', 'messign-push-sw.js'), workerJs);

const gzipSize = (text) => zlib.gzipSync(Buffer.from(text)).length;
console.log(JSON.stringify({
  outDir: path.relative(repo, outDir),
  apiOrigin,
  runtime: runtimeName,
  loaderBytes: Buffer.byteLength(loader),
  loaderGzip: gzipSize(loader),
  runtimeBytes: Buffer.byteLength(js),
  runtimeGzip: gzipSize(js),
  popupChunk: popupChunkName,
  popupChunkBytes: Buffer.byteLength(popupChunkJs),
  popupChunkGzip: gzipSize(popupChunkJs),
  pushWorkerBytes: Buffer.byteLength(workerJs),
  pushWorkerGzip: gzipSize(workerJs),
}));

function loaderSource(runtimeFile) {
  return `(function (script) {
  "use strict";
  var RUNTIME = ${JSON.stringify(runtimeFile)};
  var w = window;
  function stub() {
    (stub.q = stub.q || []).push([].slice.call(arguments));
  }
  if (typeof w.Messign !== "function") {
    stub.q = [];
    w.Messign = stub;
  }
  var key = script && script.getAttribute && script.getAttribute("data-site-key");
  if (typeof key === "string") key = key.trim();
  if (key) w.Messign("init", { siteKey: key });
  if (w.__messignLoaderV1) return;
  w.__messignLoaderV1 = true;
  var base = (script && script.src) || "https://www.messign.com/sdk/v1/loader.js";
  var el = document.createElement("script");
  el.async = true;
  el.src = new URL(RUNTIME, base).href;
  el.setAttribute("data-messign-runtime", "1");
  (document.head || document.documentElement).appendChild(el);
})(document.currentScript);
`;
}

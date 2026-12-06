import { defineConfig, loadEnv, type Connect, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { viteSingleFile } from 'vite-plugin-singlefile';
import type { IncomingMessage, ServerResponse } from 'node:http';
import worker, { memoryStore } from './worker/meal-ai.js';

/**
 * Runs the team server (worker/meal-ai.js) inside `npm run dev` / `npm run preview` at /ai,
 * using GEMINI_API_KEY (and TEAM_CODE, COACH_CODE) from .env.local, so you can try it before deploying the Cloudflare Worker.
 * Shared logs for the coach view are kept in memory here and are gone when the dev server stops.
 */
function devAi(env: Record<string, string>): Plugin {
  const workerEnv = { GEMINI_KEY: env.GEMINI_API_KEY, TEAM_CODE: env.TEAM_CODE, COACH_CODE: env.COACH_CODE, FDC_KEY: env.FDC_KEY, GEMINI_MODEL: env.GEMINI_MODEL, HOURLY_LIMIT: '200', STORE: memoryStore() };
  const handler: Connect.NextHandleFunction = async (req: IncomingMessage, res: ServerResponse, next) => {
    if (!req.url || !/^\/ai(\/|$)/.test(req.url)) return next();
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(c as Buffer);
    const request = new Request(`http://localhost${req.url}`, {
      method: req.method, headers: { 'Content-Type': 'application/json' },
      body: req.method === 'POST' ? Buffer.concat(chunks) : undefined,
    });
    const r = await worker.fetch(request, workerEnv);
    res.statusCode = r.status;
    r.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(Buffer.from(await r.arrayBuffer()));
  };
  return {
    name: 'matfuel-dev-ai',
    configureServer: s => { s.middlewares.use(handler); },
    configurePreviewServer: s => { s.middlewares.use(handler); },
  };
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const localAi = !!env.GEMINI_API_KEY && !env.VITE_AI_PROXY && (command === 'serve' || process.env.LOCAL_AI === '1');
  return {
    // GitHub Pages serves from /<repo>/; set BASE_PATH there (the workflow does). './' works for any folder.
    base: process.env.BASE_PATH || '/',
    define: localAi ? { 'import.meta.env.VITE_AI_PROXY': JSON.stringify('/ai') } : {},
    plugins: [
      react(),
      ...(localAi ? [devAi(env)] : []),
      // SINGLE=1: the whole app in one index.html (npm run build:single; see scripts/single.mjs)
      ...(process.env.SINGLE === '1' ? [viteSingleFile()] : []),
      VitePWA({
        registerType: 'autoUpdate',
        disable: process.env.NO_PWA === '1' || process.env.SINGLE === '1',
        includeAssets: ['fonts/*.woff2', 'icons/*'],
        manifest: {
          name: 'MatFuel · Wrestling meal plan',
          short_name: 'MatFuel',
          description: 'A day-by-day meal plan for wrestlers: practice, lift, rest, weigh-in week and match day.',
          start_url: '.',
          scope: '.',
          display: 'standalone',
          orientation: 'portrait',
          background_color: '#FFFFFF',
          theme_color: '#2E7A4D',
          categories: ['health', 'food', 'sports'],
          icons: [
            { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
            { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
            { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,woff2,png,svg}'],
          globIgnores: ['**/zxing-*.js', '**/config.js'],   // the barcode reader: only fetched when someone opens the scanner (which needs the network anyway)
          navigateFallbackDenylist: [/^\/ai\//],
        },
      }),
    ],
    test: { environment: 'node', include: ['src/**/*.test.ts', 'worker/**/*.test.ts'] },
  };
});

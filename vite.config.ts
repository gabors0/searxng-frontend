/// <reference types="node" />
import { svelte } from '@sveltejs/vite-plugin-svelte';
import tailwindcss from '@tailwindcss/vite';
import { spawn, type ChildProcess } from 'node:child_process';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// Runs the image proxy (imgproxy/main.go) alongside the dev server, so Save and Copy work in development.
function imgproxy(): Plugin {
  let child: ChildProcess | undefined;
  const stop = () => {
    child?.kill();
    child = undefined;
  };
  return {
    name: 'imgproxy',
    apply: 'serve',
    configureServer(server) {
      stop();
      // go run builds to a temporary binary; exec makes the signal reach the proxy itself.
      child = spawn('go', ['build', '-o', 'imgproxy.dev', '.'], { cwd: 'imgproxy', stdio: 'inherit' });
      child.on('error', (error: Error) => server.config.logger.warn(`imgproxy didn't start (${error.message}); Save and Copy will fall back.`));
      child.on('exit', (code: number | null) => {
        if (code !== 0 || !child) return;
        child = spawn('./imgproxy.dev', { cwd: 'imgproxy', stdio: 'inherit' });
      });
      server.httpServer?.on('close', stop);
      process.once('exit', stop);
    },
  };
}

// Serves /config.js from environment variables during local development, matching Caddy in production.
function devConfig(): Plugin {
  return {
    name: 'dev-config',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/config.js', (_req, res) => {
        const aiUrl = process.env.AI_API_URL || 'https://openrouter.ai/api/v1/chat/completions';
        const isOpenRouter = /^https:\/\/openrouter\.ai(?::443)?(?:\/|$)/.test(aiUrl);
        const model = process.env.AI_MODEL || process.env.OPENROUTER_MODEL || 'nvidia/nemotron-3.5-super-vl';
        const config = {
          siteName: process.env.SITE_NAME || 'Search',
          ai: {
            enabled: process.env.AI_ENABLED ? process.env.AI_ENABLED !== 'false' : true,
            model,
            provider: process.env.AI_PROVIDER_NAME || (isOpenRouter ? 'OpenRouter' : 'the AI provider'),
            isOpenRouter,
            zdr: process.env.AI_ZDR ? process.env.AI_ZDR !== 'false' : isOpenRouter,
            reasoning:
              process.env.AI_REASONING || (isOpenRouter && model === 'nvidia/nemotron-3.5-super-vl' ? 'auto' : 'off'),
          },
          shoppingRegions: process.env.SHOPPING_REGIONS ?? '',
          currency: process.env.CURRENCY_CONVERTER !== 'false',
        };
        res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        res.end(`window.__CONFIG__ = ${JSON.stringify(config)};`);
      });
    },
  };
}

export default defineConfig({
  // Tests need neither the proxy nor a Go toolchain.
  plugins: [tailwindcss(), svelte(), !process.env.VITEST && imgproxy(), !process.env.VITEST && devConfig()],
  // Picks Svelte's browser build, so components can be mounted in tests.
  resolve: process.env.VITEST ? { conditions: ['browser'] } : undefined,
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
  },
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8083',
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      '/ai': 'http://127.0.0.1:8084',
      '/img': 'http://127.0.0.1:8085',
      '/fx': {
        target: 'https://api.frankfurter.dev',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/fx/, ''),
      },
    },
  },
});

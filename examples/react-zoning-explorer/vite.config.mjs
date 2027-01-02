import { defineConfig } from 'vitest/config';
import { loadEnv } from 'vite';
import { createZoningMiddleware } from './zoning-server.mjs';

export default defineConfig(({ mode }) => {
  const config = loadEnv(mode, process.cwd(), 'VITE_');
  const token = config.VITE_GRIDICS_PUBLISHABLE_TOKEN ?? '';
  if (token && !/^gpk_(test|live)_[A-Za-z0-9_-]+$/.test(token)) {
    throw new Error('Only a scoped gpk_test_... or gpk_live_... publishable token may enter a browser build.');
  }
  const proxyUrl = config.VITE_ZONING_PROXY_URL || '/api/zoning';
  if (proxyUrl !== '/api/zoning') {
    const url = new URL(proxyUrl);
    if (url.username || url.password || (url.protocol !== 'https:' &&
        !(url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)))) {
      throw new Error('VITE_ZONING_PROXY_URL must be /api/zoning, HTTPS, or loopback HTTP.');
    }
  }
  if (config.VITE_GRIDICS_UNIT_SYSTEM && !['imperial', 'metric'].includes(config.VITE_GRIDICS_UNIT_SYSTEM)) {
    throw new Error('Choose imperial or metric for VITE_GRIDICS_UNIT_SYSTEM.');
  }
  const plugins = [];
  // The key stays in the Vite Node process. Never include a VITE_ prefix on it
  // or put it in `define`. Fixture mode does not even register the live route.
  if (config.VITE_FIXTURE === 'false' && proxyUrl === '/api/zoning') {
    const { GRIDICS_API_KEY: apiKey } = loadEnv(mode, process.cwd(), 'GRIDICS_API_KEY');
    plugins.push({
      name: 'local-zoning-adapter',
      configureServer(server) { server.middlewares.use(createZoningMiddleware({ apiKey })); },
      configurePreviewServer(server) { server.middlewares.use(createZoningMiddleware({ apiKey })); },
    });
  }
  return {
    plugins, server: { host: '127.0.0.1' }, preview: { host: '127.0.0.1' },
    resolve: { dedupe: ['react', 'react-dom'] }, test: { environment: 'jsdom' },
  };
});

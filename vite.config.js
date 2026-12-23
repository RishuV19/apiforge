import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import proxyHandler from './api/proxy.js';

function apiForgeProxyPlugin() {
  const attach = (middlewares) => {
    middlewares.use('/api/proxy', (req, res, next) => {
      proxyHandler(req, res).catch(next);
    });
  };
  return {
    name: 'apiforge-proxy-middleware',
    configureServer(server) {
      attach(server.middlewares);
    },
    configurePreviewServer(server) {
      attach(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [react(), apiForgeProxyPlugin()],
});

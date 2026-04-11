import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
  base: '/delivery-service/',
  build: {
    outDir: 'dist',
  },
  server: {
    port: 3004,
    proxy: {
      '/api': 'http://localhost:3002',
    },
  },
});

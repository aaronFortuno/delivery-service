import { defineConfig } from 'vite';

export default defineConfig({
  root: '.',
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

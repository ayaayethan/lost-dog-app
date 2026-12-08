import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Preserve the browser's Host so the API's same-origin check also works
      // when requests pass through the development server.
      '/api': { target: 'http://127.0.0.1:3001', changeOrigin: false },
      '/photos': { target: 'http://127.0.0.1:3001', changeOrigin: false },
    },
  },
});

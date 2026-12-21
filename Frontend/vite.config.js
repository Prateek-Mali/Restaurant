import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    host: true,
    // In dev, the page and the API share one address, so a phone that scans a
    // table QR only needs to reach this server — no API IP to keep in sync.
    proxy: {
      '/api': 'http://localhost:1000',
      '/socket.io': { target: 'http://localhost:1000', ws: true },
    },
  },
});

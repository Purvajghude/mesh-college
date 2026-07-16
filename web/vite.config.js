import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// Backend (FastAPI) runs at http://localhost:8020.
// The frontend calls `/api/...` which is rewritten to the bare backend paths,
// and opens WebSockets at `/ws/chat/{match_id}` which are proxied as-is.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'http://localhost:8020',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
      '/ws': {
        target: 'ws://localhost:8020',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});

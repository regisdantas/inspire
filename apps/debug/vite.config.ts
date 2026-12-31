import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const servidor = 'http://127.0.0.1:' + (process.env.PORTA_SERVIDOR ?? '3100');

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    strictPort: true,
    proxy: { '/ws': { target: servidor, ws: true }, '/saude': servidor },
  },
  preview: { port: 5180, strictPort: true },
});

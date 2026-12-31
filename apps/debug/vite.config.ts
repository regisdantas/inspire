import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const porta = Number(process.env.PORTA_DEBUG ?? 5180);
const servidor = 'http://127.0.0.1:' + (process.env.PORTA_SERVIDOR ?? '3100');

export default defineConfig({
  plugins: [react()],
  server: {
    port: porta,
    strictPort: true,
    proxy: { '/ws': { target: servidor, ws: true }, '/saude': servidor },
  },
  preview: { port: porta, strictPort: true },
});

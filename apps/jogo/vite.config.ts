import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { arteWeb } from './arte-web.ts';

const porta = Number(process.env.PORTA_JOGO ?? 5190);
const servidor = 'http://127.0.0.1:' + (process.env.PORTA_SERVIDOR ?? '3100');
const aqui = (caminho: string) => fileURLToPath(new URL(caminho, import.meta.url));

export default defineConfig({
  plugins: [react(), arteWeb(aqui('../../arte/exportados'), aqui('./public/arte'))],
  server: {
    port: porta,
    strictPort: true,
    proxy: { '/ws': { target: servidor, ws: true }, '/saude': servidor },
  },
  preview: { port: porta, strictPort: true },
});

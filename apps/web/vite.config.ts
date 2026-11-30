import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '../..', '');
  return {
    plugins: [react(), tailwindcss()],
    optimizeDeps: { include: ['@laado/contracts', '@laado/api-client'] },
    build: { commonjsOptions: { include: [/node_modules/, /packages\/.*\/dist/] } },
    server: { port: 5173, strictPort: true, proxy: { '/api': { target: `http://127.0.0.1:${process.env.PORT || env.PORT || '4000'}` } } },
    preview: { port: 4173, strictPort: true },
  };
});

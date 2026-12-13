import { defineConfig } from 'vite';
export default defineConfig({ build: { target: 'es2020', chunkSizeWarningLimit: 700, rollupOptions: { input: { main: 'index.html', avis: 'avis.html' } } } });

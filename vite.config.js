import { defineConfig } from 'vite';

// base './' để chạy được dưới đường dẫn con của GitHub Pages (/Seating_Arrangement/).
export default defineConfig({
  base: './',
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
});

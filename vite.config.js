import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 3000,
    open: false
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks: {
          'three-vendor': ['three'],
          'ui-vendor': ['lucide-react', 'gsap'],
          // The printed parts of the hull, from its CAD: data, not code, and it changes only when the design does.
          'cad-parts': ['./src/components/3d/cad/h2Parts.js']
        }
      }
    },
    chunkSizeWarningLimit: 600
  }
});

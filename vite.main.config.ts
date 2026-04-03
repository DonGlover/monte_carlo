import { defineConfig } from 'vite';

export default defineConfig({
  build: {
    sourcemap: true,
    minify: false,
    rollupOptions: {
      external: ['electron', 'better-sqlite3'],
    },
  },
  resolve: {
    // Let Electron Forge handle the main entry resolution
    mainFields: ['main', 'module'],
  },
});

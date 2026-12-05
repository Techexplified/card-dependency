import { resolve } from 'node:path';
import { defineConfig } from 'vite';

export default defineConfig({
  define: {
    __TRELLO_APP_KEY__: JSON.stringify(process.env.TRELLO_APP_KEY || ''),
  },
  esbuild: {
    drop: ['console', 'debugger'],
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        modal: resolve(__dirname, 'modal.html'),
        cardSection: resolve(__dirname, 'card-section.html'),
      },
    },
  },
});

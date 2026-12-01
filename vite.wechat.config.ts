import { defineConfig } from 'vite';
import { resolve } from 'node:path';

export default defineConfig({
  build: {
    outDir: 'dist/wechat',
    emptyOutDir: true,
    target: 'es2019',
    minify: 'esbuild',
    lib: {
      entry: resolve(__dirname, 'src/entries/wechat.ts'),
      name: 'LingzhenPoshaGame',
      formats: ['iife'],
      fileName: () => 'game.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});

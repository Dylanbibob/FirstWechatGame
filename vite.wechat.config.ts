import { defineConfig, loadEnv } from 'vite';
import { resolve } from 'node:path';

export default defineConfig(({ mode }) => {
  const isCompliance = mode !== 'full' && process.env.WECHAT_COMPLIANCE !== '0';
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const readEnv = (key: string) => (env[key] || process.env[key] || '').trim();
  return {
    define: {
      __WECHAT_COMPLIANCE__: JSON.stringify(isCompliance),
      __WX_AD_UNIT_DEFAULT__: JSON.stringify(readEnv('VITE_WX_REWARDED_AD_UNIT_ID')),
      __WX_AD_UNIT_REVIVE__: JSON.stringify(readEnv('VITE_WX_AD_UNIT_REVIVE')),
      __WX_AD_UNIT_REROLL__: JSON.stringify(readEnv('VITE_WX_AD_UNIT_REROLL')),
      __WX_AD_UNIT_DOUBLE_STONES__: JSON.stringify(readEnv('VITE_WX_AD_UNIT_DOUBLE_STONES')),
      __WX_AD_UNIT_FORGE_CHARM__: JSON.stringify(readEnv('VITE_WX_AD_UNIT_FORGE_CHARM')),
    },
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
  };
});

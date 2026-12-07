import { defineConfig } from 'vite';

export default defineConfig(({ mode }) => {
  const isCompliance = mode === 'compliance' || process.env.WECHAT_COMPLIANCE === '1';
  return {
    base: './',
    define: {
      __WECHAT_COMPLIANCE__: JSON.stringify(isCompliance),
    },
    build: {
      outDir: 'dist/browser',
      emptyOutDir: true,
      target: 'es2020',
    },
    server: {
      host: true,
      port: 5173,
      allowedHosts: true,
    },
    preview: {
      host: true,
      port: 4173,
      allowedHosts: true,
    },
  };
});

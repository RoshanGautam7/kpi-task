import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const DEFAULT_APP_NAME = 'WorkFlow CRM';

const escapeHtml = (value) => value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const appName = env.VITE_APP_NAME || DEFAULT_APP_NAME;
  const target = env.API_PROXY_TARGET || 'http://127.0.0.1:4000';

  return {
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'app-name',
        transformIndexHtml: (html) => html.replaceAll('__APP_NAME__', escapeHtml(appName)),
      },
    ],
    define: { __APP_NAME__: JSON.stringify(appName) },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    build: {
      rolldownOptions: {
        output: {
          // Libraries change less often than app code, so they cache separately.
          codeSplitting: {
            groups: [
              {
                name: 'react',
                test: /node_modules[\\/](react|react-dom|react-router|scheduler)[\\/]/,
                priority: 2,
              },
              { name: 'vendor', test: /node_modules/, priority: 1 },
            ],
          },
        },
      },
    },
    server: {
      port: 5173,
      strictPort: true,
      // One origin in development, as behind Nginx in production.
      proxy: Object.fromEntries(['/api', '/healthz', '/readyz'].map((path) => [path, target])),
    },
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{js,jsx}'],
      setupFiles: ['./src/test/setup.js'],
      restoreMocks: true,
      unstubGlobals: true,
    },
  };
});

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      strategies: 'generateSW',
      registerType: 'autoUpdate',
      injectRegister: false,
      manifest: false,
      filename: 'sw.js',
      workbox: {
        globDirectory: 'dist',
        globPatterns: ['app.js', 'app.css'],
        globIgnores: ['**/chunks/**', '**/*.map'],
        // sw.js is placed at site root while app bundles live in media/app/ (subpath-safe relative paths).
        modifyURLPrefix: {
          '': 'media/app/',
        },
        navigateFallback: null,
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        runtimeCaching: [
          {
            // Lazily cache player & HLS chunks once fetched on user interaction.
            urlPattern: ({ url }) => url.pathname.includes('/media/app/chunks/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'videosite-chunks-v1',
              expiration: {
                maxEntries: 24,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          {
            // Cache dual-tier WebP & JPG cover images with bounded LRU eviction.
            urlPattern: ({ request, url }) =>
              request.destination === 'image' &&
              /\.(?:webp|jpe?g|png|avif)$/i.test(url.pathname) &&
              !url.pathname.endsWith('preview.jpg'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'videosite-covers-v1',
              expiration: {
                maxEntries: 400,
                maxAgeSeconds: 60 * 60 * 24 * 30,
              },
              cacheableResponse: {
                statuses: [0, 200],
              },
            },
          },
          // Video streams (.m3u8 / .ts / .mp4 / .bin) are intentionally NOT registered here
          // so the SW skips event.respondWith() and lets the browser handle Range/HLS natively.
        ],
      },
    }),
  ],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    sourcemap: false,
    cssCodeSplit: false,
    rollupOptions: {
      input: 'src/main.tsx',
      output: {
        entryFileNames: 'app.js',
        chunkFileNames: (chunkInfo) => {
          if (chunkInfo.name === 'hls-vendor') return 'chunks/hls-[hash].js';
          if (chunkInfo.name === 'artplayer-vendor') return 'chunks/artplayer-[hash].js';
          return 'chunks/[name]-[hash].js';
        },
        assetFileNames: (assetInfo) => {
          if (assetInfo.names?.some((n) => n.endsWith('.css'))) return 'app.css';
          return 'assets/[name]-[hash][extname]';
        },
        manualChunks(id) {
          if (id.includes('node_modules/hls.js')) return 'hls-vendor';
          if (id.includes('node_modules/artplayer')) return 'artplayer-vendor';
          return undefined;
        },
      },
    },
  },
});

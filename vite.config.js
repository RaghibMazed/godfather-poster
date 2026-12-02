import { defineConfig } from 'vite';

// Served from https://raghibmazed.github.io/godfather-poster/
export default defineConfig({
    base: '/godfather-poster/',
    server: {
        // same isolation the service worker gives on GitHub Pages, so threads work locally too
        headers: { 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'credentialless' },
    },
    worker: { format: 'es' },
});

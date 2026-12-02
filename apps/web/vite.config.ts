import { defineConfig } from 'vite';

// Relative base so the same build works at the Pages root and inside the Android shell.
export default defineConfig({
  base: './',
  build: { outDir: 'dist', target: 'es2022', rollupOptions: { input: { main: new URL('./index.html', import.meta.url).pathname, bench: new URL('./bench.html', import.meta.url).pathname, map: new URL('./map.html', import.meta.url).pathname, battle: new URL('./battle.html', import.meta.url).pathname, city: new URL('./city.html', import.meta.url).pathname } } },
});

import { defineConfig } from 'vite';

// Relative base so the same build works at the Pages root and inside the Android shell.
export default defineConfig({ base: './', build: { outDir: 'dist', target: 'es2022' } });

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// base './' lets the build run from any host or sub-path (Vercel, GitHub Pages, ...)
export default defineConfig({ base: './', plugins: [react(), tailwindcss()] });

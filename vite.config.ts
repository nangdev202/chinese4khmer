import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' lets the build run from any host or sub-path (Vercel, GitHub Pages, ...)
export default defineConfig({ base: './', plugins: [react()] });

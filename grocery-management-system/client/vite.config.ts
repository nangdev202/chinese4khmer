import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Where the dev server forwards /api requests. Override with API_PROXY_TARGET if the API runs elsewhere.
const apiTarget = process.env.API_PROXY_TARGET ?? "http://localhost:4000";

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.WEB_PORT ?? 5173),
    proxy: { "/api": apiTarget },
  },
  preview: {
    proxy: { "/api": apiTarget },
  },
  build: {
    rollupOptions: {
      // Long-lived vendor chunks: app updates don't make browsers re-download React and friends.
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          query: ["@tanstack/react-query"],
          icons: ["lucide-react"],
        },
      },
    },
  },
});

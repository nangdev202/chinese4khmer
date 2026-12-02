import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  // API_PROXY_TARGET is read only here (it never reaches the browser bundle).
  const env = loadEnv(mode, process.cwd(), '')
  const apiProxy = { '/api': env.API_PROXY_TARGET || 'http://localhost:3001' }

  return {
    plugins: [react(), tailwindcss()],
    optimizeDeps: {
      include: [
        '@thesvg/react/adobe-creative-cloud',
        '@thesvg/react/apple-music',
        '@thesvg/react/canva',
        '@thesvg/react/discord',
        '@thesvg/react/gemini-google',
        '@thesvg/react/google-play',
        '@thesvg/react/league-of-legends',
        '@thesvg/react/microsoft-office',
        '@thesvg/react/microsoft-windows',
        '@thesvg/react/mihoyo',
        '@thesvg/react/netflix',
        '@thesvg/react/nintendo',
        '@thesvg/react/playstation',
        '@thesvg/react/pubg',
        '@thesvg/react/razer',
        '@thesvg/react/roblox',
        '@thesvg/react/rockstar-games',
        '@thesvg/react/spotify',
        '@thesvg/react/steam',
        '@thesvg/react/supercell',
        '@thesvg/react/telegram',
        '@thesvg/react/valorant',
        '@thesvg/react/xbox',
        '@thesvg/react/youtube',
      ],
    },
    server: { proxy: apiProxy },
    preview: { proxy: apiProxy },
  }
})

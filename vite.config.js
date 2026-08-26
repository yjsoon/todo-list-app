import { cloudflare } from '@cloudflare/vite-plugin'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The Cloudflare plugin runs the Worker inside the dev server, so the client and
// the API share an origin in development exactly as they do in production.
export default defineConfig({
  plugins: [react(), cloudflare()],
})

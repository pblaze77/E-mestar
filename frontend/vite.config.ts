import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// U razvoju se pozivi na /api i /hubs (SignalR) prosljeđuju ASP.NET Core backendu.
const target = process.env.API_URL ?? 'http://localhost:5080'

export default defineConfig({
  plugins: [react()],
  define: { __BUILD__: JSON.stringify(Date.now().toString(36)) },
  server: {
    port: 5173,
    proxy: {
      '/api': { target, changeOrigin: true },
      '/hubs': { target, changeOrigin: true, ws: true },
    },
  },
})

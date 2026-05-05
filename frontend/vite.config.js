import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const backendPort = process.env.BACKEND_PORT || '8000'
const backendTarget = `http://127.0.0.1:${backendPort}`

export default defineConfig({
  plugins: [react()],
  server: {
    port: Number(process.env.FRONTEND_PORT) || 5173,
    strictPort: false, // 端口被占用时自动 +1
    proxy: {
      '/api': backendTarget,
      '/uploads': backendTarget,
    },
  },
})

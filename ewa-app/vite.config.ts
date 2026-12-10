import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' : le site fonctionne dans n'importe quel dossier (Vercel, Netlify, démo)
export default defineConfig({
  base: './',
  plugins: [react()],
})

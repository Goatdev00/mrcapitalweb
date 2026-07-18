import { copyFileSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/**
 * GitHub Pages no tiene fallback SPA: se sirve una copia de index.html como
 * 404.html para que los deep links (/inmueble/:id, /estudiante/chats, …)
 * resuelvan al bundle de React en lugar de un 404 real.
 */
function spa404ForGitHubPages(): Plugin {
  return {
    name: 'spa-404-github-pages',
    closeBundle() {
      copyFileSync(
        fileURLToPath(new URL('./dist/index.html', import.meta.url)),
        fileURLToPath(new URL('./dist/404.html', import.meta.url)),
      )
    },
  }
}

export default defineConfig({
  // Local y con dominio propio (CNAME) la app vive en '/'. En GitHub Pages
  // SIN dominio propio se sirve bajo /<repo>/: el workflow exporta DEPLOY_BASE
  // con esa ruta. Al activar el CNAME, el workflow vuelve a DEPLOY_BASE='/'.
  base: process.env.DEPLOY_BASE ?? '/',
  plugins: [react(), tailwindcss(), spa404ForGitHubPages()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Vendors estables en chunks propios: mejor caché entre deploys y un
        // entry más liviano (MapLibre ya se separa solo vía lazy routes).
        manualChunks: {
          'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          'vendor-supabase': ['@supabase/supabase-js'],
          'vendor-query': ['@tanstack/react-query'],
        },
      },
    },
  },
})

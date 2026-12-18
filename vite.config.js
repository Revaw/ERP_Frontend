import { fileURLToPath, URL } from 'node:url'

import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'

/** Seule API acceptée dans une compilation de production (ERP de bureau publié). */
const PROD_API = 'https://erp-api.revaw.fr'

/**
 * Garde-fou du build de production (`npm run build`, lancé par `tauri:build`) :
 * refuse de compiler si VITE_API_URL n'est pas l'API de prod. Vécu : v0.5.0
 * publiée avec localhost:3000 (17/09/2026) ; et depuis la sortie de Render
 * (18/12/2026), un vieux .env pointant vers erp-backend-k813.onrender.com
 * enverrait l'appli sur un backend voué à être arrêté.
 * Les .env / .env.production ne sont pas dans git : c'est ce contrôle qui protège.
 */
const checkProdApiUrl = (mode) => {
  if (mode !== 'production') return
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const url = (process.env.VITE_API_URL || env.VITE_API_URL || '').replace(/\/+$/, '')
  if (url !== PROD_API) {
    throw new Error(
      `\n\n✋ Build de production refusé : VITE_API_URL = "${url || '(absente)'}".\n` +
        `   Attendu : ${PROD_API}\n` +
        `   Corrige .env.production (ou .env) à la racine du projet, puis relance.\n`,
    )
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  checkProdApiUrl(mode)
  return {
    plugins: [vue(), vueDevTools()],
    css: {
      preprocessorOptions: {
        scss: {
          additionalData: `
            @use "@/assets/scss/variables" as *;
            @use "@/assets/scss/mixins" as *;
          `,
        },
      },
    },
    resolve: {
      alias: {
        '@': fileURLToPath(new URL('./src', import.meta.url)),
      },
    },
  }
})

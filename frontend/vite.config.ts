import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

function validBuildApiUrl(value: string) {
  if (/^\/(?![\/\\])[^\s?#\\]*$/.test(value)) return true
  if (!value.startsWith('https://') || /[\s\\]/.test(value)) return false
  try {
    const url = new URL(value)
    const host = url.hostname.replace(/\.$/, '')
    return !url.username && !url.password && !url.search && !url.hash &&
      !['localhost', '[::1]', '0.0.0.0'].includes(host) && !host.endsWith('.localhost') && !host.startsWith('127.')
  } catch {
    return false
  }
}

export default defineConfig(({ command, mode }) => {
  const building = command === 'build'
  const environment = building ? process.env : loadEnv(mode, process.cwd(), 'VITE_')
  const configuredUrl = environment.VITE_API_BASE_URL?.trim() || ''
  if (building && !validBuildApiUrl(configuredUrl)) {
    throw new Error('Set VITE_API_BASE_URL to a same-origin path such as /api or a public HTTPS API URL before building.')
  }

  return {
    plugins: [react(), tailwindcss()],
    envDir: building ? false : undefined,
    define: {
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(configuredUrl || 'http://127.0.0.1:8000'),
      'import.meta.env.VITE_CONTACT_EMAIL': JSON.stringify(environment.VITE_CONTACT_EMAIL || ''),
      'import.meta.env.VITE_MAP_TILE_URL': JSON.stringify(environment.VITE_MAP_TILE_URL || ''),
      'import.meta.env.VITE_MAP_ATTRIBUTION': JSON.stringify(environment.VITE_MAP_ATTRIBUTION || ''),
    },
    server: { port: 5173, strictPort: true },
    preview: { port: 5173, strictPort: true },
  }
})

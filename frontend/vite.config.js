import process from 'node:process';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';

function validateProductionApiEnv() {
  return {
    name: 'validate-production-api-env',
    apply: 'build',
    config(_, { mode }) {
      if (mode !== 'production') return;
      const env = loadEnv(mode, process.cwd(), 'VITE_');
      const apiUrl = (env.VITE_API_URL || process.env.VITE_API_URL || '').trim();
      if (!apiUrl || /localhost|127\.0\.0\.1/i.test(apiUrl)) {
        throw new Error(
          'Production build blocked: VITE_API_URL must be set to a non-localhost backend API URL (see frontend/.env.example).'
        );
      }
    }
  };
}

// https://vite.dev/config/
export default defineConfig({
  devtools: {
    apply: 'serve',
  },
  plugins: [react(), tailwindcss(), validateProductionApiEnv()],
});

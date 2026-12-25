import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    target: 'es2022',
    // Keep framework and database clients cacheable across game updates.
    rollupOptions: {
      output: {
        manualChunks: {
          react: ['react', 'react-dom/client'],
          supabase: ['@supabase/supabase-js']
        }
      }
    }
  }
});

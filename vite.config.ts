import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({command, mode}) => {
  const env = loadEnv(mode, '.', '');
  if (command === 'build' && mode === 'production' && (!env.VITE_SUPABASE_URL?.trim() || !env.VITE_SUPABASE_ANON_KEY?.trim())) {
    throw new Error('Pro produkční sestavení nastavte VITE_SUPABASE_URL a VITE_SUPABASE_ANON_KEY.');
  }
  return {
    plugins: [react(), tailwindcss()],
    base: '/Cenotvor/',
    ...(mode === 'prototype' ? {
      define: {
        'import.meta.env.VITE_SUPABASE_URL': 'undefined',
        'import.meta.env.VITE_SUPABASE_ANON_KEY': 'undefined',
      },
    } : {}),
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});

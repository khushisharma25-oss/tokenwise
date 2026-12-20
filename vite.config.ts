import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { tokenwiseApiDevPlugin } from './server/viteApiPlugin';

export default defineConfig({
  plugins: [react(), tailwindcss(), tokenwiseApiDevPlugin()],
});

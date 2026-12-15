/// <reference types="vitest" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// base './' : 저장소 이름과 상관없이 GitHub Pages에서 동작
export default defineConfig({
  base: './',
  plugins: [react()],
  test: { environment: 'node' },
});

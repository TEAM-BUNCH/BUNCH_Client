/// <reference types="vitest/config" />
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'happy-dom',
    globals: true,
    setupFiles: ['./vitest.setup.ts'],
    // PR CI의 --changed는 import 관계만 봐서 setup·의존성·tsconfig 변경 때는 전체 실행
    forceRerunTriggers: [
      '**/{vitest,vite}.config.*/**',
      '**/vitest.setup.*',
      '**/tsconfig*.json',
      '**/!(mobile-shell)/pnpm-lock.yaml',
      '**/pnpm-workspace.yaml',
    ],
  },
});

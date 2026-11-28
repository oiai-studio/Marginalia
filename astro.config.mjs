import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://marginalia-oiai.vercel.app',
  base: '/',
  output: 'static',
  trailingSlash: 'always',
});

import { defineConfig } from 'astro/config';
import svelte from '@astrojs/svelte';
import { deployPaths } from './deploy-paths.mjs';

const { site, base } = deployPaths();

export default defineConfig({
  site,
  base,
  trailingSlash: 'ignore',
  integrations: [svelte()],
  vite: {
    worker: { format: 'es' },
  },
});

// Astro configuration: static site (no server needed), output goes to /dist.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  // Replace with the real domain once it is bought (e.g. https://asterasneonsilaton.gr).
  // Until then Cloudflare Pages gives a free *.pages.dev address.
  site: 'https://example.pages.dev',
  output: 'static',
  integrations: [
    // Generates /sitemap-index.xml. The /admin page is excluded from it.
    sitemap({ filter: (page) => !page.includes('/admin') }),
  ],
});

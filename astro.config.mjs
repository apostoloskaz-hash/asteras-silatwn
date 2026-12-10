// Astro configuration: static site (no server needed), output goes to /dist.
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  // The site's real domain (used for the sitemap and links shared on social media).
  site: 'https://silatafc.gr',
  output: 'static',
  integrations: [
    // Generates /sitemap-index.xml. The /admin page is excluded from it.
    sitemap({ filter: (page) => !page.includes('/admin') }),
  ],
});

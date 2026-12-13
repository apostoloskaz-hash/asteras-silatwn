// Content collections: the CMS writes these files; the site reads them at build time.
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

const news = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/news' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    cover: z.string().optional(),
    summary: z.string().default(''),
    youtube: z.string().optional(), // YouTube video ID only, e.g. dQw4w9WgXcQ
    facebookVideo: z.string().url().optional(), // full link of a public Facebook video or reel
    draft: z.boolean().default(false),
  }),
});

const sponsors = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/sponsors' }),
  schema: z.object({
    name: z.string(),
    logo: z.string(),
    website: z.string().url(),
    // Old names (before Dec 2026) are still accepted and read as the new ones.
    tier: z.preprocess((v) => ({ 'Μεγάλος χορηγός': 'Μεγάλος υποστηρικτής', 'Χορηγός': 'Υποστηρικτής' })[v] ?? v,
      z.enum(['Μεγάλος υποστηρικτής', 'Υποστηρικτής'])),
    active: z.boolean().default(true),
    order: z.number().default(100),
  }),
});

export const collections = { news, sponsors };

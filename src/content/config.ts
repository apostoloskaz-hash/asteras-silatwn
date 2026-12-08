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
    draft: z.boolean().default(false),
  }),
});

const sponsors = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/sponsors' }),
  schema: z.object({
    name: z.string(),
    logo: z.string(),
    website: z.string().url(),
    tier: z.enum(['Μεγάλος χορηγός', 'Χορηγός']),
    active: z.boolean().default(true),
    order: z.number().default(100),
  }),
});

// Advertising banners: side columns (left/right) and the center slider.
const banners = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/banners' }),
  schema: z.object({
    name: z.string(),
    image: z.string(),
    website: z.string().url(),
    position: z.enum(['Αριστερά', 'Δεξιά', 'Κεντρικό slider']),
    active: z.boolean().default(true),
    order: z.number().default(100),
  }),
});

export const collections = { news, sponsors, banners };

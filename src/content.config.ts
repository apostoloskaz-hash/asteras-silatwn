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
    website: z.union([z.string().url(), z.literal('')]).default(''), // empty = no link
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

// Photo gallery: photos uploaded from /admin, shown on the home page and on /gallery.
const gallery = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/gallery' }),
  schema: z.object({
    image: z.string(),
    caption: z.string().default(''),
    date: z.coerce.date().optional(),
    active: z.boolean().default(true),
    order: z.number().default(100),
  }),
});

export const collections = { news, sponsors, banners, gallery };

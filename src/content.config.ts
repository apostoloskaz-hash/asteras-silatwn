// Content collections: the CMS writes these files; the site reads them at build time.
import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// The CMS saves an optional field left blank as '' (empty text). Read that as "not filled in",
// so a blank field never breaks the site build.
const blank = (v: unknown) => (typeof v === 'string' && v.trim() === '' ? undefined : v);

const news = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/news' }),
  schema: z.object({
    title: z.string(),
    date: z.coerce.date(),
    cover: z.preprocess(blank, z.string().optional()),
    summary: z.string().default(''),
    youtube: z.preprocess(blank, z.string().optional()), // YouTube video ID only, e.g. dQw4w9WgXcQ
    facebookVideo: z.preprocess(blank, z.string().url().optional()), // full link of a public Facebook video or reel
    draft: z.boolean().default(false),
  }),
});

// Sponsor link: empty = no link. "www.site.gr" or "site.gr" gets https:// added, so a short link still works.
const siteLink = z.preprocess(
  (v) => {
    const t = typeof v === 'string' ? v.trim() : '';
    return t && !/^https?:\/\//i.test(t) ? `https://${t}` : t;
  },
  z.union([z.string().url(), z.literal('')]),
).default('');

const sponsors = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/sponsors' }),
  schema: z.object({
    name: z.string(),
    logo: z.string(),
    website: siteLink,
    // Old names (before Dec 2026) are still accepted and read as the new ones.
    tier: z.preprocess((v) => ({ 'Μεγάλος χορηγός': 'Μεγάλος υποστηρικτής', 'Χορηγός': 'Υποστηρικτής' })[v] ?? v,
      z.enum(['Μεγάλος υποστηρικτής', 'Υποστηρικτής'])),
    active: z.boolean().default(true),
    order: z.number().default(100),
    // Show the logo in its own colours on a white tile (instead of white on green) in the sponsors band.
    colorTile: z.boolean().default(false),
    // Optional: the sponsor's shops, shown under the logo on the sponsors page.
    stores: z.array(z.string()).default([]),
  }),
});

// Advertising banners: side columns (left/right) and the center slider.
const banners = defineCollection({
  loader: glob({ pattern: '**/*.json', base: './src/content/banners' }),
  schema: z.object({
    name: z.string(),
    image: z.string(),
    website: siteLink,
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
    date: z.preprocess(blank, z.coerce.date().optional()),
    active: z.boolean().default(true),
    order: z.number().default(100),
  }),
});

export const collections = { news, sponsors, banners, gallery };

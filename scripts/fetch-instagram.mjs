// Fetches the LATEST Instagram post of the club through the official Instagram API
// (Instagram API with Instagram Login, Graph endpoint). No scraping.
//
// Needs one secret: IG_ACCESS_TOKEN (a long-lived token of the club's Instagram account).
// Setup steps are in SETUP-GUIDE-GR.md (section "Instagram αυτόματα").
//
// Writes: src/data/instagram-latest.json (same shape the /admin form uses)
//         public/images/instagram/latest.jpg (the post image, downloaded so the site serves it)
// FAIL-SAFE: on any error the existing files are kept and the script exits with code 1.
// MANUAL EDITS ARE KEPT: the script does not overwrite the post saved from /admin when
//   - "keepManual" is ticked in /admin (pinned post), or
//   - the saved post's date is newer than the newest Instagram post.
//
// Run manually:  IG_ACCESS_TOKEN=... node scripts/fetch-instagram.mjs
// Requires Node 18+ (global fetch). No extra packages.

import { writeFileSync, mkdirSync, renameSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_PATH = path.join(ROOT, 'src', 'data', 'instagram-latest.json');
const IMG_DIR = path.join(ROOT, 'public', 'images', 'instagram');
const IMG_PATH = path.join(IMG_DIR, 'latest.jpg');
const API = 'https://graph.instagram.com/v23.0/me/media';
const FIELDS = 'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,children{media_type,media_url}';

const token = process.env.IG_ACCESS_TOKEN;
if (!token) {
  console.error('Missing IG_ACCESS_TOKEN. Set it as an environment variable or GitHub secret.');
  process.exit(1);
}

/** Returns the best image URL for a post, or null if none (e.g. a video without thumbnail). */
function imageUrlOf(post) {
  if (post.media_type === 'IMAGE') return post.media_url ?? null;
  if (post.media_type === 'CAROUSEL_ALBUM') {
    const child = (post.children?.data ?? []).find((c) => c.media_type === 'IMAGE' && c.media_url);
    return child?.media_url ?? null;
  }
  if (post.media_type === 'VIDEO') return post.thumbnail_url ?? null;
  return null;
}

/** Reads the post currently saved (from /admin or a previous run). Never throws. */
function readCurrent() {
  try {
    return JSON.parse(readFileSync(JSON_PATH, 'utf8'));
  } catch {
    return {};
  }
}

async function main() {
  const current = readCurrent();
  if (current.keepManual === true) {
    console.log('Post is pinned in /admin ("keepManual"). Nothing changed.');
    return;
  }

  const url = `${API}?fields=${encodeURIComponent(FIELDS)}&limit=10&access_token=${encodeURIComponent(token)}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'AsterasSilatwnSite/1.0' } });
  if (!res.ok) throw new Error(`Instagram API returned HTTP ${res.status}. Check the token (it may have expired).`);
  const body = await res.json();
  const posts = body.data ?? [];
  if (!posts.length) throw new Error('Instagram API returned no posts.');

  // Newest first. Take the first post that has a usable image.
  const post = posts.find((p) => imageUrlOf(p));
  if (!post) throw new Error('No post with an image found among the latest 10.');
  const imageUrl = imageUrlOf(post);
  const postDate = (post.timestamp ?? '').slice(0, 10);

  // A post entered by hand in /admin with a newer date wins until Instagram has something newer.
  const currentDate = String(current.date ?? '').slice(0, 10);
  if (currentDate && postDate && currentDate > postDate) {
    console.log(`Saved post (${currentDate}) is newer than Instagram's (${postDate}). Nothing changed.`);
    return;
  }
  // Same post already saved: nothing to do (also avoids replacing a hand-picked image).
  if (current.postUrl && current.postUrl === post.permalink) {
    console.log('Latest Instagram post is already on the site. Nothing changed.');
    return;
  }

  // Download the image now: Instagram CDN links expire.
  const imgRes = await fetch(imageUrl);
  if (!imgRes.ok) throw new Error(`Could not download the post image (HTTP ${imgRes.status}).`);
  const bytes = Buffer.from(await imgRes.arrayBuffer());
  if (bytes.length < 1000) throw new Error('Downloaded image is too small; keeping the old one.');

  mkdirSync(IMG_DIR, { recursive: true });
  const tmpImg = IMG_PATH + '.tmp';
  writeFileSync(tmpImg, bytes);
  renameSync(tmpImg, IMG_PATH);

  const data = {
    image: '/images/instagram/latest.jpg',
    caption: (post.caption ?? '').trim(),
    postUrl: post.permalink ?? '',
    date: postDate,
    keepManual: false,
  };
  const tmpJson = JSON_PATH + '.tmp';
  writeFileSync(tmpJson, JSON.stringify(data, null, 2) + '\n', 'utf8');
  renameSync(tmpJson, JSON_PATH);

  console.log(`OK: latest post ${post.id} (${data.date}) saved.`);
}

main().catch((err) => {
  console.error('Instagram fetch failed:', err.message);
  process.exit(1);
});

// Fetches the LATEST post of the club's Facebook Page through the official Facebook Graph API.
// No scraping.
//
// Needs one secret: FB_PAGE_TOKEN (a Page access token of the club's Facebook Page).
// Optional: FB_PAGE_ID (if not set, the Page of the token is used).
// Setup steps are in SETUP-GUIDE-GR.md (section "Facebook αυτόματα").
//
// Writes: src/data/facebook-latest.json (same shape the /admin form uses)
//         public/images/facebook/latest.jpg (the post image, downloaded so the site serves it)
// FAIL-SAFE: on any error the existing files are kept and the script exits with code 1.
// MANUAL EDITS ARE KEPT: the script does not overwrite the post saved from /admin when
//   - "keepManual" is ticked in /admin (pinned post), or
//   - the saved post's date is newer than the newest Facebook post.
//
// Run manually:  FB_PAGE_TOKEN=... node scripts/fetch-facebook.mjs
// Requires Node 18+ (global fetch). No extra packages.

import { writeFileSync, mkdirSync, renameSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const JSON_PATH = path.join(ROOT, 'src', 'data', 'facebook-latest.json');
const IMG_DIR = path.join(ROOT, 'public', 'images', 'facebook');
const IMG_PATH = path.join(IMG_DIR, 'latest.jpg');
const PAGE = process.env.FB_PAGE_ID || 'me';
const API = `https://graph.facebook.com/v23.0/${encodeURIComponent(PAGE)}/posts`;
const FIELDS = 'id,message,full_picture,permalink_url,created_time,is_published';

const token = process.env.FB_PAGE_TOKEN;
if (!token) {
  console.error('Missing FB_PAGE_TOKEN. Set it as an environment variable or GitHub secret.');
  process.exit(1);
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
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.json())?.error?.message ?? ''; } catch {}
    throw new Error(`Facebook API returned HTTP ${res.status}. ${detail} Check the token.`);
  }
  const body = await res.json();
  const posts = (body.data ?? []).filter((p) => p.is_published !== false && (p.message || p.full_picture));
  if (!posts.length) throw new Error('Facebook API returned no posts with text or image.');

  // Newest first.
  const post = posts[0];
  const imageUrl = post.full_picture ?? null;
  const postDate = (post.created_time ?? '').slice(0, 10);
  // permalink_url points to a wrong profile id on "new Pages experience" pages, so the link
  // does not open the post. facebook.com/<PAGEID_POSTID> works on computers but the phone app says
  // "not available", so use facebook.com/<PAGEID>/posts/<POSTID>, which opens on web and in the app.
  const [pageId, postId] = String(post.id ?? '').split('_');
  const postUrl = pageId && postId
    ? `https://www.facebook.com/${pageId}/posts/${postId}`
    : (post.permalink_url ?? '');

  // A post entered by hand in /admin with a newer date wins until Facebook has something newer.
  const currentDate = String(current.date ?? '').slice(0, 10);
  if (currentDate && postDate && currentDate > postDate) {
    console.log(`Saved post (${currentDate}) is newer than Facebook's (${postDate}). Nothing changed.`);
    return;
  }
  // Same post already saved: nothing to do (also avoids replacing a hand-picked image).
  if (current.postUrl && current.postUrl === postUrl) {
    console.log('Latest Facebook post is already on the site. Nothing changed.');
    return;
  }

  // Download the image now: Facebook CDN links expire. A text-only post has no image.
  let image = '';
  if (imageUrl) {
    const imgRes = await fetch(imageUrl);
    if (!imgRes.ok) throw new Error(`Could not download the post image (HTTP ${imgRes.status}).`);
    const bytes = Buffer.from(await imgRes.arrayBuffer());
    if (bytes.length < 1000) throw new Error('Downloaded image is too small; keeping the old one.');
    mkdirSync(IMG_DIR, { recursive: true });
    const tmpImg = IMG_PATH + '.tmp';
    writeFileSync(tmpImg, bytes);
    renameSync(tmpImg, IMG_PATH);
    // ?v= changes with every post, so browsers do not show a cached old image.
    image = `/images/facebook/latest.jpg?v=${encodeURIComponent(post.id)}`;
  }

  const data = {
    image,
    caption: (post.message ?? '').trim(),
    postUrl,
    date: postDate,
    keepManual: false,
  };
  const tmpJson = JSON_PATH + '.tmp';
  writeFileSync(tmpJson, JSON.stringify(data, null, 2) + '\n', 'utf8');
  renameSync(tmpJson, JSON_PATH);

  console.log(`OK: latest post ${post.id} (${data.date}) saved.`);
}

main().catch((err) => {
  console.error('Facebook fetch failed:', err.message);
  process.exit(1);
});

// Tells Bing (and the other IndexNow search engines) which pages are new or changed, so they are crawled within hours.
// Run from the site root, after the deploy is live:
//   node tools/indexnow.mjs --since <commit>   pages changed since that commit (only pages listed in sitemap.xml)
//   node tools/indexnow.mjs --all              every page in sitemap.xml
//   node tools/indexnow.mjs /blog/some-post    specific pages
// Add --dry-run to print the list without sending anything.
import { readFileSync, readdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const SITE = 'https://upscaleleadmarketing.co.uk';
const args = process.argv.slice(2);
const dry = args.includes('--dry-run');
const rest = args.filter(a => a !== '--dry-run');

const keyFile = readdirSync('.').find(f => /^[0-9a-f]{32}\.txt$/.test(f));
if (!keyFile) { console.error('No IndexNow key file (32 hex characters .txt) in the site root.'); process.exit(1); }
const key = readFileSync(keyFile, 'utf8').trim();

const inSitemap = new Set([...readFileSync('sitemap.xml', 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1].replace(/\/$/, '')));
const toUrl = p => {
  if (p.startsWith('http')) return p.replace(/\/$/, '');
  p = p.replace(/^\//, '').replace(/\.html$/, '').replace(/(^|\/)index$/, '');
  return (SITE + '/' + p).replace(/\/$/, '');
};

let urls;
if (rest[0] === '--all') urls = [...inSitemap];
else if (rest[0] === '--since') {
  if (!rest[1]) { console.error('Usage: --since <commit>'); process.exit(1); }
  const files = execFileSync('git', ['diff', '--name-only', '--diff-filter=AMR', rest[1], 'HEAD'], { encoding: 'utf8' }).split('\n').filter(f => f.endsWith('.html'));
  urls = files.map(toUrl).filter(u => inSitemap.has(u));
} else urls = rest.map(toUrl);
urls = [...new Set(urls)].map(u => (u === SITE ? SITE + '/' : u));

if (!urls.length) { console.log('No indexable pages to send.'); process.exit(0); }
console.log(urls.join('\n'));
console.log(`${urls.length} page(s)`);
if (dry) { console.log('Dry run: nothing sent.'); process.exit(0); }

const keyLocation = `${SITE}/${keyFile}`;
const live = await fetch(keyLocation + '?v=' + Date.now()).then(r => (r.ok ? r.text() : '')).catch(() => '');
if (live.trim() !== key) { console.error(`The key file is not live at ${keyLocation}. Deploy first.`); process.exit(1); }

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(SITE).host, key, keyLocation, urlList: urls }),
});
const meaning = { 200: 'accepted', 202: 'received, key check pending', 400: 'bad request', 403: 'key not valid', 422: 'URLs do not match the site or key', 429: 'too many requests' };
console.log(`IndexNow: ${res.status} ${meaning[res.status] || res.statusText}`);
process.exit(res.status === 200 || res.status === 202 ? 0 : 1);

// Browser recheck for sites where scripts/find_emails.py found no email.
// Usage: node scripts/recheck_emails_browser.js sites.json out.json  (sites.json: [{"key":..., "url":...}])
const { chromium } = require('playwright');
const fs = require('fs');
const sites = JSON.parse(fs.readFileSync(process.argv[2]));
const RE = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,24}/g;
const AT = /([A-Za-z0-9._%+\-]+)\s*[\[\(]\s*at\s*[\]\)]\s*([A-Za-z0-9\-]+(?:\s*[\[\(]?\s*dot\s*[\]\)]?\s*[A-Za-z0-9\-]+)+)/gi;
const BAD = /\.(png|jpe?g|gif|webp|svg|css|js)$|example\.|sentry|wixpress|mysite\.com|domain\.com|domainname|website\.com|sample\.|yourdomain|@email\.com|noreply|no-reply|godaddy|squarespace|wordpress|@2x/i;
const CONTACT = /contact|about|get-in-touch|enquir|book|find-us|privacy|quote/i;
function grab(html, text) {
  let f = (html.match(RE) || []).concat(html.match(/mailto:([^"'?>\s]+)/gi)?.map(m => decodeURIComponent(m.slice(7))) || []);
  for (const m of text.matchAll(AT)) f.push(m[1] + '@' + m[2].replace(/\s*[\[\(]?\s*dot\s*[\]\)]?\s*/gi, '.'));
  return [...new Set(f.map(e => e.toLowerCase().replace(/^\.+|\.+$/g, '')))].filter(e => !BAD.test(e) && e.length < 60);
}
async function check(b, s) {
  const ctx = await b.newContext({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', ignoreHTTPSErrors: true });
  const p = await ctx.newPage();
  const r = { key: s.key, emails: [] , note: '' };
  const host = s.url.replace(/^https?:\/\//, '').replace(/\/.*$/, '');
  const tries = [...new Set(['https://' + host + '/', 'https://' + (host.startsWith('www.') ? host.slice(4) : 'www.' + host) + '/', s.url])];
  let ok = false;
  for (const u of tries) {
    try {
      const resp = await p.goto(u, { timeout: 25000, waitUntil: 'domcontentloaded' });
      await p.waitForTimeout(2500);
      r.http = resp ? resp.status() : null;
      if (r.http && r.http < 400) { ok = true; break; }
    } catch (e) { r.note = String(e).split('\n')[0].slice(0, 60); }
  }
  if (!ok) { r.note = r.note || ('http ' + r.http); await ctx.close(); return r; }
  try {
    let found = grab(await p.content(), await p.evaluate(() => document.body ? document.body.innerText : ''));
    const links = [...new Set(await p.$$eval('a', (a) => a.map(x => x.href)))].filter(h => h.includes(host.replace(/^www\./, '')) && /contact|about|get-in-touch|enquir|quote|find-us/i.test(h)).slice(0, 3);
    r.form = (await p.$$('form textarea, form input[type=email]')).length > 0;
    for (const l of links) {
      if (found.length) break;
      try { await p.goto(l, { timeout: 20000, waitUntil: 'domcontentloaded' }); await p.waitForTimeout(2000);
        found = found.concat(grab(await p.content(), await p.evaluate(() => document.body ? document.body.innerText : '')));
        r.form = r.form || (await p.$$('form textarea, form input[type=email]')).length > 0; } catch (e) {}
    }
    const fb = (await p.$$eval('a', a => a.map(x => x.href))).find(h => /facebook\.com\/(?!sharer|share|plugins|tr\?)/i.test(h));
    r.facebook = fb || '';
    r.emails = [...new Set(found)];
  } catch (e) { r.note = String(e).slice(0, 60); }
  await ctx.close();
  return r;
}
(async () => {
  const b = await chromium.launch();
  const out = []; let i = 0;
  async function worker() { while (i < sites.length) { const s = sites[i++]; out.push(await check(b, s)); } }
  await Promise.all(Array.from({ length: 8 }, worker));
  await b.close();
  fs.writeFileSync(process.argv[3], JSON.stringify(out, null, 1));
})();

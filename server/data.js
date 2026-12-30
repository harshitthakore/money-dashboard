// Public market data feeds. Used by the local server and by the Vercel function.
import https from 'node:https';
import tls from 'node:tls';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const IPO_BASE = 'https://www.alphave.in/ipo';
// On Vercel only the temp folder can be written, and it does not last.
const CACHE_FILE = path.join(os.tmpdir(), 'money-dashboard-cache.json');

let cache = {};
try { cache = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch {}
const save = () => fs.writeFile(CACHE_FILE, JSON.stringify(cache), () => {});
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Cached lookup. If the source fails, serve the last good copy and mark it stale.
async function cached(key, ttlMs, load) {
  const hit = cache[key];
  if (hit && Date.now() - hit.at < ttlMs) return { ...hit, stale: false };
  try {
    const data = await load();
    cache[key] = { at: Date.now(), data };
    save();
    return { ...cache[key], stale: false };
  } catch (e) {
    if (hit) return { ...hit, stale: true, error: e.message };
    throw e;
  }
}

async function get(url, type = 'json') {
  const ua = url.includes('yahoo') ? 'Mozilla/5.0' : 'personal-ipo-dashboard';
  const r = await fetch(url, { headers: { 'user-agent': ua }, signal: AbortSignal.timeout(20000) });
  if (!r.ok) throw new Error(`${new URL(url).host} replied ${r.status}`);
  return type === 'json' ? r.json() : r.text();
}

// ---------- Stocks, ETFs, indices, FX (Yahoo Finance, unofficial feed) ----------
const quote = symbol => cached('q:' + symbol, 5 * 60e3, async () => {
  const j = await get(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1y&interval=1d`);
  const r = j.chart?.result?.[0];
  if (!r) throw new Error('unknown symbol ' + symbol);
  const offset = r.meta.gmtoffset || 0;
  const day = t => new Date((t + offset) * 1000).toISOString().slice(0, 10);
  const closes = r.indicators.quote[0].close;
  const history = (r.timestamp || []).map((t, i) => [day(t), closes[i]]).filter(p => p[1] != null);
  const price = r.meta.regularMarketPrice;
  const priceDay = day(r.meta.regularMarketTime);
  const earlier = history.filter(p => p[0] < priceDay);
  return {
    symbol, price, currency: r.meta.currency,
    name: r.meta.longName || r.meta.shortName || symbol,
    prevClose: earlier.length ? earlier[earlier.length - 1][1] : price,
    time: r.meta.regularMarketTime * 1000, history,
  };
});

const search = q => cached('s:' + q.toLowerCase(), 24 * 3600e3, async () => {
  const j = await get(`https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=8&newsCount=0`);
  return (j.quotes || []).filter(x => x.symbol).map(x => ({
    symbol: x.symbol, name: x.longname || x.shortname || x.symbol, exchange: x.exchDisp, kind: x.quoteType,
  }));
});

// ---------- Mutual funds (mfapi.in, which republishes AMFI NAVs) ----------
const fundSearch = q => cached('fs:' + q.toLowerCase(), 24 * 3600e3, () =>
  get('https://api.mfapi.in/mf/search?q=' + encodeURIComponent(q)));

// AMFI's own daily file is the official NAV and is often days ahead of mfapi.
let amfi = { at: 0, map: new Map() };
async function officialNav(code) {
  if (Date.now() - amfi.at > 3 * 3600e3) {
    const text = await get('https://portal.amfiindia.com/spages/NAVAll.txt', 'text');
    const map = new Map();
    for (const line of text.split('\n')) {
      const f = line.trim().split(';');
      const d = new Date(f.at(-1) + ' 12:00 UTC'), nav = Number(f.at(-2));
      if (f.length > 4 && /^\d+$/.test(f[0]) && nav > 0 && !isNaN(d)) map.set(f[0], [d.toISOString().slice(0, 10), nav]);
    }
    if (map.size) amfi = { at: Date.now(), map };
  }
  return amfi.map.get(code);
}

async function fundWithLatest(code) {
  const r = await fund(code);
  let latest;
  try { latest = await officialNav(code); } catch {}
  const history = [...r.data.history];
  if (latest && latest[0] > history.at(-1)[0]) history.push(latest);
  return { ...r, data: { ...r.data, history, official: !!latest } };
}

const fund = code => cached('f:' + code, 3 * 3600e3, async () => {
  const j = await get('https://api.mfapi.in/mf/' + code);
  if (!j.data?.length) throw new Error('unknown scheme ' + code);
  const history = j.data.map(d => [d.date.split('-').reverse().join('-'), Number(d.nav)])
    .filter(p => p[1] > 0).sort((a, b) => a[0].localeCompare(b[0]));
  return { code, name: j.meta.scheme_name, category: j.meta.scheme_category, history };
});

// ---------- IPOs (alphave.in public pages) ----------
const pipes = h => h.replace(/<(script|style)[\s\S]*?<\/\1>/g, '').replace(/<[^>]+>/g, '|').replace(/\|+/g, '|');
const num = s => (s == null ? null : Number(String(s).replace(/,/g, '')));
const isoDate = s => {
  const d = new Date(s + ' 12:00 UTC');
  return isNaN(d) ? null : d.toISOString().slice(0, 10);
};

function parseIpo(slug, html) {
  const faq = {};
  for (const m of html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)) {
    const j = JSON.parse(m[1]);
    for (const g of [].concat(j['@graph'] || j))
      if (g['@type'] === 'FAQPage') for (const q of g.mainEntity) faq[q.name] = q.acceptedAnswer.text;
  }
  const all = Object.values(faq).join('\n');
  const text = pipes(html);
  const pick = re => all.match(re) || [];
  const name = (Object.keys(faq).join('\n').match(/What is (.+?) IPO GMP today\?/) || [])[1];
  if (!name) throw new Error('page layout not recognised: ' + slug);

  const band = pick(/IPO price band is ₹([\d,.]+) to ₹([\d,.]+)/);
  const fixed = pick(/IPO price is ₹([\d,.]+) per share/);
  const price = num(band[2] ?? fixed[1]);
  const lot = pick(/(?:One lot is|minimum application is) ([\d,]+) shares[^.]*?costs? ₹([\d,]+)/);
  const sub = pick(/(?:is|was) subscribed ([\d,.]+)× overall as of ([^:]+:\d\d [ap]m):? ?QIB ([\d,.]+)×, non-institutional ([\d,.]+)× and (?:retail|individual investors) ([\d,.]+)×/);
  const dates = pick(/opens on (\d+ \w+ \d{4}) and closes on (\d+ \w+ \d{4})/);
  const listing = pick(/scheduled to list on (\d+ \w+ \d{4}) on ([A-Z ]+?)\./);
  const listed = pick(/listed at ₹([\d,.]+), a (gain|discount) of ([\d.]+)%/);

  const gmpHistory = [...text.matchAll(/\|(\d{1,2} [A-Z][a-z]{2})\|(\d{1,2}:\d\d [AP]M)\|(-?)₹\|(-?[\d,.]+)\|/g)]
    .map(m => ({ date: m[1], time: m[2], gmp: num(m[4]) * (m[3] ? -1 : 1) }));
  const gmpNow = pick(/(?:last )?grey market premium reported for .+? is (-?)₹(-?[\d,.]+),? as of ([^.]+?(?:am|pm))/);
  const gmp = gmpNow[2] != null ? num(gmpNow[2]) * (gmpNow[1] ? -1 : 1)
    : gmpHistory.length ? gmpHistory[0].gmp : null;

  const growth = label => {
    const m = text.match(new RegExp('\\|' + label + '\\| \\|CAGR\\|([+\\-−]?)\\|([\\d,.]+)\\|%'));
    return m ? num(m[2]) * (/[-−]/.test(m[1]) ? -1 : 1) : null;
  };
  const margins = (text.match(/\|PAT margin((?:\|-?[\d.]+%)+)\|/) || [])[1];
  const fin = { revenue: growth('Revenue'), profit: growth('Profit'), margin: margins ? Number(margins.split('|').pop().replace('%', '')) : null };

  return {
    fin, slug, name, url: `${IPO_BASE}/${slug}`,
    sme: /NSE SME|BSE SME|\|IPO\|SME\|/.test(text),
    priceLow: num(band[1] ?? fixed[1]), price,
    lotShares: num(lot[1]), lotCost: num(lot[2]),
    size: num(pick(/issue size is ₹([\d,.]+) crore/)[1]),
    open: isoDate(dates[1]), close: isoDate(dates[2]), listingDate: isoDate(listing[1]),
    sub: sub[1] == null ? null : { total: num(sub[1]), asOf: sub[2], qib: num(sub[3]), nii: num(sub[4]), retail: num(sub[5]) },
    gmp, gmpAsOf: gmpNow[3] || (gmpHistory[0] ? `${gmpHistory[0].date} ${gmpHistory[0].time}` : null),
    gmpHistory,
    listPrice: num(listed[1]),
    listGain: listed[3] == null ? null : num(listed[3]) * (listed[2] === 'discount' ? -1 : 1),
  };
}

let ipoJob = null;
function loadIpos() {
  ipoJob ||= cached('ipos', 20 * 60e3, async () => {
    const hub = await get(IPO_BASE, 'text');
    const slugs = [...new Set([...hub.matchAll(/href="\/ipo\/([a-z0-9-]+)"/g)].map(m => m[1]))].slice(0, 60);
    if (!slugs.length) throw new Error('no IPOs found; the source page may have changed');
    const items = [];
    let failed = 0;
    for (const slug of slugs) {
      const key = 'ipo2:' + slug;
      const old = cache[key];
      // Listed issues never change; live ones are re-read every 15 minutes.
      const ttl = old?.data.listPrice != null ? 30 * 864e5 : 15 * 60e3;
      try {
        const r = await cached(key, ttl, async () => {
          await sleep(400); // be polite to the source
          return parseIpo(slug, await get(`${IPO_BASE}/${slug}`, 'text'));
        });
        items.push({ ...r.data, fetchedAt: r.at, stale: r.stale });
      } catch { failed++; }
    }
    return { items, failed };
  }).finally(() => { ipoJob = null; });
  return ipoJob;
}

// ---------- Headlines (Google News RSS) ----------
const unescape = s => s.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
const news = q => cached('n:' + q.toLowerCase(), 30 * 60e3, async () => {
  const xml = await get('https://news.google.com/rss/search?hl=en-IN&gl=IN&ceid=IN:en&q=' + encodeURIComponent(q + ' when:14d'), 'text');
  const tag = (item, name) => unescape((item.match(new RegExp('<' + name + '[^>]*>([\\s\\S]*?)</' + name + '>')) || [])[1] || '');
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)]
    .map(m => ({ title: tag(m[1], 'title'), link: tag(m[1], 'link'), source: tag(m[1], 'source'), date: Date.parse(tag(m[1], 'pubDate')) || 0 }))
    .filter(n => n.link.startsWith('https://')).sort((a, b) => b.date - a.date).slice(0, 6);
});

// ---------- US and Korean IPOs ----------
const rows = (html, cell) => [...html.matchAll(/<tr[^>]*>((?:(?!<tr)[\s\S])*?)<\/tr>/g)]
  .map(m => [...m[1].matchAll(new RegExp('<' + cell + '[^>]*>([\\s\\S]*?)</' + cell + '>', 'g'))]
    .map(c => c[1].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&#39;|&#x27;/g, "'").replace(/\s+/g, ' ').trim()));

const usIpos = () => cached('us-ipos', 3600e3, async () => {
  const html = await get('https://stockanalysis.com/ipos/', 'text');
  const recent = rows(html, 'td').filter(c => c.length >= 6 && /^\w{3} \d{1,2}, \d{4}$/.test(c[0]))
    .map(c => ({ date: isoDate(c[0]), symbol: c[1], name: c[2], price: num(c[3].replace('$', '')), now: num(c[4].replace('$', '')), gain: num(c[5].replace('%', '')) }));
  if (!recent.length) throw new Error('US IPO page layout not recognised');
  return { recent: recent.slice(0, 40) };
});

// This site's older DHE key is too weak for Node. Leave DHE out so another
// suite is negotiated; certificate checks and the security level are unchanged.
const getBytes = url => new Promise((resolve, reject) => {
  const req = https.get(url, { ciphers: tls.DEFAULT_CIPHERS + ':!DHE', headers: { 'user-agent': 'Mozilla/5.0 personal-ipo-dashboard' } }, r => {
    if (r.statusCode !== 200) { r.resume(); return reject(new Error(new URL(url).host + ' replied ' + r.statusCode)); }
    const parts = [];
    r.on('data', d => parts.push(d)).on('end', () => resolve(Buffer.concat(parts))).on('error', reject);
  });
  req.setTimeout(20000, () => req.destroy(new Error('timed out'))).on('error', reject);
});
async function korean(page) {
  const body = await getBytes('https://www.38.co.kr/html/fund/index.htm?o=' + page);
  return rows(new TextDecoder('euc-kr').decode(body), 'td');
}
const value = s => { const n = Number(String(s).replace(/[,%]/g, '')); return s && s !== '-' && isFinite(n) ? n : null; };
const krIpos = () => cached('kr-ipos', 3600e3, async () => {
  const schedule = (await korean('k')).filter(c => c.length >= 6 && /^\d{4}\.\d\d\.\d\d~\d\d\.\d\d$/.test(c[1])).map(c => {
    const [from, to] = c[1].split('~');
    const open = from.replace(/\./g, '-');
    let close = open.slice(0, 5) + to.replace('.', '-');
    if (close < open) close = (Number(open.slice(0, 4)) + 1) + close.slice(4);
    return { name: c[0], open, close, price: value(c[2]), band: c[3], competition: c[4] || null, broker: c[5] };
  });
  const listed = (await korean('nw')).filter(c => c.length >= 9 && /^\d{4}\/\d\d\/\d\d$/.test(c[1])).map(c => ({
    name: c[0], date: c[1].replace(/\//g, '-'), now: value(c[2]), price: value(c[4]), gain: value(c[5]), openGain: value(c[7]), firstClose: value(c[8]),
  }));
  if (!schedule.length && !listed.length) throw new Error('Korea IPO page layout not recognised');
  return { schedule, listed: listed.slice(0, 30) };
});

const SYMBOL = /^[A-Za-z0-9.^=&-]{1,30}$/;
export async function api(url) {
  const q = (url.searchParams.get('q') || '').trim().slice(0, 80);
  if (url.pathname === '/api/quote') {
    const s = url.searchParams.get('symbol') || '';
    if (!SYMBOL.test(s)) throw new Error('bad symbol');
    return quote(s);
  }
  if (url.pathname === '/api/search' && q) return search(q);
  if (url.pathname === '/api/fund-search' && q) return fundSearch(q);
  if (url.pathname === '/api/fund') {
    const code = url.searchParams.get('code') || '';
    if (!/^\d{1,9}$/.test(code)) throw new Error('bad scheme code');
    return fundWithLatest(code);
  }
  if (url.pathname === '/api/ipos') return loadIpos();
  if (url.pathname === '/api/us-ipos') return usIpos();
  if (url.pathname === '/api/kr-ipos') return krIpos();
  if (url.pathname === '/api/news' && q) return news(q);
  return null;
}


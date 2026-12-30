// One request handler for /api/*, shared by the local server and Vercel.
import crypto from 'node:crypto';
import { api } from './data.js';

const DAYS = 30;
const sha = s => crypto.createHash('sha256').update(s).digest();
const same = (a, b) => crypto.timingSafeEqual(sha(a), sha(b));
const sign = (expires, secret) => crypto.createHmac('sha256', secret).update('session:' + expires).digest('hex');

// The password comes only from the APP_PASSWORD setting. It is never in the code.
function settings() {
  const password = process.env.APP_PASSWORD || '';
  const online = !!process.env.VERCEL;
  // On this computer, no password set means no login. Online, it must be set.
  return { password, online, required: online || !!password, usable: password.length >= 12 };
}

function signedIn(req, password) {
  const token = /(?:^|;\s*)session=(\d+)\.([0-9a-f]{64})/.exec(req.headers.cookie || '');
  return !!token && Number(token[1]) > Date.now() && same(token[2], sign(token[1], password));
}

const cookie = (value, maxAge, online) => `session=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${online ? '; Secure' : ''}`;

async function body(req) {
  if (req.body !== undefined) return typeof req.body === 'string' ? JSON.parse(req.body) : req.body; // Vercel parses it
  let text = '';
  for await (const chunk of req) { text += chunk; if (text.length > 2000) throw new Error('too large'); }
  return JSON.parse(text || '{}');
}

export default async function handler(req, res) {
  const send = (code, data, headers = {}) => {
    res.writeHead(code, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
    res.end(JSON.stringify(data));
  };
  const url = new URL(req.url, 'http://localhost');
  // On Vercel the rewrite passes the route as ?route=name.
  const route = url.searchParams.get('route') || url.pathname.replace(/^\/api\//, '');
  url.pathname = '/api/' + route;
  const { password, online, required, usable } = settings();
  try {
    if (required && !usable) return send(503, { error: 'Set APP_PASSWORD (12 characters or more) to use this dashboard.' });
    if (route === 'session') return send(200, { required, signedIn: !required || signedIn(req, password) });
    if (route === 'login' || route === 'logout') {
      // A JSON content type cannot be sent by a form on another site.
      if (req.method !== 'POST' || !/^application\/json/.test(req.headers['content-type'] || '')) return send(405, { error: 'not allowed' });
      if (route === 'logout') return send(200, {}, { 'set-cookie': cookie('', 0, online) });
      const given = String((await body(req)).password || '');
      if (!required || !same(given, password)) {
        await new Promise(r => setTimeout(r, 1500)); // slow down guessing
        return send(401, { error: 'Wrong password.' });
      }
      const expires = Date.now() + DAYS * 864e5;
      return send(200, {}, { 'set-cookie': cookie(`${expires}.${sign(String(expires), password)}`, DAYS * 86400, online) });
    }
    if (required && !signedIn(req, password)) return send(401, { error: 'Please sign in.' });
    const out = await api(url);
    return out ? send(200, out) : send(404, { error: 'not found' });
  } catch (e) {
    return send(502, { error: e.message });
  }
}

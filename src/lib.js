// Formatting and money maths. No React in here.
export const inr = v => v == null || !isFinite(v) ? '–' : '₹' + Math.round(v).toLocaleString('en-IN');
export const n2 = v => v == null || !isFinite(v) ? '–' : v.toLocaleString('en-IN', { maximumFractionDigits: 2 });
export const pct = v => v == null || !isFinite(v) ? '–' : (v > 0 ? '+' : '') + v.toFixed(1) + '%';
export const cls = v => v > 0 ? 'up' : v < 0 ? 'down' : '';
export const iso = d => d.toISOString().slice(0, 10);
export const today = iso(new Date(Date.now() - new Date().getTimezoneOffset() * 60000));
export const nice = d => d ? new Date(d + 'T12:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }) : '–';
export const SIGN = { INR: '₹', USD: '$', KRW: '₩' };
export const FX = { USD: 'INR=X', KRW: 'KRWINR=X' };

export async function api(path) {
  const r = await fetch(path);
  const j = await r.json();
  if (r.status === 401) location.reload(); // sign-in expired
  if (!r.ok) throw new Error(j.error || r.status);
  return j;
}

// Last value on or before a date in a sorted [date, value] list.
export function at(history, date) {
  let lo = 0, hi = history.length - 1, v = null;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (history[m][0] <= date) { v = history[m][1]; lo = m + 1; } else hi = m - 1; }
  return v;
}

export function monthsLater(date, n) {
  const d = new Date(date + 'T12:00Z'), day = d.getUTCDate();
  d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n);
  d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  return iso(d);
}

// Rupees per unit of a currency, and its history.
export const fxOf = (cur, quotes) => cur === 'INR' ? { price: 1, history: null } : quotes[FX[cur]];

// Annual return for dated cash flows (money in negative, value out positive).
export function xirr(flows) {
  const t0 = Date.parse(flows[0][0]);
  const npv = r => flows.reduce((s, [d, a]) => s + a / Math.pow(1 + r, (Date.parse(d) - t0) / 31557600000), 0);
  let lo = -0.99, hi = 10;
  if (npv(lo) * npv(hi) > 0) return null;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (npv(lo) * npv(m) <= 0) hi = m; else lo = m; }
  return lo * 100;
}

export function bondMath(h) {
  const freq = h.freq || 1, pay = h.face * h.coupon / 100 / freq;
  const dates = [];
  if (h.maturity) for (let i = 0; i < 600; i++) { const d = monthsLater(h.maturity, -i * 12 / freq); if (d <= today) break; dates.unshift(d); }
  const price = h.price || h.avg;
  let ytm = null;
  if (dates.length) ytm = xirr([[today, -price], ...dates.map((d, i) => [d, pay + (i === dates.length - 1 ? h.face : 0)])]);
  return { next: dates[0], pay: pay * h.qty, yearly: pay * freq * h.qty, ytm };
}

export function value(h, quotes, funds) {
  const out = { h, name: h.name || h.symbol || h.code, price: null, value: null, cost: null, day: 0, currency: 'INR' };
  if (h.type === 'Mutual fund') {
    const f = funds[h.code];
    out.cost = h.invested;
    if (f) {
      const last = f.history.at(-1), prev = f.history.at(-2) || last;
      Object.assign(out, { name: f.name, price: last[1], asOf: last[0], value: last[1] * h.units, day: Date.parse(last[0]) - Date.parse(prev[0]) <= 4 * 864e5 ? (last[1] - prev[1]) * h.units : 0 });
    }
  } else if (h.type === 'Bond') {
    const p = h.price || h.avg;
    Object.assign(out, { price: p, asOf: 'typed by you', value: p * h.qty, cost: h.avg * h.qty });
  } else {
    const q = quotes[h.symbol];
    if (q) {
      const fx = fxOf(q.currency, quotes);
      if (!(q.currency in SIGN)) { out.name = `${q.name} (priced in ${q.currency}, not supported)`; return out; }
      const rate = fx?.price;
      const buyRate = q.currency !== 'INR' ? (h.fxBuy || (fx && h.date && at(fx.history, h.date)) || rate) : 1;
      Object.assign(out, {
        name: q.name, price: q.price, currency: q.currency, asOf: new Date(q.time).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
        value: rate ? q.price * h.qty * rate : null, cost: h.avg * h.qty * (buyRate || 1),
        day: rate ? (q.price - q.prevClose) * h.qty * rate : 0,
      });
    }
  }
  out.pl = out.value == null ? null : out.value - out.cost;
  out.plPct = out.pl == null || !out.cost ? null : out.pl / out.cost * 100;
  return out;
}

// What today's holdings would have been worth on each past trading day.
export function backtest(holdings, quotes, funds) {
  const nifty = quotes['^NSEI'];
  if (!nifty) return null;
  const parts = holdings.map(h => {
    if (h.type === 'Mutual fund') return funds[h.code] && { q: h.units, hist: funds[h.code].history, cur: 'INR' };
    if (h.type === 'Bond') return null;
    const q = quotes[h.symbol];
    return q && q.currency in SIGN && fxOf(q.currency, quotes) && { q: h.qty, hist: q.history, cur: q.currency };
  }).filter(Boolean);
  if (!parts.length) return null;
  const rows = [];
  for (const [d, idx] of nifty.history) {
    let total = 0, ok = true;
    for (const p of parts) {
      const px = at(p.hist, d), rate = p.cur === 'INR' ? 1 : at(fxOf(p.cur, quotes).history, d);
      if (px == null || !rate) { ok = false; break; }
      total += p.q * px * rate;
    }
    if (ok) rows.push([d, total, idx]);
  }
  return rows;
}

// ---------- IPOs ----------
export const gmpPct = i => i.gmp == null || !i.price ? null : i.gmp / i.price * 100;
// Last premium recorded before listing day's opening, against what actually happened.
export const pastListings = ipo => (ipo?.items || []).filter(i => i.listGain != null && i.gmpHistory.length && i.price)
  .map(i => ({ ...i, implied: i.gmpHistory[0].gmp / i.price * 100 }));
export function quantile(a, q) { const s = [...a].sort((x, y) => x - y), i = (s.length - 1) * q, l = Math.floor(i); return s[l] + (s[Math.ceil(i)] - s[l]) * (i - l); }

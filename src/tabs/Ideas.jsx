// News & signals: headlines plus simple, visible checks. A screen, not advice.
import { useState } from 'react';
import { useStore } from '../store.jsx';
import { api, gmpPct, inr, nice, pastListings, pct, quantile, today } from '../lib.js';
import { Board, Card, Headlines, Table } from '../ui.jsx';

const IPO_CHECKS = [
  ['Grey-market premium of 10% or more', i => i.premium == null ? null : i.premium >= 10],
  ['Institutions bid 5× or more', i => i.sub ? i.sub.qib >= 5 : null],
  ['Overall subscription 10× or more', i => i.sub ? i.sub.total >= 10 : null],
];
const score = i => IPO_CHECKS.filter(c => c[1](i)).length;

function stockChecks(q, nifty) {
  const v = q.history.map(p => p[1]);
  if (v.length < 200) return null;
  const avg = n => v.slice(-n).reduce((a, b) => a + b) / n;
  const out = [
    ['Price above its 200-day average', q.price > avg(200)],
    ['50-day average above 200-day average', avg(50) > avg(200)],
    ['Within 15% of its 1-year high close', q.price >= Math.max(...v) * 0.85],
  ];
  if (q.currency === 'INR' && nifty) out.push(['Beat the Nifty 50 over the year', q.price / v[0] > nifty.price / nifty.history[0][1]]);
  return out;
}
const Marks = ({ list }) => list.map(([label, ok]) => (
  <div key={label}><span className={ok ? 'up' : ok === false ? 'down' : 'mute'}>{ok ? '✔' : ok === false ? '✘' : '?'}</span> {label}</div>
));

function News({ query }) {
  const [state, setState] = useState(null);
  async function load() {
    setState({ loading: true });
    try { setState({ list: (await api('/api/news?q=' + encodeURIComponent(query))).data }); }
    catch (e) { setState({ error: e.message }); }
  }
  return (
    <>
      <p><button onClick={load}>Show recent headlines</button></p>
      {state?.loading && <p className="mute">Loading…</p>}
      {state?.error && <p className="down">{state.error}</p>}
      {state?.list && <Headlines list={state.list} empty="No headlines in the last 14 days." />}
    </>
  );
}

export default function Ideas() {
  const { holdings, quotes, ipo, loadQuotes } = useStore();
  const [extra, setExtra] = useState([]);
  const [text, setText] = useState('');
  const [hits, setHits] = useState(null);

  const past = pastListings(ipo).map(x => ({ ...x, premium: x.implied }));
  const tested = [0, 1, 2, 3].map(n => ({ n, set: past.filter(i => i.sub && score(i) === n) }));
  const open = (ipo?.items || []).filter(i => i.listPrice == null && i.close >= today);
  const held = holdings.filter(h => h.symbol).map(h => h.symbol);
  const stocks = [...new Set([...held, ...extra])].map(s => quotes[s]).filter(Boolean);

  async function search(e) {
    e.preventDefault();
    if (!text.trim()) return;
    try { setHits({ list: (await api('/api/search?q=' + encodeURIComponent(text.trim()))).data.filter(h => ['EQUITY', 'ETF'].includes(h.kind)).slice(0, 6) }); }
    catch (err) { setHits({ error: err.message }); }
  }
  async function pick(symbol) {
    const { failed } = await loadQuotes([symbol]);
    if (failed.length) return setHits({ error: 'Could not read ' + symbol });
    setExtra(x => x.includes(symbol) ? x : [symbol, ...x]);
    setHits(null);
  }

  return (
    <>
      <Card><b>This is a research screen.</b> <span className="mute">It cannot tell what a price will do, and ticking every box can still lose money. Read the offer document and only invest what you can afford to lose.</span></Card>
      <Card title="Open IPOs against three checks">
        {!ipo ? <p className="mute">Still reading IPO pages…</p> : open.length ? (
          <div className="two">{open.map(i => {
            const x = { ...i, premium: gmpPct(i) };
            return (
              <div className="card" key={i.slug}>
                <h2>{i.name}<Board i={i} /><span className="tag">{i.close === today ? 'Closes today' : 'Closes ' + nice(i.close)}</span></h2>
                <p><b>{score(x)} of 3</b> checks met · minimum {inr(i.lotCost)}</p>
                <Marks list={IPO_CHECKS.map(c => [c[0], c[1](x)])} />
                {i.sme && <p className="mute">SME shares need a much larger minimum and can be hard to sell.</p>}
                <News query={i.name + ' IPO'} />
              </div>
            );
          })}</div>
        ) : <p className="mute">No IPO is open for bidding right now.</p>}
        <h2>Did these checks work before?</h2>
        <Table head={['Checks met', 'Past listings', 'Middle listing-day open', 'Opened above issue price']}>
          {tested.map(t => <tr key={t.n}><td>{t.n} of 3</td><td>{t.set.length}</td><td>{t.set.length ? pct(quantile(t.set.map(i => i.listGain), .5)) : '–'}</td><td>{t.set.length ? `${t.set.filter(i => i.listGain > 0).length} of ${t.set.length}` : '–'}</td></tr>)}
        </Table>
        <p className="mute">A few weeks of listings only, using final figures that you won't have until bidding closes. Too small to rely on.</p>
      </Card>
      <Card title="Stock and ETF trend checks">
        <form onSubmit={search}><label>Check another share<input value={text} onChange={e => setText(e.target.value)} placeholder="e.g. TCS, Infosys, AAPL" autoComplete="off" /></label><button className="go">Check</button></form>
        {hits?.error && <p className="down">{hits.error}</p>}
        {hits?.list && (hits.list.length ? hits.list.map(h => <button className="hit" key={h.symbol} onClick={() => pick(h.symbol)}>{h.name} · {h.symbol} · {h.exchange}</button>) : <p className="mute">No match.</p>)}
        <p className="mute">These describe the past year's price. They have not been tested as a way to make money.</p>
        <div className="two">
          {stocks.length ? stocks.map(q => {
            const c = stockChecks(q, quotes['^NSEI']);
            return (
              <div className="card" key={q.symbol}>
                <h2>{q.name}<span className="tag">{held.includes(q.symbol) ? 'You hold this' : 'Looked up'}</span></h2>
                {c ? <><p><b>{c.filter(x => x[1]).length} of {c.length}</b> met</p><Marks list={c} /></> : <p className="mute">Listed too recently for these checks (under 200 trading days).</p>}
                <News query={q.name.replace(/ (Limited|Ltd\.?|Inc\.?)$/i, '') + ' share'} />
              </div>
            );
          }) : <p className="mute">Add a holding or look one up.</p>}
        </div>
      </Card>
    </>
  );
}

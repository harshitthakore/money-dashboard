// US and Korea: the past year, big companies, your holdings and IPOs.
import { useEffect, useState } from 'react';
import { useStore } from '../store.jsx';
import { SIGN, api, at, cls, fxOf, inr, n2, nice, pct, today, value } from '../lib.js';
import { Card, Ext, LineChart, Pct, Table } from '../ui.jsx';

const MARKETS = {
  us: {
    name: 'US', cur: 'USD', types: ['US stock', 'ETF'], api: '/api/us-ipos',
    indices: [['^GSPC', 'S&P 500'], ['^IXIC', 'Nasdaq'], ['^DJI', 'Dow Jones']],
    groups: [
      ['Large companies', [['AAPL'], ['MSFT'], ['NVDA'], ['GOOGL'], ['AMZN'], ['META'], ['AVGO'], ['TSLA']]],
      ['Sectors (through sector ETFs)', [['XLK', 'Technology'], ['XLF', 'Finance'], ['XLV', 'Health care'], ['XLE', 'Energy'], ['XLY', 'Consumer discretionary'], ['XLP', 'Consumer staples'], ['XLI', 'Industrials']]],
    ],
  },
  korea: {
    name: 'Korea', cur: 'KRW', types: ['Korean stock'], api: '/api/kr-ipos',
    indices: [['^KS11', 'KOSPI'], ['^KQ11', 'KOSDAQ']],
    groups: [['Large companies', [['005930.KS', 'Samsung Electronics'], ['000660.KS', 'SK hynix'], ['373220.KS', 'LG Energy Solution'], ['005380.KS', 'Hyundai Motor'], ['000270.KS', 'Kia'], ['035420.KS', 'NAVER'], ['207940.KS', 'Samsung Biologics'], ['105560.KS', 'KB Financial']]]],
  },
};

// One year of a series, in its own currency and converted to rupees.
function stats(q, quotes) {
  const own = q.history, fx = fxOf(q.currency, quotes);
  const rupees = q.currency === 'INR' ? own : own.map(([d, v]) => [d, fx && at(fx.history, d) * v]).filter(p => p[1]);
  const v = own.map(p => p[1]);
  let peak = v[0], fall = 0;
  for (const x of v) { peak = Math.max(peak, x); fall = Math.min(fall, x / peak - 1); }
  const moves = v.slice(1).map((x, i) => x / v[i] - 1), mean = moves.reduce((a, b) => a + b, 0) / moves.length;
  const change = s => v.length > 200 && s.length ? (s.at(-1)[1] / s[0][1] - 1) * 100 : null;
  return {
    year: change(own), inr: change(rupees), rupees, fall: fall * 100,
    swing: Math.sqrt(moves.reduce((a, b) => a + (b - mean) ** 2, 0) / (moves.length - 1) * 252) * 100,
    fromHigh: (v.at(-1) / Math.max(...v) - 1) * 100,
  };
}
function monthly(history) {
  const ends = new Map();
  history.forEach(([d, v]) => ends.set(d.slice(0, 7), v));
  const list = [...ends];
  return list.slice(1).map(([m, v], i) => [m, (v / list[i][1] - 1) * 100]).slice(-12);
}
const monthName = m => new Date(m + '-15').toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

function IpoBlock({ market, ipo }) {
  if (ipo.error) return <Card className="down">Could not read IPO data: {ipo.error}</Card>;
  if (!ipo.data) return <Card>Reading IPO data…</Card>;
  const note = <p className="mute">Read {new Date(ipo.at).toLocaleString('en-IN')}{ipo.stale ? ' (OLD COPY: source unreachable)' : ''}. No grey-market premium is collected for this market, so none is shown.</p>;
  if (market === 'us') return (
    <Card title="US: recent IPOs">
      {note}
      <Table head={['Company', 'Listed', 'IPO price', 'Price now', 'Since IPO']}>
        {ipo.data.recent.map(i => <tr key={i.symbol}><td>{i.name} <span className="mute">{i.symbol}</span></td><td>{nice(i.date)}</td><td>${n2(i.price)}</td><td>${n2(i.now)}</td><Pct v={i.gain} /></tr>)}
      </Table>
      <p className="mute">Many $10 entries are blank-cheque companies (SPACs). Upcoming dates are usually set only about a week ahead: <Ext href="https://stockanalysis.com/ipos/calendar/">check the calendar</Ext>.</p>
    </Card>
  );
  const coming = ipo.data.schedule.filter(i => i.close >= today).sort((a, b) => a.open.localeCompare(b.open));
  return (
    <>
      <Card title="Korea: upcoming public subscriptions">
        {note}
        <Table head={['Company (Korean name)', 'Subscription', 'Price range ₩', 'Lead broker']}>
          {coming.length ? coming.map((i, k) => <tr key={k}><td>{i.name}</td><td>{nice(i.open)} – {nice(i.close)}</td><td>{i.band}</td><td>{i.broker}</td></tr>) : <tr><td>None announced.</td></tr>}
        </Table>
        <p className="mute">Applying usually needs a Korean brokerage account, which may not be open to you from India. Check eligibility first.</p>
      </Card>
      <Card title="Korea: recent listings">
        <Table head={['Company (Korean name)', 'Listed', 'IPO price ₩', 'First-day open', 'Price now ₩', 'Since IPO']}>
          {ipo.data.listed.map((i, k) => <tr key={k}><td>{i.name}</td><td>{nice(i.date)}</td><td>{n2(i.price)}</td><Pct v={i.openGain} /><td>{n2(i.now)}</td><Pct v={i.gain} /></tr>)}
        </Table>
      </Card>
    </>
  );
}

export default function Market({ market }) {
  const m = MARKETS[market];
  const { holdings, quotes, funds, loadQuotes, tick } = useStore();
  const [failed, setFailed] = useState(null);
  const [ipo, setIpo] = useState({});

  useEffect(() => {
    loadQuotes([...[...m.indices, ...m.groups.flatMap(g => g[1])].map(x => x[0]), '^NSEI', 'INR=X', 'KRWINR=X']).then(r => setFailed(r.failed));
    api(m.api).then(r => setIpo({ data: r.data, at: r.at, stale: r.stale })).catch(e => setIpo({ error: e.message }));
  }, [market, tick, loadQuotes]);

  if (!failed) return <Card>Reading market data…</Card>;
  const read = ([s, label]) => ({ s, label: label || quotes[s].name, q: quotes[s], ...stats(quotes[s], quotes) });
  const idx = m.indices.filter(([s]) => quotes[s]).map(read);
  if (!idx.length) return <Card className="down">No market data could be read. Press Refresh.</Card>;
  const nifty = quotes['^NSEI'] && stats(quotes['^NSEI'], quotes);
  const main = idx[0];
  let chart = null;
  if (nifty) {
    const days = main.rupees.map(p => p[0]).filter(d => at(nifty.rupees, d));
    const line = series => days.map(d => at(series, d) / at(series, days[0]) * 100);
    chart = <LineChart series={[{ name: main.label + ' in ₹', color: 'var(--accent)', points: line(main.rupees) }, { name: 'Nifty 50', color: 'var(--mute)', points: line(nifty.rupees) }]} labels={[nice(days[0]), nice(days.at(-1))]} />;
  }
  const months = idx.map(i => new Map(monthly(i.q.history)));
  const mine = holdings.filter(h => m.types.includes(h.type)).map(h => value(h, quotes, funds)).filter(v => v.currency === m.cur);

  return (
    <>
      {failed.length > 0 && <Card className="down">No data for: {failed.join(', ')}</Card>}
      <Card title={`${m.name}: the past year`}>
        <Table head={['Index', 'Level', `1 year (${m.cur})`, '1 year in ₹', 'Worst fall', 'Yearly swing', 'From 1-year high']}>
          {idx.map(i => <tr key={i.s}><td>{i.label}</td><td>{n2(i.q.price)}</td><Pct v={i.year} /><Pct v={i.inr} /><Pct v={i.fall} /><td>{i.swing.toFixed(0)}%</td><Pct v={i.fromHigh} /></tr>)}
          {nifty && <tr><td className="mute">Nifty 50, to compare</td><td>{n2(quotes['^NSEI'].price)}</td><Pct v={nifty.year} /><Pct v={nifty.inr} /><Pct v={nifty.fall} /><td>{nifty.swing.toFixed(0)}%</td><Pct v={nifty.fromHigh} /></tr>}
        </Table>
        <p className="mute">"1 year in ₹" includes the change in the exchange rate. "Worst fall" is the biggest drop from a peak during the year. Price only: dividends, tax and remittance charges are left out.</p>
        {chart}
      </Card>
      <Card title="Month by month">
        <Table head={['Month', ...idx.map(i => i.label)]}>
          {[...months[0].keys()].map(mo => <tr key={mo}><td>{monthName(mo)}</td>{months.map((x, k) => <Pct key={k} v={x.get(mo)} />)}</tr>)}
        </Table>
        <p className="mute">The current month is not finished.</p>
      </Card>
      {m.groups.map(([title, list]) => (
        <Card key={title} title={title}>
          <Table head={['Name', 'Price ' + SIGN[m.cur], '1 year', '1 year in ₹', 'From 1-year high']}>
            {list.filter(([s]) => quotes[s]).map(read).sort((a, b) => b.year - a.year).map(x => <tr key={x.s}><td>{x.label}</td><td>{n2(x.q.price)}</td><Pct v={x.year} /><Pct v={x.inr} /><Pct v={x.fromHigh} /></tr>)}
          </Table>
        </Card>
      ))}
      <Card title={`Your ${m.name} holdings`}>
        {mine.length ? <Table head={['Name', 'Value', 'Profit / loss']}>{mine.map((v, k) => <tr key={k}><td>{v.name}</td><td>{inr(v.value)}</td><td className={cls(v.pl)}>{inr(v.pl)} ({pct(v.plPct)})</td></tr>)}</Table> : <p className="mute">None yet. Add one under Add / import.</p>}
      </Card>
      <IpoBlock market={market} ipo={ipo} />
    </>
  );
}

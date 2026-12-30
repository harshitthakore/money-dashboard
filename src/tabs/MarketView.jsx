import { useEffect, useState } from 'react';
import { useStore } from '../store.jsx';
import { api, cls, n2, pct } from '../lib.js';
import { Card, Ext, Headlines, Pct, Table } from '../ui.jsx';

const SECTORS = [['^NSEBANK', 'Banks'], ['^CNXIT', 'IT'], ['^CNXPHARMA', 'Pharma'], ['^CNXAUTO', 'Auto'], ['^CNXFMCG', 'FMCG'], ['^CNXMETAL', 'Metals'], ['^CNXENERGY', 'Energy'], ['^CNXREALTY', 'Realty']];
const OTHER = [['^INDIAVIX', 'Fear index (India VIX)'], ['INR=X', '₹ per US $'], ['BZ=F', 'Brent crude $'], ['GOLDBEES.NS', 'Gold ETF ₹'], ['SILVERBEES.NS', 'Silver ETF ₹']];

const back = (x, n) => x && x.history.length > n ? (x.price / x.history[x.history.length - 1 - n][1] - 1) * 100 : null;
const year = x => x && x.history.length > 200 ? (x.price / x.history[0][1] - 1) * 100 : null;
const avg = (x, n) => x.history.length >= n ? x.history.slice(-n).reduce((a, p) => a + p[1], 0) / n : null;

export default function MarketView({ active }) {
  const { quotes, loadQuotes, tick } = useStore();
  const [news, setNews] = useState([]);
  const [readAt, setReadAt] = useState(null);

  useEffect(() => {
    const load = async () => {
      await loadQuotes(['^NSEI', ...SECTORS.map(x => x[0]), ...OTHER.map(x => x[0])]);
      try { setNews((await api('/api/news?q=' + encodeURIComponent('Nifty Sensex stock market'))).data.slice(0, 6)); } catch { setNews([]); }
      setReadAt(new Date());
    };
    load();
    const timer = setInterval(() => { if (active && !document.hidden) load(); }, 300000);
    return () => clearInterval(timer);
  }, [tick, active, loadQuotes]);

  if (!readAt) return <Card>Reading the market…</Card>;

  const table = (title, list) => (
    <Card title={title}>
      <Table head={['', 'Now', '1 month', '3 months', '1 year']}>
        {list.map(([s, label]) => <tr key={s}><td>{label}</td><td>{n2(quotes[s]?.price)}</td><Pct v={back(quotes[s], 21)} /><Pct v={back(quotes[s], 63)} /><Pct v={year(quotes[s])} /></tr>)}
      </Table>
    </Card>
  );

  const n = quotes['^NSEI'];
  let head = <Card className="down">Could not read the Nifty.</Card>;
  if (n) {
    const a50 = avg(n, 50), a200 = avg(n, 200), high = Math.max(n.price, ...n.history.map(p => p[1]));
    const word = a50 == null || a200 == null ? 'Not enough history' : n.price > a50 && n.price > a200 ? 'Uptrend' : n.price < a50 && n.price < a200 ? 'Downtrend' : 'Mixed';
    head = (
      <Card title={`Nifty 50: ${n2(n.price)} · ${word}`}>
        <p>1 month <b className={cls(back(n, 21))}>{pct(back(n, 21))}</b> · 3 months <b className={cls(back(n, 63))}>{pct(back(n, 63))}</b> · 1 year <b className={cls(year(n))}>{pct(year(n))}</b></p>
        <Table>
          <tr><td>1-year high (closing)</td><td>{n2(high)}</td></tr>
          <tr><td>50-day average</td><td>{n2(a50)}</td></tr>
          <tr><td>200-day average</td><td>{n2(a200)}</td></tr>
        </Table>
        <p className="mute">"Uptrend" means above both averages, "Downtrend" below both. It describes the past, not what comes next.</p>
      </Card>
    );
  }

  return (
    <>
      {head}
      {table('Sectors', SECTORS)}
      {table('Money, oil and metals', OTHER)}
      <Card title="Who is buying">
        <p>In 2026, up to 29 Dec, foreign investors sold about ₹3.11 lakh crore and Indian institutions bought about ₹6.80 lakh crore.</p>
        <p className="mute">A fixed reading taken on 30 Dec 26, provisional figures. This card does not update by itself. <Ext href="https://www.quantsapp.com/fii-dii">Latest flows</Ext></p>
      </Card>
      <Card title="Headlines">
        <Headlines list={news} empty="No headlines just now." />
        <p className="mute">Headlines are not checked. Read at {readAt.toLocaleTimeString('en-IN')}; updates every 5 minutes while this tab is open. Prices from Yahoo Finance.</p>
      </Card>
    </>
  );
}

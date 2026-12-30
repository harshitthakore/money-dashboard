import { useStore } from '../store.jsx';
import { backtest, bondMath, cls, inr, iso, monthsLater, nice, pct, today, value } from '../lib.js';
import { Board, Card, Events, LineChart } from '../ui.jsx';

const HUE = { 'Indian stock': '#4f46e5', 'US stock': '#0ea5e9', 'Korean stock': '#e11d48', ETF: '#f59e0b', 'Mutual fund': '#10b981', Bond: '#a855f7' };

export default function Overview() {
  const { holdings, quotes, funds, ipo } = useStore();
  const rows = holdings.map(h => value(h, quotes, funds));
  const have = rows.filter(r => r.value != null);
  const total = have.reduce((s, r) => s + r.value, 0), cost = have.reduce((s, r) => s + r.cost, 0);
  const day = have.reduce((s, r) => s + r.day, 0);
  const missing = rows.length - have.length;

  const byType = {};
  have.forEach(r => byType[r.h.type] = (byType[r.h.type] || 0) + r.value);
  const types = Object.entries(byType).sort((a, b) => b[1] - a[1]);
  let from = 0;
  const stops = types.map(([k, v]) => { const to = from + v / total * 100, s = `${HUE[k]} ${from}% ${to}%`; from = to; return s; });

  const bt = backtest(holdings, quotes, funds);
  let series = null, labels = null;
  if (bt && bt.length > 1) {
    const mine = bt.map(r => r[1] / bt[0][1] * 100), idx = bt.map(r => r[2] / bt[0][2] * 100);
    series = [{ name: `Your mix ${pct(mine.at(-1) - 100)}`, color: 'var(--accent)', points: mine }, { name: `Nifty 50 ${pct(idx.at(-1) - 100)}`, color: 'var(--mute)', points: idx }];
    labels = [nice(bt[0][0]), nice(bt.at(-1)[0])];
  }

  const alerts = [];
  have.forEach((r, n) => {
    if (total && r.value / total > 0.25 && !['Mutual fund', 'ETF'].includes(r.h.type)) alerts.push(<li key={'w' + n}><b>{r.name}</b> is {(r.value / total * 100).toFixed(0)}% of everything you hold.</li>);
    const q = quotes[r.h.symbol];
    if (q && q.history.length > 60) {
      const hi = Math.max(...q.history.map(p => p[1]));
      if (q.price < hi * 0.8) alerts.push(<li key={'d' + n}><b>{r.name}</b> is {((1 - q.price / hi) * 100).toFixed(0)}% below its 1-year high closing price.</li>);
    }
  });

  const soon = iso(new Date(Date.now() + 90 * 864e5)), ipos = [], sips = [], other = [];
  holdings.forEach(h => {
    if (h.type === 'Bond') { const b = bondMath(h); if (b.next && b.next <= soon) other.push({ date: b.next, text: `Coupon ${inr(b.pay)} – ${h.name}` }); }
    if (h.type === 'Mutual fund' && h.sip) {
      let d = today.slice(0, 8) + String(h.sipDay || 1).padStart(2, '0');
      if (d < today) d = monthsLater(d, 1);
      sips.push({ date: d, text: `SIP ${inr(h.sip)} – ${funds[h.code]?.name || h.code}` });
    }
    if (h.date && h.symbol) { const lt = monthsLater(h.date, 12); if (lt > today && lt <= soon) other.push({ date: lt, text: `${quotes[h.symbol]?.name || h.symbol} passes 12 months held` }); }
  });
  (ipo?.items || []).forEach(i => { if (i.listPrice == null && i.listingDate >= today) ipos.push({ date: i.listingDate, text: i.name, tag: <Board i={i} /> }); });
  const byDate = (a, b) => a.date.localeCompare(b.date);
  [ipos, sips, other].forEach(l => l.sort(byDate));

  return (
    <>
      <div className="cards">
        <Card><div className="mute">Current value</div><div className="big">{inr(total)}</div><div className="mute">{missing ? `${missing} holding(s) have no price and are left out` : `${have.length} holdings`}</div></Card>
        <Card><div className="mute">Invested</div><div className="big">{inr(cost)}</div></Card>
        <Card><div className="mute">Profit / loss</div><div className={'big ' + cls(total - cost)}>{inr(total - cost)}</div><div className={cls(total - cost)}>{pct(cost ? (total - cost) / cost * 100 : null)}</div></Card>
        <Card><div className="mute">Latest day's move</div><div className={'big ' + cls(day)}>{inr(day)}</div><div className="mute">each market's last session</div></Card>
      </div>
      <div className="two">
        <Card title="Where your money is">
          {total ? <div className="donut" style={{ background: `conic-gradient(${stops.join(',')})` }} /> : <p className="mute">Add holdings to see this.</p>}
          {types.map(([k, v]) => (
            <div className="row" key={k}><span>{k}</span><div className="bar"><i style={{ width: `${v / total * 100}%`, background: HUE[k] }} /></div><span style={{ textAlign: 'right' }}>{(v / total * 100).toFixed(1)}% · {inr(v)}</span></div>
          ))}
        </Card>
        <Card title={`${series ? 'Since ' + nice(bt[0][0]) : 'Past year'}: today's holdings vs Nifty 50`}>
          {series ? <LineChart series={series} labels={labels} /> : <p className="mute">Not enough history yet.</p>}
          <p className="mute">A what-if using today's quantities, not your real past returns. Bonds are left out.</p>
        </Card>
        <Card title="Worth a look">{alerts.length ? <ul>{alerts}</ul> : <p className="mute">Nothing stands out.</p>}</Card>
        <Events title="Upcoming IPO listings" list={ipos} none={ipo ? "No IPO listings coming up." : "Reading IPO pages…"} />
        <Events title="Upcoming SIPs" list={sips} none="No SIPs set up." />
        {other.length > 0 && <Events title="Other dates" list={other} />}
      </div>
    </>
  );
}

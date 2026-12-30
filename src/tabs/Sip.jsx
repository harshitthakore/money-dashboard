import { useState } from 'react';
import { useStore } from '../store.jsx';
import { at, inr, monthsLater, pct } from '../lib.js';
import { Card, LineChart, Table } from '../ui.jsx';

const CASES = [['Weak (7% a year)', 7, 'var(--down)'], ['Middle (11%)', 11, 'var(--accent)'], ['Strong (14%)', 14, 'var(--up)']];
const cagr = (h, years) => {
  const last = h.at(-1), old = at(h, monthsLater(last[0], -12 * years));
  return old ? (Math.pow(last[1] / old, 1 / years) - 1) * 100 : null;
};

export default function Sip() {
  const { holdings, funds } = useStore();
  const mine = holdings.filter(h => h.type === 'Mutual fund' && funds[h.code]);
  const [typed, setTyped] = useState({});
  const monthly = typed.monthly ?? (mine.reduce((s, h) => s + (h.sip || 0), 0) || 5000);
  const years = typed.years ?? 10, step = typed.step ?? 0;
  const span = Math.min(40, Math.max(1, Number(years) || 1));
  const start = mine.reduce((s, h) => s + h.units * funds[h.code].history.at(-1)[1], 0);
  const cases = CASES.map(([n, rate, c]) => {
    let v = start, m = Number(monthly) || 0, put = start;
    const r = Math.pow(1 + rate / 100, 1 / 12) - 1, pts = [v];
    for (let i = 1; i <= span * 12; i++) { v = (v + m) * (1 + r); put += m; pts.push(v); if (i % 12 === 0) m *= 1 + (Number(step) || 0) / 100; }
    return { n, c, v, put, pts };
  });
  const input = (key, label, val) => <label>{label}<input type="number" min="0" value={val} onChange={e => setTyped({ ...typed, [key]: e.target.value })} /></label>;

  return (
    <>
      <Card title="Your funds: actual past yearly returns">
        {mine.length ? (
          <Table head={['Fund', '1 year', '3 years', '5 years']}>
            {mine.map((h, i) => <tr key={i}><td style={{ whiteSpace: 'normal' }}>{funds[h.code].name}</td>{[1, 3, 5].map(y => <td key={y}>{pct(cagr(funds[h.code].history, y))}</td>)}</tr>)}
          </Table>
        ) : <p className="mute">Add a mutual fund to see its record.</p>}
      </Card>
      <Card title="What could it grow to?">
        <form onSubmit={e => e.preventDefault()}>
          {input('monthly', 'Monthly SIP ₹', monthly)}{input('years', 'Years', years)}{input('step', 'Raise SIP each year %', step)}
        </form>
        <p className="mute">Starts from your funds' value today ({inr(start)}). The yearly rates are assumptions, not forecasts.</p>
        <Table head={['Scenario', 'Value today + new SIPs', 'Could be worth']}>
          {cases.map(c => <tr key={c.n}><td>{c.n}</td><td>{inr(c.put)}</td><td>{inr(c.v)}</td></tr>)}
        </Table>
        <LineChart series={cases.map(c => ({ name: c.n, color: c.c, points: c.pts }))} labels={['Today', `${span} years`]} />
      </Card>
    </>
  );
}

import { useEffect, useState } from 'react';
import { useStore } from '../store.jsx';
import { SIGN, bondMath, inr, n2, nice, value } from '../lib.js';
import { Card, Pct, Table } from '../ui.jsx';

const FUNDS = [
  ['India (₹)', [['LIQUIDBEES.NS', 'Overnight money (Liquid BeES)'], ['GILT5YBEES.NS', 'Government, 5 year'], ['GSEC10IETF.NS', 'Government, 10 year'], ['LTGILTBEES.NS', 'Government, 8–13 year'], ['EBBETF0430.NS', 'Bharat Bond, April 2030'], ['EBBETF0431.NS', 'Bharat Bond, April 2031']]],
  ['United States ($)', [['SHY', 'Treasury, 1–3 year'], ['IEF', 'Treasury, 7–10 year'], ['TLT', 'Treasury, 20+ year'], ['AGG', 'Broad US bond market']]],
];
const YIELDS = [['^IRX', '3 months'], ['^FVX', '5 years'], ['^TNX', '10 years'], ['^TYX', '30 years']];
const FIELDS = [['price', 'Price you pay ₹'], ['face', 'Face value ₹'], ['coupon', 'Coupon % a year'], ['freq', 'Payments a year'], ['maturity', 'Matures on']];
const yearAgo = q => q.history.length > 200 ? q.history[0][1] : null;

export default function Bonds({ goAdd }) {
  const { holdings, quotes, funds, loadQuotes, tick } = useStore();
  const [calc, setCalc] = useState({ price: 101, face: 100, coupon: 7.1, freq: 2, maturity: '2034-04-08' });
  const [failed, setFailed] = useState(null);

  useEffect(() => {
    loadQuotes([...FUNDS.flatMap(g => g[1]), ...YIELDS].map(x => x[0])).then(r => setFailed(r.failed));
  }, [tick, loadQuotes]);

  const mine = holdings.filter(h => h.type === 'Bond');
  const n = Object.fromEntries(Object.entries(calc).map(([k, v]) => [k, k === 'maturity' ? v : Number(v)]));
  const c = n.freq >= 1 && n.price > 0 ? bondMath({ ...n, qty: 1, avg: n.price }) : null;

  return (
    <>
      <Card title="Your bonds">
        {mine.length ? (
          <Table head={['Bond', 'Value', 'Interest a year', 'Yield to maturity', 'Next payment']}>
            {mine.map((h, i) => { const b = bondMath(h); return <tr key={i}><td>{h.name}</td><td>{inr(value(h, quotes, funds).value)}</td><td>{inr(b.yearly)}</td><td>{b.ytm == null ? '–' : b.ytm.toFixed(2) + '%'}</td><td>{nice(b.next)}</td></tr>; })}
          </Table>
        ) : <p>No bonds in your holdings yet.</p>}
        <p><button className="go" onClick={goAdd}>Add a bond</button></p>
      </Card>

      <Card title="What would a bond really earn?">
        <form onSubmit={e => e.preventDefault()}>
          {FIELDS.map(([k, label]) => <label key={k}>{label}<input type={k === 'maturity' ? 'date' : 'number'} step="any" min="0" value={calc[k]} onChange={e => setCalc({ ...calc, [k]: e.target.value })} /></label>)}
        </form>
        <p>Interest a year: <b>{inr(c?.yearly)}</b> per bond · Yield to maturity: <b>{c?.ytm == null ? '–' : c.ytm.toFixed(2) + '%'}</b></p>
        <p className="mute">Before tax and charges, and only if the issuer pays in full and you hold to maturity. The figures shown are an example until you change them.</p>
      </Card>

      {!failed ? <Card>Reading bond prices…</Card> : (
        <>
          {failed.length > 0 && <Card className="down">No data for: {failed.join(', ')}</Card>}
          <div className="two">
            {FUNDS.map(([title, list]) => (
              <Card key={title} title={'Bond ETFs, ' + title}>
                <Table head={['Fund', 'Price', '1-year price change']}>
                  {list.filter(([s]) => quotes[s]).map(([s, label]) => {
                    const q = quotes[s], old = yearAgo(q);
                    return <tr key={s}><td>{label}<div className="mute">{s}</div></td><td>{SIGN[q.currency]}{n2(q.price)}</td><Pct v={old ? (q.price / old - 1) * 100 : null} /></tr>;
                  })}
                </Table>
              </Card>
            ))}
          </div>
          <Card title="US government interest rates">
            <Table head={['Term', 'Yield now', 'A year ago']}>
              {YIELDS.filter(([s]) => quotes[s]).map(([s, label]) => <tr key={s}><td>{label}</td><td>{quotes[s].price.toFixed(2)}%</td><td>{yearAgo(quotes[s]) == null ? '–' : yearAgo(quotes[s]).toFixed(2) + '%'}</td></tr>)}
            </Table>
            <p className="mute">When rates rise, prices of existing bonds usually fall. Price change leaves out any interest a fund pays out. Source: Yahoo Finance.</p>
          </Card>
        </>
      )}
    </>
  );
}

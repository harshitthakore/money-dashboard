import { useStore } from '../store.jsx';
import { SIGN, bondMath, cls, inr, monthsLater, n2, nice, pct, today, value, xirr } from '../lib.js';
import { Card, Pct, Table } from '../ui.jsx';

const GROUPS = ['Indian stock', 'US stock', 'Korean stock', 'ETF', 'Mutual fund', 'Bond'];
const HEADS = {
  Bond: ['Coupon / year', 'Yield to maturity', 'Next coupon'],
  'Mutual fund': ['Approx. XIRR', 'Monthly SIP', ''],
  other: ['1-year price', '1-year close range', 'vs 200-day avg'],
};

function fundReturn(r) {
  if (r.value && r.h.txns) return xirr([...r.h.txns.map(([d, a]) => [d, -a]), [today, r.value]]); // real purchase dates
  if (!r.value || !(r.h.date < today)) return null;
  const days = [];
  for (let i = 0; i < 600; i++) { const d = monthsLater(r.h.date, i); if (d > today || (!r.h.sip && i)) break; days.push(d); }
  return xirr([...days.map(d => [d, -r.h.invested / days.length]), [today, r.value]]);
}

function Extra({ r, q }) {
  if (r.h.type === 'Bond') {
    const b = bondMath(r.h);
    return <><td>{inr(b.yearly)}</td><td>{b.ytm == null ? '–' : b.ytm.toFixed(2) + '%'}</td><td>{nice(b.next)}</td></>;
  }
  if (r.h.type === 'Mutual fund') {
    const x = fundReturn(r);
    return <><td>{x == null || Date.parse(today) - Date.parse(r.h.date) < 90 * 864e5 ? '–' : pct(x)}</td><td>{r.h.sip ? inr(r.h.sip) : '–'}</td><td /></>;
  }
  if (!q) return <><td /><td /><td /></>;
  const vals = q.history.map(p => p[1]), ma = vals.slice(-200);
  return <><Pct v={vals.length > 200 ? (q.price / vals[0] - 1) * 100 : null} /><td>{n2(Math.min(...vals))} – {n2(Math.max(...vals))}</td><td>{ma.length === 200 ? (q.price > ma.reduce((a, b) => a + b) / 200 ? 'Above' : 'Below') : '–'}</td></>;
}

export default function Holdings() {
  const { holdings, quotes, funds, save } = useStore();
  if (!holdings.length) return <Card>No holdings yet. Use <b>Add / import</b>.</Card>;
  const remove = i => { if (confirm('Remove this holding?')) save(holdings.filter((_, n) => n !== i)); };
  return GROUPS.map(type => {
    const rows = holdings.map((h, i) => ({ ...value(h, quotes, funds), i })).filter(r => r.h.type === type);
    if (!rows.length) return null;
    return (
      <Card key={type} title={type + 's'}>
        <Table head={['Name', 'Quantity', 'Price now', 'Value', 'Profit / loss', ...(HEADS[type] || HEADS.other), '']}>
          {rows.map(r => (
            <tr key={r.i}>
              <td style={{ whiteSpace: 'normal', minWidth: 180 }}>{r.name}<div className="mute">{r.h.symbol || ''} {r.asOf ? '· ' + r.asOf : ''}</div></td>
              <td>{n2(r.h.units ?? r.h.qty)}</td>
              <td>{r.price == null ? '–' : SIGN[r.currency] + n2(r.price)}</td>
              <td>{inr(r.value)}</td>
              <td className={cls(r.pl)}>{inr(r.pl)}<div>{pct(r.plPct)}</div></td>
              <Extra r={r} q={quotes[r.h.symbol]} />
              <td><button title="Remove" onClick={() => remove(r.i)}>✕</button></td>
            </tr>
          ))}
        </Table>
      </Card>
    );
  });
}

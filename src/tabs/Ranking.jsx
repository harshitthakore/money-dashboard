import { useStore } from '../store.jsx';
import { gmpPct, nice, pastListings, pct, quantile, today } from '../lib.js';
import { Board, Card, Ext, Table, Tip } from '../ui.jsx';

// label, most points, value, points for the value, how to show it
const FACTORS = [
  ['GMP premium', 25, i => i.premium, v => v >= 20 ? 25 : v >= 10 ? 18 : v > 0 ? 8 : 0, v => pct(v)],
  ['Big institutions (QIB)', 25, i => i.sub?.qib, v => v >= 20 ? 25 : v >= 5 ? 18 : v >= 1 ? 8 : 0, v => v + '×'],
  ['Total subscription', 15, i => i.sub?.total, v => v >= 10 ? 15 : v >= 3 ? 8 : v >= 1 ? 4 : 0, v => v + '×'],
  ['Profit growth a year', 15, i => i.fin?.profit, v => v >= 20 ? 15 : v >= 0 ? 8 : 0, v => pct(v)],
  ['Sales growth a year', 10, i => i.fin?.revenue, v => v >= 15 ? 10 : v >= 0 ? 5 : 0, v => pct(v)],
  ['Profit margin', 10, i => i.fin?.margin, v => v >= 10 ? 10 : v >= 5 ? 5 : 0, v => v + '%'],
];
const BANDS = [['70–100', 70], ['40–69', 40], ['0–39', 0]];
const SHORT = { 'GMP premium': 'GMP', 'Big institutions (QIB)': 'QIB', 'Total subscription': 'Total', 'Profit growth a year': 'Profit ↑', 'Sales growth a year': 'Sales ↑', 'Profit margin': 'Margin', 'Score out of 100': 'Score', 'Past IPOs with this score that opened above issue price': 'Past wins' };
const HEADS = ['Rank', 'IPO', 'Status', ...FACTORS.map(f => f[0]), 'Score out of 100', 'Past IPOs with this score that opened above issue price'];

function ipoScore(i) {
  const parts = FACTORS.map(([label, max, read, points, show]) => {
    const v = read(i);
    return v == null || !isFinite(v) ? { label, max, got: 0, text: '–', missing: true } : { label, max, got: points(v), text: show(v) };
  });
  return { total: parts.reduce((a, p) => a + p.got, 0), parts };
}
const bandOf = score => BANDS.find(b => score >= b[1])[0];
const status = i => i.open > today ? 'Opens ' + nice(i.open) : i.close > today ? 'Closes ' + nice(i.close) : i.close === today ? 'Closes today' : 'Bidding over';

export default function Ranking() {
  const { ipo, ipoError } = useStore();
  if (!ipo) return <Card>{ipoError ? 'Could not read IPO data: ' + ipoError : 'Reading IPO pages… the first load takes about a minute.'}</Card>;
  const past = pastListings(ipo).filter(i => i.sub).map(i => ({ ...i, s: ipoScore({ ...i, premium: i.implied }).total }));
  const record = Object.fromEntries(BANDS.map(([name]) => {
    const set = past.filter(i => bandOf(i.s) === name);
    return [name, { n: set.length, up: set.filter(i => i.listGain > 0).length, mid: set.length ? quantile(set.map(i => i.listGain), .5) : null }];
  }));
  const live = ipo.items.filter(i => i.listPrice == null && i.listingDate >= today).map(i => ({ ...i, s: ipoScore({ ...i, premium: gmpPct(i) }) }));
  const ranked = live.filter(i => i.sub).sort((a, b) => b.s.total - a.s.total);
  const waiting = live.filter(i => !i.sub);

  return (
    <>
      <Card title="IPO ranking">
        {ranked.length ? (
          <Table head={HEADS.map(h => <>{SHORT[h] || h} <Tip word={h} /></>)}>
            {ranked.map((i, k) => {
              const t = record[bandOf(i.s.total)];
              return (
                <tr key={i.slug}>
                  <td>{k + 1}</td><td><Ext href={i.url}>{i.name}</Ext><Board i={i} /></td><td>{status(i)}</td>
                  {i.s.parts.map(p => <td key={p.label}>{p.text}<div className="mute">{p.missing ? 'no data' : `${p.got}/${p.max}`}</div></td>)}
                  <td><b>{i.s.total}%</b></td>
                  <td>{!t.n ? 'No past cases' : <>{t.up} of {t.n}{t.n >= 10 ? ` (${Math.round(t.up / t.n * 100)}%)` : <div className="mute">too few to trust</div>}</>}</td>
                </tr>
              );
            })}
          </Table>
        ) : <p className="mute">No IPO with bidding figures right now.</p>}
        <p className="mute">The score is points for the factors shown. It is not the chance of making money. A factor with no data gets 0 points. Valuation (P/E <Tip word="P/E" />), debt and offer-for-sale size (OFS <Tip word="OFS" />) are not in this data, so check them in the offer document (RHP <Tip word="RHP" />). Hover over a ! to see what a word means.</p>
        {waiting.length > 0 && <p>Not ranked yet, no bids so far: {waiting.map(i => `${i.name} (${status(i)})`).join(', ')}</p>}
      </Card>
      <Card title="How did each score band do before?">
        <Table head={['Score', 'Past listings', 'Opened above issue price', 'Middle listing-day open']}>
          {BANDS.map(([name]) => <tr key={name}><td>{name}</td><td>{record[name].n}</td><td>{record[name].up}</td><td>{pct(record[name].mid)}</td></tr>)}
        </Table>
        <p className="mute">Only a few weeks of listings, scored with final subscription and last GMP, which you do not have while deciding. Treat it as a rough guide.</p>
      </Card>
    </>
  );
}

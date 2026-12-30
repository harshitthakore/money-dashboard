import { useStore } from '../store.jsx';
import { cls, gmpPct, inr, n2, nice, pastListings, pct, quantile, today } from '../lib.js';
import { Board, Card, Ext, LineChart, Pct, Table } from '../ui.jsx';

const BANDS = [p => p <= 0.5, p => p > 0.5 && p <= 10, p => p > 10 && p <= 30, p => p > 30];

// How past listings with a similar premium, on the same board, turned out.
function track(i, past) {
  const p = gmpPct(i);
  if (p == null) return null;
  const band = BANDS.find(b => b(p));
  const set = past.filter(x => x.sme === i.sme && band(x.implied)).map(x => x.listGain);
  if (set.length < 5) return { n: set.length };
  return { n: set.length, low: quantile(set, 0.25), mid: quantile(set, 0.5), high: quantile(set, 0.75), loss: set.filter(v => v < 0).length / set.length * 100 };
}

function IpoCard({ i, past }) {
  const t = track(i, past), p = gmpPct(i);
  const status = i.open > today ? 'Upcoming' : i.close >= today ? (i.close === today ? 'Closes today' : 'Open') : 'Awaiting listing';
  const chance = i.sub?.retail == null ? null : Math.min(1, 1 / Math.max(i.sub.retail, 1e-9));
  const lotGain = v => i.lotShares && i.price ? inr(i.lotShares * i.price * v / 100) : '–';
  const hist = [...i.gmpHistory].reverse();
  return (
    <div className="card">
      <h2>{i.name}<Board i={i} /><span className="tag">{status}</span></h2>
      <div className="mute">Bidding {nice(i.open)} – {nice(i.close)} · lists {nice(i.listingDate)} · price ₹{n2(i.price)} · minimum {inr(i.lotCost)} ({n2(i.lotShares)} shares)</div>
      <p><span className={'big ' + cls(p)}>{i.gmp == null ? 'No GMP' : `₹${n2(i.gmp)} (${pct(p)})`}</span> <span className="mute">grey-market premium{i.gmpAsOf ? ', ' + i.gmpAsOf : ''}</span></p>
      {hist.length > 1 && <LineChart series={[{ name: 'GMP ₹', color: 'var(--accent)', points: hist.map(h => h.gmp) }]} labels={[hist[0].date, hist.at(-1).date]} />}
      <p>{i.sub ? <>Subscribed <b>{n2(i.sub.total)}×</b> (institutions {n2(i.sub.qib)}×, large {n2(i.sub.nii)}×, retail {n2(i.sub.retail)}×) <span className="mute">as of {i.sub.asOf}</span></> : <span className="mute">No subscription figures yet.</span>}</p>
      {t && t.mid != null ? (
        <p>Past {i.sme ? 'SME' : 'mainboard'} listings with a similar premium ({t.n}): middle result <b className={cls(t.mid)}>{pct(t.mid)}</b>, typical range {pct(t.low)} to {pct(t.high)}; {t.loss.toFixed(0)}% listed below issue price.<br />
          On one minimum application that is about <b>{lotGain(t.mid)}</b> (range {lotGain(t.low)} to {lotGain(t.high)}), only if you are allotted.</p>
      ) : <p className="mute">Too few comparable past listings{t ? ` (${t.n})` : ''} to estimate a range.</p>}
      {chance != null && (
        <p>Rough allotment chance: <b>{(chance * 100).toFixed(chance < .1 ? 1 : 0)}%</b>{t && t.mid != null && i.lotShares ? ` · chance-weighted gain ${inr(chance * i.lotShares * i.price * t.mid / 100)}` : ''}<br />
          <span className="mute">From 1 ÷ retail subscription; the registrar's actual lottery can differ.</span></p>
      )}
      <Ext href={i.url}>Source page and offer document</Ext>
    </div>
  );
}

export default function Ipo() {
  const { ipo, ipoError } = useStore();
  if (!ipo) return <Card className={ipoError ? 'down' : ''}>{ipoError ? 'Could not read IPO data: ' + ipoError : 'Reading IPO pages… the first load takes about a minute.'}</Card>;
  const live = ipo.items.filter(i => i.listPrice == null).sort((a, b) => String(b.close).localeCompare(a.close));
  const past = pastListings(ipo).sort((a, b) => b.listingDate.localeCompare(a.listingDate));
  const miss = past.map(x => Math.abs(x.listGain - x.implied));
  const withPrem = past.filter(x => x.implied > 0.5);
  return (
    <>
      <Card><b>GMP is an unofficial, unregulated number.</b> <span className="mute">Nobody is bound by it and sources disagree. The ranges below describe what happened before; they are not a prediction. Read {ipo.items.length} IPO pages, {ipo.failed} failed. Last read {new Date(ipo.at).toLocaleString('en-IN')}{ipo.stale ? ' (OLD COPY: source unreachable)' : ''}.</span></Card>
      {live.length ? <div className="two" style={{ marginBottom: 12 }}>{live.map(i => <IpoCard key={i.slug} i={i} past={past} />)}</div> : <Card>No open or waiting IPOs on the source right now.</Card>}
      <Card title={`How accurate has GMP been? (${past.length} recent listings)`}>
        {past.length ? (
          <>
            <p>Typical miss between GMP and the real listing: <b>{quantile(miss, .5).toFixed(1)} percentage points</b>. {withPrem.length > 0 && `Of ${withPrem.length} with a premium, ${(withPrem.filter(x => x.listGain > 0).length / withPrem.length * 100).toFixed(0)}% listed above the issue price.`} <span className="mute">A small, recent sample.</span></p>
            <Table head={['Company', 'Listed', 'GMP said', 'Actually opened', 'Difference']}>
              {past.map(x => <tr key={x.slug}><td><Ext href={x.url}>{x.name}</Ext><Board i={x} /></td><td>{nice(x.listingDate)}</td><td>{pct(x.implied)}</td><Pct v={x.listGain} /><td>{pct(x.listGain - x.implied)}</td></tr>)}
            </Table>
          </>
        ) : <p className="mute">No past listings read.</p>}
      </Card>
    </>
  );
}

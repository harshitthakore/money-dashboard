import { useEffect, useState } from 'react';
import { useStore } from '../store.jsx';
import { api, n2, today } from '../lib.js';
import { findHoldings, parseCsv, parseXlsx } from '../importers.js';
import { Card, Table } from '../ui.jsx';

const FIELDS = {
  'Indian stock': ['symbol:Search name or symbol', 'qty:Quantity', 'avg:Average buy price ₹', 'date:Bought on'],
  'US stock': ['symbol:Search name or symbol', 'qty:Quantity', 'avg:Average buy price $', 'date:Bought on', 'fxBuy:₹ per $ when bought (optional)'],
  'Korean stock': ['symbol:Search name or 6-digit code', 'qty:Quantity', 'avg:Average buy price ₩', 'date:Bought on', 'fxBuy:₹ per ₩ when bought (optional)'],
  'ETF': ['symbol:Search name or symbol', 'qty:Quantity', 'avg:Average buy price (₹ or $)', 'date:Bought on'],
  'Mutual fund': ['code:Search fund name', 'units:Units held', 'invested:Total invested ₹', 'sip:Monthly SIP ₹ (optional)', 'sipDay:SIP day of month (optional)', 'date:First investment on'],
  'Bond': ['name:Bond name', 'qty:Quantity', 'face:Face value ₹', 'avg:Buy price ₹', 'price:Price today ₹ (optional)', 'coupon:Coupon % a year', 'freq:Coupons a year', 'maturity:Matures on', 'date:Bought on'],
};
const DATE = ['date', 'maturity'], TEXT = ['symbol', 'code', 'name'];
const START = { freq: '2', face: '100' };

function OneHolding({ kind, onAdd }) {
  const [form, setForm] = useState(START);
  const [picked, setPicked] = useState(null); // {value, label} chosen from the search list
  const [typed, setTyped] = useState('');
  const [hits, setHits] = useState(null);
  const fields = FIELDS[kind].map(f => f.split(':'));
  const searchKey = fields.find(([k]) => k === 'symbol' || k === 'code')?.[0];

  useEffect(() => {
    if (picked || typed.length < 2) { setHits(null); return; }
    const timer = setTimeout(async () => {
      const mf = searchKey === 'code';
      try {
        const r = await api(`/api/${mf ? 'fund-search' : 'search'}?q=${encodeURIComponent(typed)}`);
        setHits({ list: r.data.slice(0, mf ? 25 : 8).map(x => mf ? { value: String(x.schemeCode), label: x.schemeName } : { value: x.symbol, label: `${x.name} · ${x.symbol} · ${x.exchange}` }) });
      } catch (e) { setHits({ error: e.message }); }
    }, 350);
    return () => clearTimeout(timer);
  }, [typed, picked, searchKey]);

  function submit(e) {
    e.preventDefault();
    if (searchKey && !picked) { alert('Pick a match from the list under the form.'); return; }
    const h = { type: kind };
    for (const [k] of fields) {
      const v = k === searchKey ? picked.value : form[k];
      if (v == null || v === '') continue;
      h[k] = k === searchKey || DATE.includes(k) || k === 'name' ? v : Number(v);
    }
    onAdd(h);
    setForm(START); setPicked(null); setTyped('');
  }

  return (
    <>
      <form onSubmit={submit} style={{ marginTop: 10 }}>
        {fields.map(([k, label]) => {
          const type = DATE.includes(k) ? 'date' : TEXT.includes(k) ? 'text' : 'number';
          const search = k === searchKey;
          return (
            <label key={k}>{label}
              <input type={type} {...(type === 'number' ? { step: 'any', min: 0 } : {})} required={!/optional/.test(label)} autoComplete="off"
                value={search ? (picked ? picked.label : typed) : form[k] ?? ''}
                onChange={e => { if (search) { setPicked(null); setTyped(e.target.value); } else setForm({ ...form, [k]: e.target.value }); }} />
            </label>
          );
        })}
        <button className="go">Add</button>
      </form>
      {hits?.error && <p className="down">{hits.error}</p>}
      {hits?.list && (hits.list.length ? hits.list.map(x => <button className="hit" key={x.value} onClick={() => { setPicked(x); setHits(null); }}>{x.label}</button>) : <p className="mute">No match.</p>)}
    </>
  );
}

function Import() {
  const { holdings, demo, save } = useStore();
  const [state, setState] = useState(null);

  async function read(file) {
    if (!file) return;
    try {
      const sheets = /\.xlsx$/i.test(file.name) ? await parseXlsx(await file.arrayBuffer()) : [parseCsv(await file.text())];
      const rows = findHoldings(sheets);
      if (!rows.length) throw new Error('No table with a name or ISIN, a quantity and an average price was found in this file.');
      setState({ matching: rows.length });
      for (const x of rows) {
        for (const q of [x.isin, x.name.replace(/-(EQ|BE|SM|ST)$/i, '')].filter(Boolean)) {
          try {
            const hits = (await api('/api/search?q=' + encodeURIComponent(q))).data;
            const hit = hits.find(h => h.symbol.endsWith('.NS')) || hits.find(h => h.symbol.endsWith('.BO'));
            if (hit) { x.hit = hit; break; }
          } catch {}
        }
      }
      setState({ rows });
    } catch (e) { setState({ error: e.message }); }
  }

  function add() {
    let list = demo ? [] : holdings;
    const ok = state.rows.filter(x => x.hit);
    for (const x of ok) {
      list = list.filter(h => h.symbol !== x.hit.symbol); // re-import replaces, never doubles
      list = [...list, { type: x.hit.kind === 'ETF' ? 'ETF' : 'Indian stock', symbol: x.hit.symbol, qty: x.qty, avg: x.avg }];
    }
    save(list);
    setState({ added: ok.length });
  }

  const found = state?.rows?.filter(x => x.hit).length;
  return (
    <Card title="Import from Angel One (or any broker)">
      <p>Download your holdings statement from your broker as Excel (.xlsx) or CSV and choose it here. The file is read inside this browser and is not uploaded.</p>
      <input type="file" accept=".csv,.xlsx" onChange={e => read(e.target.files[0])} />
      {state?.error && <p className="down">{state.error}</p>}
      {state?.matching && <p>Matching {state.matching} rows to market symbols…</p>}
      {state?.added != null && <p className="up">Added {state.added} holdings.</p>}
      {state?.rows && (
        <>
          <p>Check the matches before adding.</p>
          <Table head={['In your file', 'Matched to', 'Qty', 'Avg ₹']}>
            {state.rows.map((x, i) => <tr key={i}><td>{x.name || x.isin}</td><td style={{ textAlign: 'left' }}>{x.hit ? `${x.hit.name} (${x.hit.symbol})` : <span className="down">Not matched, add by hand</span>}</td><td>{n2(x.qty)}</td><td>{n2(x.avg)}</td></tr>)}
          </Table>
          <p><button className="go" disabled={!found} onClick={add}>Add {found} holdings</button></p>
        </>
      )}
    </Card>
  );
}

export default function Add({ kind, setKind }) {
  const { holdings, demo, save } = useStore();

  function download() {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(holdings, null, 2)], { type: 'application/json' }));
    a.download = `holdings-${today}.json`; a.click();
  }
  async function restore(e) {
    try {
      const data = JSON.parse(await e.target.files[0].text());
      if (!Array.isArray(data) || data.some(h => !FIELDS[h.type])) throw 0;
      if (confirm(`Replace your ${holdings.length} holdings with ${data.length} from the backup?`)) save(data);
    } catch { alert('That is not a backup file from this dashboard.'); }
  }

  return (
    <>
      <Import />
      <Card title="Add one holding">
        <label style={{ maxWidth: 200 }}>Kind<select value={kind} onChange={e => setKind(e.target.value)}>{Object.keys(FIELDS).map(k => <option key={k}>{k}</option>)}</select></label>
        <OneHolding key={kind} kind={kind} onAdd={h => save([...(demo ? [] : holdings), h])} />
      </Card>
      <Card title="Backup">
        <p className="mute">Holdings are saved only in this browser. To move them to your phone, download a backup here and restore it there.</p>
        <button onClick={download}>Download backup</button> <label style={{ display: 'inline-block' }}>Restore<input type="file" accept=".json" onChange={restore} /></label>
      </Card>
    </>
  );
}

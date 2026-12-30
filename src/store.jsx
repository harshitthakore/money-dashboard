// Shared data: holdings (kept in this browser), prices, funds and IPO pages.
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from './lib.js';

const KEY = 'holdings.v1';
const DEMO = [
  { type: 'Indian stock', symbol: 'RELIANCE.NS', qty: 20, avg: 1350, date: '2025-11-10' },
  { type: 'Indian stock', symbol: 'HDFCBANK.NS', qty: 30, avg: 800, date: '2026-05-04' },
  { type: 'US stock', symbol: 'AAPL', qty: 5, avg: 280, date: '2026-02-16', fxBuy: 90 },
  { type: 'ETF', symbol: 'NIFTYBEES.NS', qty: 100, avg: 270, date: '2025-08-01' },
  { type: 'ETF', symbol: 'VOO', qty: 2, avg: 600, date: '2026-01-12', fxBuy: 90 },
  { type: 'Mutual fund', code: '122639', units: 700, invested: 60000, sip: 5000, sipDay: 5, date: '2026-01-05' },
  { type: 'Bond', name: 'Example government bond 7.10% 2034', qty: 100, face: 100, avg: 101, price: 101.5, coupon: 7.1, freq: 2, maturity: '2034-04-08', date: '2026-03-01' },
];
function saved() {
  try { const list = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(list)) return { list, demo: false }; } catch {}
  return { list: DEMO, demo: true };
}

const Store = createContext(null);
export const useStore = () => useContext(Store);

export function StoreProvider({ children }) {
  const [{ list: holdings, demo }, setState] = useState(saved);
  const [quotes, setQuotes] = useState({});
  const [funds, setFunds] = useState({});
  const [ipo, setIpo] = useState(null);
  const [ipoError, setIpoError] = useState(null);
  const [problems, setProblems] = useState([]);
  const [tick, setTick] = useState(0); // bumps on Refresh
  const [loading, setLoading] = useState(true);

  const save = useCallback(list => { localStorage.setItem(KEY, JSON.stringify(list)); setState({ list, demo: false }); }, []);

  // Fetch prices and add them to the shared table. Returns the ones that failed.
  const loadQuotes = useCallback(async symbols => {
    const got = {}, failed = [], notes = [];
    await Promise.all([...new Set(symbols)].map(async s => {
      try {
        const r = await api('/api/quote?symbol=' + encodeURIComponent(s));
        got[s] = r.data;
        if (r.stale) notes.push(`${s}: using an older price (${r.error})`);
      } catch (e) { failed.push(s); notes.push(`${s}: ${e.message}`); }
    }));
    setQuotes(q => ({ ...q, ...got }));
    return { failed, notes };
  }, []);

  const wanted = ['INR=X', 'KRWINR=X', '^NSEI', '^GSPC', ...holdings.map(h => h.symbol).filter(Boolean)].join(',');
  const codes = holdings.map(h => h.code).filter(Boolean).join(',');

  useEffect(() => {
    let live = true;
    setLoading(true);
    (async () => {
      const fundNotes = [];
      const [{ notes }] = await Promise.all([
        loadQuotes(wanted.split(',')),
        ...codes.split(',').filter(Boolean).map(async code => {
          try { const r = await api('/api/fund?code=' + code); setFunds(f => ({ ...f, [code]: r.data })); }
          catch (e) { fundNotes.push(`${code}: ${e.message}`); }
        }),
      ]);
      if (live) { setProblems([...notes, ...fundNotes]); setLoading(false); }
    })();
    return () => { live = false; };
  }, [wanted, codes, tick, loadQuotes]);

  useEffect(() => {
    api('/api/ipos').then(r => { setIpo({ ...r.data, at: r.at, stale: r.stale }); setIpoError(null); })
      .catch(e => setIpoError(e.message));
  }, [tick]);

  const value = { holdings, demo, save, quotes, funds, ipo, ipoError, problems, loading, tick, loadQuotes, refresh: () => setTick(t => t + 1) };
  return <Store.Provider value={value}>{children}</Store.Provider>;
}

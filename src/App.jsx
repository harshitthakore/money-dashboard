import { useEffect, useState } from 'react';
import { StoreProvider, useStore } from './store.jsx';
import { signOut } from './Login.jsx';
import Overview from './tabs/Overview.jsx';
import Holdings from './tabs/Holdings.jsx';
import Ipo from './tabs/Ipo.jsx';
import Ranking from './tabs/Ranking.jsx';
import MarketView from './tabs/MarketView.jsx';
import Bonds from './tabs/Bonds.jsx';
import Market from './tabs/Market.jsx';
import Ideas from './tabs/Ideas.jsx';
import Sip from './tabs/Sip.jsx';
import Add from './tabs/Add.jsx';
import Sources from './tabs/Sources.jsx';

// A tab on its own, or a group that opens a small menu.
const MENU = [
  ['overview', 'Overview'],
  ['holdings', 'Holdings'],
  ['IPOs', [['ipo', 'IPOs & GMP'], ['ranking', 'IPO ranking']]],
  ['Markets', [['view', 'India market view'], ['us', 'US market'], ['korea', 'Korea market'], ['bonds', 'Bonds'], ['ideas', 'News & signals']]],
  ['More', [['sip', 'SIP planner'], ['add', 'Add / import'], ['sources', 'Data & accuracy']]],
];

function Menu({ tab, open }) {
  const [shown, setShown] = useState(null);
  useEffect(() => {
    const close = e => { if (!e.target.closest('#tabs')) setShown(null); };
    const esc = e => { if (e.key === 'Escape') setShown(null); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, []);
  const go = id => { setShown(null); open(id); };
  return (
    <nav id="tabs">
      {MENU.map(([id, what]) => Array.isArray(what) ? (
        <div className="group" key={id}>
          <button className={what.some(x => x[0] === tab) ? 'on' : ''} aria-expanded={shown === id} onClick={() => setShown(shown === id ? null : id)}>{id} ▾</button>
          {shown === id && <div className="drop">{what.map(([t, label]) => <button key={t} data-tab={t} className={tab === t ? 'on' : ''} onClick={() => go(t)}>{label}</button>)}</div>}
        </div>
      ) : <button key={id} data-tab={id} className={tab === id ? 'on' : ''} onClick={() => go(id)}>{what}</button>)}
    </nav>
  );
}

function Shell({ session }) {
  const { demo, problems, loading, refresh, save } = useStore();
  const [tab, setTab] = useState(() => MENU.flatMap(m => Array.isArray(m[1]) ? m[1] : [m]).some(x => '#' + x[0] === location.hash) ? location.hash.slice(1) : 'overview');
  const [seen, setSeen] = useState([tab]); // opened tabs stay mounted
  const [kind, setKind] = useState('Indian stock');
  const open = t => { history.replaceState(null, '', '#' + t); setTab(t); setSeen(s => s.includes(t) ? s : [...s, t]); };
  const addBond = () => { setKind('Bond'); open('add'); };

  const render = {
    overview: <Overview />, holdings: <Holdings />, ipo: <Ipo />, ranking: <Ranking />,
    view: <MarketView active={tab === 'view'} />, bonds: <Bonds goAdd={addBond} />,
    us: <Market market="us" />, korea: <Market market="korea" />, ideas: <Ideas />, sip: <Sip />,
    add: <Add kind={kind} setKind={setKind} />, sources: <Sources />,
  };

  return (
    <>
      <header>
        <h1>My Money Dashboard</h1>
        <Menu tab={tab} open={open} />
        <button className="icon" onClick={refresh} title="Refresh" aria-label="Refresh">{loading ? '…' : '⟳'}</button>
        {session.required && <button className="icon" onClick={signOut} title="Sign out" aria-label="Sign out">⏻</button>}
      </header>
      {demo && (
        <div className="banner">
          <span>These are <b>example holdings</b>, not yours. Prices are real; quantities and buy prices are made up.</span>
          <button onClick={() => { save([]); open('add'); }}>Remove examples and add mine</button>
        </div>
      )}
      {problems.length > 0 && <div className="banner bad">{problems.join(' · ')}</div>}
      <main>{seen.map(id => <section key={id} id={id} hidden={id !== tab}>{render[id]}</section>)}</main>
    </>
  );
}

export default function App({ session }) {
  return <StoreProvider><Shell session={session} /></StoreProvider>;
}

// Small building blocks used by several tabs.
import { useState } from 'react';
import { TIPS } from './tips.js';
import { cls, nice, pct } from './lib.js';

export const Card = ({ title, className = '', children }) => (
  <div className={'card ' + className}>{title && <h2>{title}</h2>}{children}</div>
);
export const Table = ({ head, children }) => (
  <div className="scroll"><table>
    {head && <thead><tr>{head.map((h, i) => <th key={i} title={typeof h === 'string' ? h : undefined}>{h}</th>)}</tr></thead>}
    <tbody>{children}</tbody>
  </table></div>
);
export const Pct = ({ v }) => <td className={cls(v)}>{pct(v)}</td>;
export const Board = ({ i }) => <span className={'tag ' + (i.sme ? 'sme' : 'main')}>{i.sme ? 'SME' : 'Mainboard'}</span>;
export const Ext = ({ href, children }) => <a href={href} target="_blank" rel="noopener">{children}</a>;

export const Headlines = ({ list, empty }) => list.length ? (
  <ul>{list.map(n => (
    <li key={n.link}><Ext href={n.link}>{n.title}</Ext> <span className="mute">{n.source} · {new Date(n.date).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</span></li>
  ))}</ul>
) : <p className="mute">{empty}</p>;

export function LineChart({ series, labels }) {
  const all = series.flatMap(s => s.points);
  if (all.length < 2) return <p className="mute">Not enough history yet.</p>;
  const W = 600, H = 190, min = Math.min(...all), span = Math.max(...all) - min || 1;
  const path = p => p.map((v, i) => `${i ? 'L' : 'M'}${(i / (p.length - 1) * (W - 8) + 4).toFixed(1)},${(H - 8 - (v - min) / span * (H - 16)).toFixed(1)}`).join('');
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} role="img">{series.map(s => <path key={s.name} d={path(s.points)} fill="none" stroke={s.color} strokeWidth="2" />)}</svg>
      <div className="mute" style={{ display: 'flex', justifyContent: 'space-between' }}>
        <span>{labels[0]}</span>
        <span>{series.map(s => <span key={s.name}><span style={{ color: s.color }}>■</span> {s.name} &nbsp; </span>)}</span>
        <span>{labels[1]}</span>
      </div>
    </>
  );
}

// The (!) mark: shows what a word means on hover or focus.
export function Tip({ word }) {
  const [at, setAt] = useState(null);
  const show = e => { const r = e.target.getBoundingClientRect(); setAt({ left: Math.max(8, Math.min(r.left, innerWidth - 310)), top: r.bottom + 6 }); };
  return (
    <>
      <span className="tip" tabIndex={0} aria-label={TIPS[word]} onMouseEnter={show} onFocus={show} onMouseLeave={() => setAt(null)} onBlur={() => setAt(null)}>!</span>
      {at && <span className="tipbox" style={at}>{TIPS[word]}</span>}
    </>
  );
}

export const Events = ({ title, list, none }) => (
  <Card title={title} className="wide">
    {list.length ? (
      <Table>{list.slice(0, 12).map((e, i) => <tr key={i}><td>{nice(e.date)}</td><td style={{ textAlign: 'left' }}>{e.text}{e.tag}</td></tr>)}</Table>
    ) : <p className="mute">{none}</p>}
  </Card>
);

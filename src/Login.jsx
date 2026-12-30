import { useEffect, useState } from 'react';

const post = (path, data) => fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
export const signOut = async () => { await post('/api/logout', {}); location.reload(); };

// Shows the dashboard only after the server says this browser is signed in.
export default function Gate({ children }) {
  const [session, setSession] = useState(null);
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    fetch('/api/session').then(async r => {
      const j = await r.json();
      if (r.ok) setSession(j); else setError(j.error);
    }).catch(e => setError(e.message));
  }, []);

  if (session?.signedIn) return children(session);

  async function submit(e) {
    e.preventDefault();
    setBusy(true); setError('');
    const r = await post('/api/login', { password });
    setBusy(false); setPassword('');
    if (r.ok) setSession({ required: true, signedIn: true });
    else setError((await r.json()).error);
  }

  return (
    <main className="login">
      <div className="card">
        <h2>My Money Dashboard</h2>
        {session ? (
          <form onSubmit={submit}>
            <label>Password<input type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required autoFocus /></label>
            <button className="go" disabled={busy}>{busy ? 'Checking…' : 'Sign in'}</button>
          </form>
        ) : !error && <p>Loading…</p>}
        {error && <p className="down">{error}</p>}
      </div>
    </main>
  );
}

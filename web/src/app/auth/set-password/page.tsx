'use client';
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

// Works with Supabase's default invite email: the link lands here with the session in the URL.
export default function SetPassword() {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState('');
  const [state, setState] = useState<'checking' | 'ready' | 'invalid'>('checking');

  useEffect(() => {
    const sb = supabaseBrowser();
    let done = false;
    const ok = () => { done = true; setState('ready'); };
    (async () => {
      const code = new URLSearchParams(window.location.search).get('code');
      if (code) await sb.auth.exchangeCodeForSession(code).catch(() => null);
      const { data } = await sb.auth.getSession();
      if (data.session) ok();
    })();
    const { data: sub } = sb.auth.onAuthStateChange((_e, session) => { if (session) ok(); });
    const t = setTimeout(() => { if (!done) setState('invalid'); }, 5000);
    return () => { sub.subscription.unsubscribe(); clearTimeout(t); };
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 10) return setMsg('Use at least 10 characters.');
    if (pw !== pw2) return setMsg('Passwords do not match.');
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    if (error) return setMsg(error.message);
    window.location.href = '/';
  }

  if (state === 'checking') return <div className="wrap"><p className="mute">Checking your invitation…</p></div>;
  if (state === 'invalid')
    return (
      <div className="wrap" style={{ maxWidth: 420 }}>
        <h1>Link expired</h1>
        <p>This invitation link is invalid or has expired. Ask your admin to send a new invitation.</p>
        <a className="btn" href="/login">Go to sign in</a>
      </div>
    );
  return (
    <div className="wrap" style={{ maxWidth: 420 }}>
      <h1>Set your password</h1>
      <form className="card" onSubmit={submit}>
        <label>New password</label>
        <input type="password" value={pw} onChange={(e) => setPw(e.target.value)} required autoComplete="new-password" />
        <label>Confirm password</label>
        <input type="password" value={pw2} onChange={(e) => setPw2(e.target.value)} required autoComplete="new-password" />
        <p className="err">{msg}</p>
        <button>Save and continue</button>
      </form>
    </div>
  );
}

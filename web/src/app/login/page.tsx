'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg('');
    const { error } = await supabaseBrowser().auth.signInWithPassword({ email, password });
    if (error) {
      setMsg('Sign-in failed. Check your email and password, or ask your admin for an invite.');
      setBusy(false);
      return;
    }
    window.location.href = '/';
  }

  return (
    <div className="wrap" style={{ maxWidth: 420 }}>
      <h1 style={{ fontSize: 40, marginTop: 56 }}>PaadhamCare</h1>
      <p className="mute" style={{ fontSize: 15, maxWidth: 360 }}>Diabetic foot ulcer healing study. Wound tissue analysis and biomarker follow-up for Padham Paadhukappom Thittam.</p>
      <form className="card" onSubmit={submit}>
        <label>Email</label>
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="username" />
        <label>Password</label>
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required autoComplete="current-password" />
        <p className="err">{msg}</p>
        <button disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <p className="mute">Access is by admin invitation only.</p>
    </div>
  );
}

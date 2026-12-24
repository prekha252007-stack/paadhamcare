'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';

export default function SetPassword() {
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (pw.length < 10) return setMsg('Use at least 10 characters.');
    if (pw !== pw2) return setMsg('Passwords do not match.');
    const { error } = await supabaseBrowser().auth.updateUser({ password: pw });
    if (error) return setMsg(error.message);
    window.location.href = '/';
  }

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

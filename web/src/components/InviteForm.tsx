'use client';
import { useState } from 'react';

export default function InviteForm({ sites }: { sites: { id: string; name: string }[] }) {
  const [v, setV] = useState({ email: '', full_name: '', role: 'clinician', site_id: sites[0]?.id ?? '', new_site: '' });
  const [msg, setMsg] = useState('');
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg('');
    const r = await fetch('/api/admin/invite', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(v) });
    const j = await r.json().catch(() => ({}));
    setBusy(false);
    setOk(r.ok);
    setMsg(r.ok ? `Invitation sent to ${v.email}.` : j.error ?? 'Failed');
    if (r.ok) setTimeout(() => window.location.reload(), 1200);
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Invite a user</h2>
      <label>Email</label>
      <input type="email" required value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
      <label>Name</label>
      <input value={v.full_name} onChange={(e) => setV({ ...v, full_name: e.target.value })} />
      <label>Role</label>
      <select value={v.role} onChange={(e) => setV({ ...v, role: e.target.value })}>
        <option value="clinician">Clinician (one hospital)</option>
        <option value="admin">Admin (all hospitals)</option>
      </select>
      {v.role === 'clinician' && (
        <>
          <label>Hospital</label>
          <select value={v.site_id} onChange={(e) => setV({ ...v, site_id: e.target.value })}>
            {sites.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <label>…or add a new hospital</label>
          <input value={v.new_site} onChange={(e) => setV({ ...v, new_site: e.target.value })} placeholder="Hospital name" />
        </>
      )}
      <p className={ok ? 'ok' : 'err'}>{msg}</p>
      <button disabled={busy}>{busy ? 'Sending…' : 'Send invitation'}</button>
    </form>
  );
}

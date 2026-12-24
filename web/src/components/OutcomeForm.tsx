'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import type { Outcome } from '@/lib/types';

/** Clinician-recorded study outcomes (protocol section 13). Not derived from biomarkers or images. */
export default function OutcomeForm({ patientId, initial }: { patientId: string; initial: Outcome | null }) {
  const [v, setV] = useState({
    healing_status: initial?.healing_status ?? '',
    healed_on: initial?.healed_on ?? '',
    amputation: initial?.amputation ?? 'none',
    amputation_on: initial?.amputation_on ?? '',
    amputation_indication: initial?.amputation_indication ?? '',
    deterioration: initial?.deterioration ?? false,
    notes: initial?.notes ?? '',
  });
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg('');
    const sb = supabaseBrowser();
    const { data: { user } } = await sb.auth.getUser();
    const { error } = await sb.from('outcomes').upsert({
      patient_id: patientId,
      healing_status: v.healing_status || null,
      healed_on: v.healing_status === 'complete' && v.healed_on ? v.healed_on : null,
      amputation: v.amputation,
      amputation_on: v.amputation !== 'none' && v.amputation_on ? v.amputation_on : null,
      amputation_indication: v.amputation !== 'none' ? v.amputation_indication || null : null,
      deterioration: v.deterioration,
      notes: v.notes || null,
      updated_by: user?.id,
      updated_at: new Date().toISOString(),
    });
    setBusy(false);
    setMsg(error ? 'Could not save: ' + error.message : 'Saved.');
  }

  return (
    <form className="card" onSubmit={save}>
      <h2>Study outcomes</h2>
      <label>Wound-healing status at 12 weeks</label>
      <select value={v.healing_status} onChange={(e) => setV({ ...v, healing_status: e.target.value as typeof v.healing_status })}>
        <option value="">Not yet assessed</option>
        <option value="complete">Complete healing (closure, full epithelialisation, no drainage)</option>
        <option value="incomplete">Incomplete healing</option>
      </select>
      {v.healing_status === 'complete' && (<><label>Date of complete healing</label><input type="date" value={v.healed_on} onChange={(e) => setV({ ...v, healed_on: e.target.value })} /></>)}
      <label>Lower-limb amputation during follow-up</label>
      <select value={v.amputation} onChange={(e) => setV({ ...v, amputation: e.target.value as typeof v.amputation })}>
        <option value="none">None</option><option value="minor">Minor</option><option value="major">Major</option>
      </select>
      {v.amputation !== 'none' && (
        <>
          <label>Amputation date</label><input type="date" value={v.amputation_on} onChange={(e) => setV({ ...v, amputation_on: e.target.value })} />
          <label>Clinical indication</label><input value={v.amputation_indication} onChange={(e) => setV({ ...v, amputation_indication: e.target.value })} />
        </>
      )}
      <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input type="checkbox" style={{ width: 20 }} checked={v.deterioration} onChange={(e) => setV({ ...v, deterioration: e.target.checked })} />
        Clinical deterioration (progression of infection or tissue involvement)
      </label>
      <label>Notes</label>
      <textarea value={v.notes} onChange={(e) => setV({ ...v, notes: e.target.value })} />
      <p className={msg === 'Saved.' ? 'ok' : 'err'}>{msg}</p>
      <button disabled={busy}>{busy ? 'Saving…' : 'Save outcomes'}</button>
    </form>
  );
}

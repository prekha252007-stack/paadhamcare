'use client';
import { useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { downscale } from '@/lib/image';
import WoundEditor from './WoundEditor';

interface Analysis {
  status: string; gi?: number; slough?: number; eschar?: number;
  boundary_confidence?: number; tissue_confidence?: number;
  overlay_jpeg_base64?: string; boundary_png_base64?: string; model_version?: string;
}

const num = (v: string) => (v.trim() === '' ? null : Number(v));

export default function EntryForm({ patientId, siteId, timepoint }: { patientId: string; siteId: string; timepoint: 0 | 6 | 12 }) {
  const [f, setF] = useState<Record<string, string>>({});
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [preview, setPreview] = useState('');
  const [ai, setAi] = useState<Analysis | null>(null);
  const [tissue, setTissue] = useState({ gi: '', slough: '', eschar: '' });
  const [reviewed, setReviewed] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [maskBlob, setMaskBlob] = useState<Blob | null>(null);
  const [edited, setEdited] = useState(false);   // outline changed by clinician at any point
  const [dirty, setDirty] = useState(false);     // outline changed since last recalculation
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg(''); setAi(null); setReviewed(false); setMaskBlob(null); setEdited(false); setDirty(false);
    try {
      const blob = await downscale(file);
      setPhoto(blob);
      setPreview(URL.createObjectURL(blob));
      setBusy(true);
      const fd = new FormData();
      fd.append('image', blob, 'wound.jpg');
      const r = await fetch('/api/analyse', { method: 'POST', body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'analysis failed');
      setAi(j);
      if (j.status === 'ok') setTissue({ gi: String(j.gi), slough: String(j.slough), eschar: String(j.eschar) });
      else setMsg('The model did not find the wound. Paint the outline below, then press Recalculate tissue.');
    } catch (err) {
      setMsg(`${(err as Error).message}. You can still enter tissue values manually.`);
    } finally { setBusy(false); }
  }

  async function recalc() {
    if (!photo || !maskBlob) return;
    setBusy(true); setMsg('');
    try {
      const fd = new FormData();
      fd.append('image', photo, 'wound.jpg');
      fd.append('mask', maskBlob, 'mask.png');
      const r = await fetch('/api/analyse', { method: 'POST', body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'analysis failed');
      // keep our own outline; only take tissue numbers and overlay
      setAi({ ...j, boundary_png_base64: ai?.boundary_png_base64 });
      setDirty(false); setReviewed(false);
      if (j.status === 'ok') setTissue({ gi: String(j.gi), slough: String(j.slough), eschar: String(j.eschar) });
      else setMsg('Outline too small. Paint over the wound area.');
    } catch (err) { setMsg((err as Error).message); }
    finally { setBusy(false); }
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setMsg('');
    const t = { gi: num(tissue.gi), slough: num(tissue.slough), eschar: num(tissue.eschar) };
    const anyTissue = t.gi != null || t.slough != null || t.eschar != null;
    if (anyTissue) {
      if (t.gi == null || t.slough == null || t.eschar == null) return setMsg('Fill all three tissue values or none.');
      if (Math.abs(t.gi + t.slough + t.eschar - 100) > 1) return setMsg('Tissue percentages must add up to 100.');
      if (!reviewed) return setMsg('Tick the box to confirm you reviewed the tissue values.');
    }
    if (dirty) return setMsg('You changed the outline. Press Recalculate tissue before saving.');
    setBusy(true);
    const sb = supabaseBrowser();
    const { data: { user } } = await sb.auth.getUser();
    const base = `${siteId}/${patientId}/tp${timepoint}`;
    let photo_path: string | null = null;
    let overlay_path: string | null = null;
    let mask_path: string | null = null;
    if (photo) {
      const up = await sb.storage.from('wound-images').upload(`${base}-original.jpg`, photo, { contentType: 'image/jpeg', upsert: true });
      if (up.error) { setBusy(false); return setMsg('Photo upload failed: ' + up.error.message); }
      photo_path = `${base}-original.jpg`;
    }
    if (ai?.overlay_jpeg_base64) {
      const bytes = Uint8Array.from(atob(ai.overlay_jpeg_base64), (c) => c.charCodeAt(0));
      const up = await sb.storage.from('wound-images').upload(`${base}-overlay.jpg`, new Blob([bytes], { type: 'image/jpeg' }), { contentType: 'image/jpeg', upsert: true });
      if (!up.error) overlay_path = `${base}-overlay.jpg`;
    }
    if (maskBlob && photo && (edited || ai?.status === 'ok')) {
      const up = await sb.storage.from('wound-images').upload(`${base}-mask.png`, maskBlob, { contentType: 'image/png', upsert: true });
      if (!up.error) mask_path = `${base}-mask.png`;
    }
    const cnn = ai?.status === 'ok';
    const { error } = await sb.from('assessments').insert({
      patient_id: patientId, timepoint,
      vegf: num(f.vegf), cxcl8: num(f.cxcl8), cxcl10: num(f.cxcl10),
      ga_raw: num(f.ga_raw), albumin: num(f.albumin), saint_elian: num(f.saint_elian),
      rdw: num(f.rdw ?? ''), neutrophil: num(f.neutrophil ?? ''), lymphocyte: num(f.lymphocyte ?? ''),
      gi_pct: t.gi, slough_pct: t.slough, eschar_pct: t.eschar,
      ai_gi_pct: cnn ? ai!.gi : null, ai_slough_pct: cnn ? ai!.slough : null, ai_eschar_pct: cnn ? ai!.eschar : null,
      analysis_method: anyTissue ? (cnn ? (edited ? 'cnn+outline' : 'cnn') : 'manual') : null,
      model_version: cnn ? ai!.model_version : null,
      tissue_reviewed: anyTissue ? reviewed : false,
      notes: f.notes || null, photo_path, overlay_path, mask_path, created_by: user?.id,
    });
    setBusy(false);
    if (error) return setMsg(error.code === '23505' ? 'This timepoint is already recorded.' : 'Could not save: ' + error.message);
    window.location.href = `/patients/${patientId}`;
  }

  const field = (k: string, label: string, step = 'any', req = true) => (
    <div><label>{label}</label><input type="number" step={step} inputMode="decimal" required={req} value={f[k] ?? ''} onChange={set(k)} /></div>
  );

  return (
    <form onSubmit={save}>
      <div className="card">
        <h2>Left channel · wound exudate</h2>
        <div className="grid">{field('vegf', 'VEGF (pg/mL)')}{field('cxcl8', 'CXCL8')}{field('cxcl10', 'CXCL10')}</div>
      </div>
      <div className="card">
        <h2>Right channel · serum</h2>
        <div className="grid">{field('ga_raw', 'Glycated albumin')}{field('albumin', 'Albumin')}</div>
      </div>
      <div className="card">
        <h2>Clinical</h2>
        <div className="grid">{field('saint_elian', 'Saint Elian (10-30)', '1')}</div>
        <h2 style={{ marginTop: 12 }}>CBC (optional)</h2>
        <div className="grid">{field('rdw', 'RDW', 'any', false)}{field('neutrophil', 'Neutrophils', 'any', false)}{field('lymphocyte', 'Lymphocytes', 'any', false)}</div>
      </div>
      <div className="card">
        <h2>Wound photo</h2>
        <input type="file" accept="image/*" capture="environment" onChange={pick} />
        {busy && <p className="mute">Analysing…</p>}
        {preview && !ai && <img className="w" src={preview} alt="Wound" style={{ marginTop: 8 }} />}
        {preview && ai && (
          <div style={{ marginTop: 8 }}>
            <WoundEditor
              imageUrl={preview}
              initialMaskB64={ai.boundary_png_base64 ?? null}
              onMaskChange={(b, userEdited) => { setMaskBlob(b); if (userEdited) { setEdited(true); setDirty(true); } }}
            />
            <button type="button" disabled={busy || !maskBlob} onClick={recalc} style={{ marginTop: 8 }}>Recalculate tissue</button>
          </div>
        )}
        {ai?.overlay_jpeg_base64 && (
          <>
            <img className="w" src={`data:image/jpeg;base64,${ai.overlay_jpeg_base64}`} alt="CNN overlay" style={{ marginTop: 8 }} />
            <p className="mute">Tissue map (green granulation, yellow slough, dark eschar) inside the red outline. Tissue confidence {ai.tissue_confidence}. This is a suggestion; check it against the wound.</p>
          </>
        )}
        <div className="grid">
          <div><label>Granulation %</label><input type="number" step="0.1" value={tissue.gi} onChange={(e) => setTissue({ ...tissue, gi: e.target.value })} /></div>
          <div><label>Slough %</label><input type="number" step="0.1" value={tissue.slough} onChange={(e) => setTissue({ ...tissue, slough: e.target.value })} /></div>
          <div><label>Eschar %</label><input type="number" step="0.1" value={tissue.eschar} onChange={(e) => setTissue({ ...tissue, eschar: e.target.value })} /></div>
        </div>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" style={{ width: 20 }} checked={reviewed} onChange={(e) => setReviewed(e.target.checked)} />
          I reviewed these tissue values against the wound
        </label>
      </div>
      <div className="card"><label>Notes</label><textarea value={f.notes ?? ''} onChange={(e) => setF({ ...f, notes: e.target.value })} /></div>
      <p className="err">{msg}</p>
      <button disabled={busy}>{busy ? 'Working…' : 'Save'}</button>
    </form>
  );
}

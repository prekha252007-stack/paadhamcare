'use client';
import { useEffect, useState } from 'react';
import { supabaseBrowser } from '@/lib/supabase/client';
import { downscale } from '@/lib/image';
import WoundEditor, { type Pt } from './WoundEditor';
import { CONFIG } from '@/lib/config';

interface Analysis {
  status: string; gi?: number; slough?: number; eschar?: number;
  boundary_confidence?: number | null; tissue_confidence?: number;
  overlay_jpeg_base64?: string; boundary_png_base64?: string; model_version?: string;
}

const num = (v: string | undefined) => (v == null || v.trim() === '' ? null : Number(v));
const GRID = 224;

export default function EntryForm({ patientId, siteId, timepoint }: { patientId: string; siteId: string; timepoint: 0 | 6 | 12 }) {
  const hasHba1c = CONFIG.hba1cTimepoints.includes(timepoint);
  const [f, setF] = useState<Record<string, string>>({});
  const [flags, setFlags] = useState({ pdgf_unavailable: false, topical_pdgf: false });
  const [infection, setInfection] = useState('');
  const [photo, setPhoto] = useState<Blob | null>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [preview, setPreview] = useState('');
  const [ai, setAi] = useState<Analysis | null>(null);
  const [tissue, setTissue] = useState({ gi: '', slough: '', eschar: '' });
  const [reviewed, setReviewed] = useState(false);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [maskBlob, setMaskBlob] = useState<Blob | null>(null);
  const [cells, setCells] = useState(0);
  const [scalePts, setScalePts] = useState<[Pt, Pt] | null>(null);
  const [refCm, setRefCm] = useState('');
  const [edited, setEdited] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [annotBlob, setAnnotBlob] = useState<Blob | null>(null);
  const [manual, setManual] = useState(false);
  const set = (k: string) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  const nlr = num(f.neutrophil) && num(f.lymphocyte) ? (num(f.neutrophil)! / num(f.lymphocyte)!) : null;

  // wound area (cm²) from outline cells and the on-photo scale
  let pxPerCm: number | null = null;
  let areaCm2: number | null = null;
  if (dims && scalePts && num(refCm) && num(refCm)! > 0) {
    const d = Math.hypot((scalePts[1].x - scalePts[0].x) * dims.w, (scalePts[1].y - scalePts[0].y) * dims.h);
    if (d > 0) {
      pxPerCm = d / num(refCm)!;
      areaCm2 = (cells * (dims.w / GRID) * (dims.h / GRID)) / (pxPerCm * pxPerCm);
    }
  }

  async function pick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMsg(''); setAi(null); setReviewed(false); setMaskBlob(null); setEdited(false); setDirty(false); setScalePts(null); setCells(0);
    try {
      const blob = await downscale(file);
      const bmp = await createImageBitmap(blob);
      setDims({ w: bmp.width, h: bmp.height });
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
      else setMsg('The model did not find the wound. Paint over the wound below. Tissue is calculated automatically.');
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
      setAi({ ...j, boundary_png_base64: ai?.boundary_png_base64 });
      setDirty(false); setReviewed(false);
      if (j.status === 'ok') setTissue({ gi: String(j.gi), slough: String(j.slough), eschar: String(j.eschar) });
      else setMsg('Outline too small. Paint over the wound area.');
    } catch (err) { setMsg((err as Error).message); }
    finally { setBusy(false); }
  }

  // recalculate tissue by itself shortly after the outline stops changing
  useEffect(() => {
    if (!dirty || !maskBlob || busy) return;
    const t = setTimeout(() => { recalc(); }, 1200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, maskBlob]);

  async function analyseAgain() {
    if (!photo) return;
    setBusy(true); setMsg('');
    try {
      const fd = new FormData(); fd.append('image', photo, 'wound.jpg');
      const r = await fetch('/api/analyse', { method: 'POST', body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? 'analysis failed');
      setAi(j);
      if (j.status === 'ok') setTissue({ gi: String(j.gi), slough: String(j.slough), eschar: String(j.eschar) });
      else setMsg('The model did not find the wound. Paint over the wound; tissue is calculated automatically.');
    } catch (err) { setMsg(`${(err as Error).message}. The analysis server may be waking up; wait a minute and try again.`); }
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
    if (dirty) return setMsg('Tissue is still being recalculated for your new outline. Wait a few seconds and save again.');
    if (num(f.lymphocyte) === 0) return setMsg('Lymphocyte count cannot be zero.');
    if (areaCm2 == null && (scalePts || num(refCm))) return setMsg('Scale incomplete: tap two points on the ruler AND enter its length in cm, or clear both.');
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
    let annotated_ok = false;
    if (annotBlob) {
      const up = await sb.storage.from('wound-images').upload(`${base}-annotated.jpg`, annotBlob, { contentType: 'image/jpeg', upsert: true });
      annotated_ok = !up.error;
    }
    void annotated_ok;
    if (maskBlob && photo) {
      const up = await sb.storage.from('wound-images').upload(`${base}-mask.png`, maskBlob, { contentType: 'image/png', upsert: true });
      if (!up.error) mask_path = `${base}-mask.png`;
    }
    const cnn = ai?.status === 'ok';
    const { error } = await sb.from('assessments').insert({
      patient_id: patientId, timepoint,
      neutrophil: num(f.neutrophil), lymphocyte: num(f.lymphocyte),
      hscrp: num(f.hscrp), hba1c: hasHba1c ? num(f.hba1c) : num(f.hba1c),
      pdgf: flags.pdgf_unavailable ? null : num(f.pdgf), pdgf_unavailable: flags.pdgf_unavailable,
      saint_elian: num(f.saint_elian),
      infection_status: infection || null, topical_pdgf: flags.topical_pdgf, treatment_notes: f.treatment_notes || null,
      wound_area_cm2: areaCm2 == null ? null : Number(areaCm2.toFixed(3)), scale_px_per_cm: pxPerCm == null ? null : Number(pxPerCm.toFixed(3)),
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

  const field = (k: string, label: string, step = 'any', req = true, disabled = false) => (
    <div><label>{label}</label><input type="number" step={step} inputMode="decimal" required={req && !disabled} disabled={disabled} value={f[k] ?? ''} onChange={set(k)} /></div>
  );

  return (
    <form onSubmit={save}>
      <div className="card">
        <h2>Systemic biomarkers (blood)</h2>
        <div className="grid">
          {field('neutrophil', 'Absolute neutrophils')}
          {field('lymphocyte', 'Absolute lymphocytes')}
          {field('hscrp', 'hsCRP (mg/L)')}
          {hasHba1c ? field('hba1c', 'HbA1c (%)') : <div><label>HbA1c (%)</label><input disabled placeholder="Not scheduled at Week 6" /></div>}
        </div>
        <p className="mute">NLR = {nlr == null ? '-' : nlr.toFixed(2)} (calculated).</p>
      </div>

      <div className="card">
        <h2>Wound-fluid PDGF</h2>
        {field('pdgf', 'PDGF concentration (assay units, typically pg/mL)', 'any', true, flags.pdgf_unavailable)}
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" style={{ width: 20 }} checked={flags.pdgf_unavailable} onChange={(e) => setFlags({ ...flags, pdgf_unavailable: e.target.checked })} />
          Sample unavailable (not enough exudate or unsafe to collect)
        </label>
      </div>

      <div className="card">
        <h2>Clinical</h2>
        <div className="grid">{field('saint_elian', `Saint Elian score (${CONFIG.saintElian.min}-${CONFIG.saintElian.max})`, '1')}</div>
        <label>Infection status (clinical criteria)</label>
        <select value={infection} onChange={(e) => setInfection(e.target.value)}>
          <option value="">Not recorded</option><option value="infected">Clinically infected</option><option value="non_infected">Non-infected</option>
        </select>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" style={{ width: 20 }} checked={flags.topical_pdgf} onChange={(e) => setFlags({ ...flags, topical_pdgf: e.target.checked })} />
          Exogenous PDGF-containing topical used (affects wound-fluid PDGF)
        </label>
        <label>Treatments since last visit (antibiotics, debridement, offloading, NPWT, etc.)</label>
        <textarea value={f.treatment_notes ?? ''} onChange={(e) => setF({ ...f, treatment_notes: e.target.value })} />
      </div>

      <div className="card">
        <h2>Wound photo, outline and tissue</h2>
        <p className="mute">Photograph with a ruler or scale sticker beside the wound, camera held parallel to the wound at a consistent distance.</p>
        <input type="file" accept="image/*" onChange={pick} />
        {busy && <p className="mute">Working…</p>}
        {photo && !ai && !busy && <button type="button" onClick={analyseAgain} style={{ marginTop: 8 }}>Analyse photo</button>}
        {preview && !ai && <img className="w" src={preview} alt="Wound" style={{ marginTop: 8 }} />}
        {preview && ai && (
          <div style={{ marginTop: 8 }}>
            <WoundEditor
              imageUrl={preview}
              initialMaskB64={ai.boundary_png_base64 ?? null}
              onScalePoints={setScalePts}
              onAnnotated={setAnnotBlob}
              onMaskChange={(b, userEdited, c) => { setMaskBlob(b); setCells(c); if (userEdited) { setEdited(true); setDirty(true); } }}
            />
            <p className="mute">{busy ? 'Calculating tissue…' : dirty ? 'Outline changed. Tissue will recalculate in a moment.' : 'Tissue is calculated automatically from the outline.'}</p>
            <div className="grid" style={{ marginTop: 8 }}>
              <div><label>Scale length between your two taps (cm)</label><input type="number" step="any" value={refCm} onChange={(e) => setRefCm(e.target.value)} /></div>
              <div><label>Wound area</label><input readOnly value={areaCm2 == null ? 'set scale to calculate' : `${areaCm2.toFixed(2)} cm²`} /></div>
            </div>
          </div>
        )}
        {ai?.overlay_jpeg_base64 && (
          <>
            <img className="w" src={`data:image/jpeg;base64,${ai.overlay_jpeg_base64}`} alt="Tissue map" style={{ marginTop: 8 }} />
            <p className="mute">Tissue map (green granulation, yellow slough, dark eschar) inside the outline. Confidence {ai.tissue_confidence}. A suggestion only; check it against the wound.</p>
          </>
        )}
        <div className="grid">
          <div><label>Granulation %</label><input type="number" step="0.1" readOnly={!manual && ai?.status === 'ok'} value={tissue.gi} onChange={(e) => setTissue({ ...tissue, gi: e.target.value })} /></div>
          <div><label>Slough %</label><input type="number" step="0.1" readOnly={!manual && ai?.status === 'ok'} value={tissue.slough} onChange={(e) => setTissue({ ...tissue, slough: e.target.value })} /></div>
          <div><label>Eschar %</label><input type="number" step="0.1" readOnly={!manual && ai?.status === 'ok'} value={tissue.eschar} onChange={(e) => setTissue({ ...tissue, eschar: e.target.value })} /></div>
        </div>
        {ai?.status === 'ok' && (
          <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input type="checkbox" checked={manual} onChange={(e) => setManual(e.target.checked)} />
            Type the values myself instead
          </label>
        )}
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

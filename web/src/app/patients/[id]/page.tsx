import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireProfile } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { changes, lbrs, measuresOf } from '@/lib/scoring';
import type { Assessment, Outcome, Patient } from '@/lib/types';
import Nav from '@/components/Nav';
import { BaselinePanel, FollowUpPanel } from '@/components/Panels';
import TrajectoryCharts from '@/components/TrajectoryCharts';
import OutcomeForm from '@/components/OutcomeForm';

export const dynamic = 'force-dynamic';

const nn = (v: unknown) => (v == null ? null : Number(v));

export default async function PatientPage({ params }: { params: { id: string } }) {
  const profile = await requireProfile();
  const sb = supabaseServer();
  const { data: patient } = await sb.from('patients').select('*').eq('id', params.id).maybeSingle();
  if (!patient) notFound();
  const { data: list } = await sb.from('assessments').select('*').eq('patient_id', params.id).order('timepoint');
  const { data: outcome } = await sb.from('outcomes').select('*').eq('patient_id', params.id).maybeSingle();
  const as = (list ?? []) as Assessment[];
  const by = (t: number) => as.find((a) => a.timepoint === t);
  const base = by(0);
  const p = patient as Patient;

  const signed: Record<string, string> = {};
  for (const a of as) {
    if (a.overlay_path) {
      const { data } = await sb.storage.from('wound-images').createSignedUrl(a.overlay_path, 600);
      if (data) signed[a.id] = data.signedUrl;
    }
  }

  const annotated: Record<string, string> = {};
  for (const a of as) {
    const { data } = await sb.storage.from('wound-images').createSignedUrl(`${p.site_id}/${p.id}/tp${a.timepoint}-annotated.jpg`, 600);
    if (data) annotated[a.id] = data.signedUrl;
  }

  return (
    <>
      <Nav profile={profile} />
      <div className="wrap">
        <Link href="/">← Patients</Link>
        <h1>{p.study_id}</h1>
        <p className="mute">{[p.age && `${p.age}y`, p.sex, p.dm_type].filter(Boolean).join(' · ')}</p>

        {[0, 6, 12].map((tp) => {
          const a = by(tp);
          const label = tp === 0 ? 'Baseline' : `Week ${tp}`;
          const locked = tp > 0 && !base;
          return (
            <section key={tp}>
              {!a ? (
                <div className="card" style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>{label}: not recorded</span>
                  {locked ? <span className="mute">Record baseline first</span> : <Link className="btn" href={`/patients/${p.id}/entry/${tp}`}>Add data</Link>}
                </div>
              ) : (
                <>
                  {tp === 0 ? (
                    <BaselinePanel m={measuresOf(a)} />
                  ) : base ? (
                    <FollowUpPanel lb={lbrs(measuresOf(base), measuresOf(a), tp as 6 | 12)} ch={changes(measuresOf(base), measuresOf(a))} tp={tp as 6 | 12} />
                  ) : null}
                  <div className="card">
                    <b>{label}</b> <span className="mute">{a.assessed_on}</span>
                    <div className="mute">
                      {a.infection_status && `Infection: ${a.infection_status === 'infected' ? 'clinically infected' : 'non-infected'}`}
                      {a.topical_pdgf && ' · topical PDGF used'}
                    </div>
                    {a.treatment_notes && <div className="mute">Treatment: {a.treatment_notes}</div>}
                    {a.analysis_method && (
                      <div className="mute">
                        Tissue: {a.analysis_method === 'manual' ? 'manual' : a.analysis_method === 'cnn+outline' ? 'CNN with clinician-corrected outline' : 'CNN suggestion'}
                        {a.tissue_reviewed ? ', clinician reviewed' : ''}
                        {nn(a.ai_gi_pct) != null && nn(a.gi_pct) != null && nn(a.ai_gi_pct) !== nn(a.gi_pct) && ` (model granulation ${a.ai_gi_pct}% → corrected ${a.gi_pct}%)`}
                      </div>
                    )}
                    {signed[a.id] && <img className="w" src={signed[a.id]} alt="Tissue map" style={{ marginTop: 8 }} />}
                    {annotated[a.id] && <><p className="mute" style={{ marginTop: 8 }}>Clinician markings</p><img className="w" src={annotated[a.id]} alt="Photo with clinician markings" /></>}
                  </div>
                </>
              )}
            </section>
          );
        })}

        <h2>Outcomes</h2>
        <OutcomeForm patientId={p.id} initial={(outcome as Outcome | null) ?? null} />

        <h2>Trajectory</h2>
        <TrajectoryCharts
          rows={as.map((a) => ({
            label: a.timepoint === 0 ? 'Base' : `Wk${a.timepoint}`,
            nlr: nn(a.nlr), hscrp: nn(a.hscrp), hba1c: nn(a.hba1c),
            pdgf: a.pdgf_unavailable ? null : nn(a.pdgf),
            saint_elian: nn(a.saint_elian), area: nn(a.wound_area_cm2),
            gi: nn(a.gi_pct), slough: nn(a.slough_pct), eschar: nn(a.eschar_pct),
          }))}
        />
      </div>
    </>
  );
}

import Link from 'next/link';
import { notFound } from 'next/navigation';
import { requireProfile } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import { baselineProfile, evaluateFollowUp } from '@/lib/scoring';
import type { Assessment, Measures, Patient } from '@/lib/types';
import Nav from '@/components/Nav';
import { BaselinePanel, FollowUpPanel } from '@/components/Panels';
import TrajectoryCharts from '@/components/TrajectoryCharts';

export const dynamic = 'force-dynamic';

const m = (a: Assessment): Measures => ({
  ratio: Number(a.ratio), vegf: Number(a.vegf), ga_pct: Number(a.ga_pct),
  saint_elian: Number(a.saint_elian), gi_pct: a.gi_pct == null ? null : Number(a.gi_pct),
});

export default async function PatientPage({ params }: { params: { id: string } }) {
  const profile = await requireProfile();
  const sb = supabaseServer();
  const { data: patient } = await sb.from('patients').select('*').eq('id', params.id).maybeSingle();
  if (!patient) notFound();
  const { data: list } = await sb.from('assessments').select('*').eq('patient_id', params.id).order('timepoint');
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
                  {tp === 0 ? <BaselinePanel p={baselineProfile(m(a))} /> : base ? <FollowUpPanelSafe base={m(base)} cur={m(a)} tp={tp as 6 | 12} /> : null}
                  <div className="card">
                    <b>{label}</b> <span className="mute">{a.assessed_on}</span>
                    <div className="mute">
                      Ratio {Number(a.ratio).toFixed(2)} · VEGF {a.vegf} · GA {Number(a.ga_pct).toFixed(1)}% · Saint Elian {a.saint_elian}
                      {a.gi_pct != null && ` · GI ${a.gi_pct}%`}
                    </div>
                    {a.analysis_method && (
                      <div className="mute">
                        Tissue: {a.analysis_method === 'cnn' ? 'CNN suggestion' : 'manual'}{a.tissue_reviewed ? ', clinician reviewed' : ''}
                        {a.ai_gi_pct != null && a.gi_pct != null && Number(a.ai_gi_pct) !== Number(a.gi_pct) && ` (model GI ${a.ai_gi_pct}% → corrected ${a.gi_pct}%)`}
                      </div>
                    )}
                    {signed[a.id] && <img className="w" src={signed[a.id]} alt="Wound overlay" style={{ marginTop: 8 }} />}
                  </div>
                </>
              )}
            </section>
          );
        })}

        <h2>Trajectory</h2>
        <TrajectoryCharts
          rows={as.map((a) => ({ label: a.timepoint === 0 ? 'Base' : `Wk${a.timepoint}`, ratio: Number(a.ratio), vegf: Number(a.vegf), ga_pct: Number(a.ga_pct), saint_elian: a.saint_elian, gi_pct: a.gi_pct == null ? null : Number(a.gi_pct) }))}
        />
      </div>
    </>
  );
}

function FollowUpPanelSafe({ base, cur, tp }: { base: Measures; cur: Measures; tp: 6 | 12 }) {
  try {
    return <FollowUpPanel r={evaluateFollowUp(base, cur, tp)} tp={tp} />;
  } catch (e) {
    return <div className="card err">Cannot score: {(e as Error).message}</div>;
  }
}

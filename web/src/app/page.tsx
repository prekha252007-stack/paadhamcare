import Link from 'next/link';
import { requireProfile } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import Nav from '@/components/Nav';

export const dynamic = 'force-dynamic';

export default async function Home() {
  const profile = await requireProfile();
  const sb = supabaseServer();
  const { data: patients } = await sb
    .from('patients')
    .select('id,study_id,age,sex,dm_type,site_id,assessments(timepoint)')
    .order('created_at', { ascending: false });

  return (
    <>
      <Nav profile={profile} />
      <div className="wrap">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h1>Patients</h1>
          {profile.site_id && <Link className="btn" href="/patients/new">+ New patient</Link>}
        </div>
        {!profile.site_id && <p className="mute">Admins view all hospitals. Patients are registered by clinicians.</p>}
        {(patients ?? []).length === 0 && <p className="mute">No patients yet.</p>}
        {(patients ?? []).map((p: any) => {
          const done = (p.assessments ?? []).map((a: any) => a.timepoint).sort((a: number, b: number) => a - b);
          return (
            <Link key={p.id} href={`/patients/${p.id}`} className="card" style={{ display: 'block', color: 'inherit' }}>
              <b>{p.study_id}</b> <span className="mute">{[p.age && `${p.age}y`, p.sex, p.dm_type].filter(Boolean).join(' · ')}</span>
              <div className="mute">Completed: {done.length ? done.map((t: number) => (t === 0 ? 'Baseline' : `Wk ${t}`)).join(', ') : 'none'}</div>
            </Link>
          );
        })}
      </div>
    </>
  );
}

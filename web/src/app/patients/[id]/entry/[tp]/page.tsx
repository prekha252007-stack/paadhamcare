import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireProfile } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import Nav from '@/components/Nav';
import EntryForm from '@/components/EntryForm';

export default async function Entry({ params }: { params: { id: string; tp: string } }) {
  const profile = await requireProfile();
  const tp = Number(params.tp);
  if (![0, 6, 12].includes(tp)) notFound();
  const sb = supabaseServer();
  const { data: patient } = await sb.from('patients').select('id,site_id,study_id').eq('id', params.id).maybeSingle();
  if (!patient) notFound();
  const { data: existing } = await sb.from('assessments').select('timepoint').eq('patient_id', params.id);
  const has = (existing ?? []).map((a: any) => a.timepoint);
  if (has.includes(tp) || (tp > 0 && !has.includes(0))) redirect(`/patients/${params.id}`);

  return (
    <>
      <Nav profile={profile} />
      <div className="wrap">
        <Link href={`/patients/${params.id}`}>← {patient.study_id}</Link>
        <h1>{tp === 0 ? 'Baseline' : `Week ${tp}`} data</h1>
        <EntryForm patientId={patient.id} siteId={patient.site_id} timepoint={tp as 0 | 6 | 12} />
      </div>
    </>
  );
}

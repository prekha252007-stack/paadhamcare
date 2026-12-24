import { redirect } from 'next/navigation';
import { requireProfile } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import Nav from '@/components/Nav';

export default async function NewPatient({ searchParams }: { searchParams: { error?: string } }) {
  const profile = await requireProfile();
  if (!profile.site_id) redirect('/');

  async function create(form: FormData) {
    'use server';
    const p = await requireProfile();
    if (!p.site_id) redirect('/');
    const studyId = String(form.get('study_id') ?? '').trim();
    if (!studyId) redirect('/patients/new?error=Study%20ID%20is%20required');
    const age = Number(form.get('age')) || null;
    const sex = ['M', 'F'].includes(String(form.get('sex'))) ? String(form.get('sex')) : null;
    const dm = ['T1DM', 'T2DM'].includes(String(form.get('dm_type'))) ? String(form.get('dm_type')) : null;
    const sb = supabaseServer();
    const { data: { user } } = await sb.auth.getUser();
    const { data, error } = await sb
      .from('patients')
      .insert({ site_id: p.site_id, study_id: studyId, age, sex, dm_type: dm, created_by: user?.id, enrolled_on: new Date().toISOString().slice(0, 10) })
      .select('id')
      .single();
    if (error) redirect(`/patients/new?error=${encodeURIComponent(error.code === '23505' ? 'That Study ID already exists at your hospital' : 'Could not save')}`);
    redirect(`/patients/${data.id}`);
  }

  return (
    <>
      <Nav profile={profile} />
      <div className="wrap" style={{ maxWidth: 480 }}>
        <h1>New patient</h1>
        <form className="card" action={create}>
          <label>Study ID (use a code, not a hospital number)</label>
          <input name="study_id" required />
          <label>Age</label>
          <input name="age" type="number" min={1} max={120} />
          <label>Sex</label>
          <select name="sex" defaultValue=""><option value="">-</option><option>M</option><option>F</option></select>
          <label>Diabetes type</label>
          <select name="dm_type" defaultValue=""><option value="">-</option><option>T1DM</option><option>T2DM</option></select>
          <p className="err">{searchParams.error}</p>
          <button>Save</button>
        </form>
      </div>
    </>
  );
}

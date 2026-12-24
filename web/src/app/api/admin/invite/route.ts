import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export async function POST(req: Request) {
  const sb = supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const { data: me } = await sb.from('profiles').select('role,active').eq('id', user.id).maybeSingle();
  if (!me || me.role !== 'admin' || !me.active) return NextResponse.json({ error: 'forbidden' }, { status: 403 });

  const body = await req.json().catch(() => null);
  const email = String(body?.email ?? '').trim().toLowerCase();
  const role = body?.role === 'admin' ? 'admin' : 'clinician';
  const fullName = String(body?.full_name ?? '').trim() || null;
  let siteId: string | null = body?.site_id || null;
  const newSite = String(body?.new_site ?? '').trim();

  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return NextResponse.json({ error: 'invalid email' }, { status: 400 });

  const admin = supabaseAdmin();
  if (newSite) {
    const { data: s, error } = await admin.from('sites').insert({ name: newSite }).select('id').single();
    if (error) return NextResponse.json({ error: error.message }, { status: 400 });
    siteId = s.id;
  }
  if (role === 'clinician' && !siteId) return NextResponse.json({ error: 'clinicians need a hospital' }, { status: 400 });

  const origin = new URL(req.url).origin;
  const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${origin}/auth/set-password` });
  if (error || !data.user) return NextResponse.json({ error: error?.message ?? 'invite failed' }, { status: 400 });

  const { error: pErr } = await admin.from('profiles').upsert({
    id: data.user.id, email, full_name: fullName, role,
    site_id: role === 'admin' ? null : siteId, active: true,
  });
  if (pErr) return NextResponse.json({ error: pErr.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

// Deactivate / reactivate a user.
export async function PATCH(req: Request) {
  const sb = supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const { data: me } = await sb.from('profiles').select('role,active').eq('id', user.id).maybeSingle();
  if (!me || me.role !== 'admin' || !me.active) return NextResponse.json({ error: 'forbidden' }, { status: 403 });
  const body = await req.json().catch(() => null);
  if (!body?.id || typeof body.active !== 'boolean') return NextResponse.json({ error: 'bad request' }, { status: 400 });
  if (body.id === user.id) return NextResponse.json({ error: 'cannot change your own access' }, { status: 400 });
  const { error } = await supabaseAdmin().from('profiles').update({ active: body.active }).eq('id', body.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  return NextResponse.json({ ok: true });
}

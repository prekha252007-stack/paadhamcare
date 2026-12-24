import { redirect } from 'next/navigation';
import { supabaseServer } from './supabase/server';
import type { Profile } from './types';

/** Returns the signed-in user's active profile, or redirects to /login. */
export async function requireProfile(): Promise<Profile> {
  const sb = supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect('/login');
  const { data } = await sb.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (!data || !data.active) redirect('/login?error=no-access');
  return data as Profile;
}

export async function requireAdmin(): Promise<Profile> {
  const p = await requireProfile();
  if (p.role !== 'admin') redirect('/');
  return p;
}

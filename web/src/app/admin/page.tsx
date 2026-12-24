import { requireAdmin } from '@/lib/auth';
import { supabaseServer } from '@/lib/supabase/server';
import Nav from '@/components/Nav';
import InviteForm from '@/components/InviteForm';
import UserRow from '@/components/UserRow';

export const dynamic = 'force-dynamic';

export default async function Admin() {
  const profile = await requireAdmin();
  const sb = supabaseServer();
  const { data: sites } = await sb.from('sites').select('id,name').order('name');
  const { data: users } = await sb.from('profiles').select('id,email,full_name,role,site_id,active').order('email');
  const siteName = (id: string | null) => (sites ?? []).find((s) => s.id === id)?.name ?? 'All';

  return (
    <>
      <Nav profile={profile} />
      <div className="wrap">
        <h1>Users and hospitals</h1>
        <InviteForm sites={sites ?? []} />
        <div className="card">
          <table>
            <thead><tr><th>User</th><th>Role</th><th>Hospital</th><th></th></tr></thead>
            <tbody>
              {(users ?? []).map((u) => (
                <tr key={u.id}>
                  <td>{u.full_name ?? ''}<div className="mute">{u.email}{!u.active && ' (inactive)'}</div></td>
                  <td>{u.role}</td>
                  <td>{siteName(u.site_id)}</td>
                  <td><UserRow id={u.id} active={u.active} self={u.id === profile.id} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

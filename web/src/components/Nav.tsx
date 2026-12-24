import Link from 'next/link';
import type { Profile } from '@/lib/types';

export default function Nav({ profile }: { profile: Profile }) {
  return (
    <div className="nav">
      <Link href="/"><b>PaadhamCare</b></Link>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        {profile.role === 'admin' && <Link href="/admin">Admin</Link>}
        <span className="mute">{profile.email}</span>
        <form action="/auth/signout" method="post"><button className="ghost">Sign out</button></form>
      </div>
    </div>
  );
}

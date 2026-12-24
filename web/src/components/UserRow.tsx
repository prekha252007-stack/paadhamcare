'use client';
import { useState } from 'react';

export default function UserRow({ id, active, self }: { id: string; active: boolean; self: boolean }) {
  const [busy, setBusy] = useState(false);
  if (self) return <span className="mute">you</span>;
  return (
    <button
      className="ghost"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await fetch('/api/admin/invite', { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, active: !active }) });
        window.location.reload();
      }}
    >
      {active ? 'Deactivate' : 'Reactivate'}
    </button>
  );
}

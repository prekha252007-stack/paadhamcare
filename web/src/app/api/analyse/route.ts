import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';

export const maxDuration = 60;

// Authenticated proxy to the Python/ONNX inference service.
export async function POST(req: Request) {
  const { data: { user } } = await supabaseServer().auth.getUser();
  if (!user) return NextResponse.json({ error: 'unauthorised' }, { status: 401 });
  const url = process.env.INFERENCE_URL;
  const key = process.env.INFERENCE_API_KEY;
  if (!url || !key) return NextResponse.json({ error: 'inference service not configured' }, { status: 503 });

  const form = await req.formData().catch(() => null);
  const image = form?.get('image');
  if (!(image instanceof Blob)) return NextResponse.json({ error: 'image required' }, { status: 400 });

  const fwd = new FormData();
  fwd.append('image', image, 'wound.jpg');
  const mask = form?.get('mask');
  if (mask instanceof Blob) fwd.append('mask', mask, 'mask.png');
  try {
    const r = await fetch(`${url.replace(/\/$/, '')}/analyse`, {
      method: 'POST', headers: { 'X-API-Key': key }, body: fwd, signal: AbortSignal.timeout(50_000),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) return NextResponse.json({ error: j?.detail ?? 'analysis failed' }, { status: 502 });
    return NextResponse.json(j);
  } catch {
    return NextResponse.json({ error: 'inference service unreachable' }, { status: 502 });
  }
}

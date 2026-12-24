'use client';
import { useEffect, useRef, useState } from 'react';

const N = 224; // same grid the model uses

/** Paint-to-edit wound outline. Starts from the CNN suggestion; clinician adds or erases. */
export default function WoundEditor({
  imageUrl, initialMaskB64, onMaskChange,
}: {
  imageUrl: string;
  initialMaskB64: string | null;
  onMaskChange: (png: Blob, userEdited: boolean) => void;
}) {
  const view = useRef<HTMLCanvasElement>(null);
  const maskC = useRef<HTMLCanvasElement | null>(null);
  const [mode, setMode] = useState<'add' | 'erase'>('add');
  const [size, setSize] = useState(8);
  const [aspect, setAspect] = useState(1);
  const drawing = useRef(false);

  function getMask() {
    if (!maskC.current) {
      const c = document.createElement('canvas');
      c.width = N; c.height = N;
      maskC.current = c;
    }
    return maskC.current;
  }

  function redraw() {
    const v = view.current; if (!v) return;
    const ctx = v.getContext('2d')!;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, v.width, v.height);
    ctx.drawImage(getMask(), 0, 0, v.width, v.height);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = 'rgba(255,60,60,0.45)';
    ctx.fillRect(0, 0, v.width, v.height);
    ctx.globalCompositeOperation = 'source-over';
  }

  async function exportMask(edited: boolean) {
    const t = document.createElement('canvas');
    t.width = N; t.height = N;
    const ctx = t.getContext('2d')!;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, N, N);
    ctx.drawImage(getMask(), 0, 0);
    const blob: Blob = await new Promise((res) => t.toBlob((b) => res(b!), 'image/png'));
    onMaskChange(blob, edited);
  }

  // load suggestion
  useEffect(() => {
    const m = getMask().getContext('2d')!;
    m.clearRect(0, 0, N, N);
    if (initialMaskB64) {
      const im = new Image();
      im.onload = () => {
        const t = document.createElement('canvas'); t.width = N; t.height = N;
        const tc = t.getContext('2d')!; tc.drawImage(im, 0, 0, N, N);
        const d = tc.getImageData(0, 0, N, N);
        for (let i = 0; i < d.data.length; i += 4) {
          const on = d.data[i] > 127;
          d.data[i] = d.data[i + 1] = d.data[i + 2] = 255;
          d.data[i + 3] = on ? 255 : 0;
        }
        m.putImageData(d, 0, 0);
        redraw(); exportMask(false);
      };
      im.src = `data:image/png;base64,${initialMaskB64}`;
    } else { redraw(); exportMask(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMaskB64]);

  useEffect(() => {
    const im = new Image();
    im.onload = () => setAspect(im.width / im.height);
    im.src = imageUrl;
  }, [imageUrl]);

  function paint(e: React.PointerEvent<HTMLCanvasElement>) {
    const v = view.current!; const r = v.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * N;
    const y = ((e.clientY - r.top) / r.height) * N;
    const ctx = getMask().getContext('2d')!;
    ctx.globalCompositeOperation = mode === 'add' ? 'source-over' : 'destination-out';
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(x, y, size, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    redraw();
  }

  return (
    <div>
      <div style={{ position: 'relative', width: '100%', aspectRatio: String(aspect), touchAction: 'none' }}>
        <img src={imageUrl} alt="Wound" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: 8 }} />
        <canvas
          ref={view} width={448} height={Math.round(448 / aspect)}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: 'crosshair' }}
          onPointerDown={(e) => { drawing.current = true; (e.target as HTMLElement).setPointerCapture(e.pointerId); paint(e); }}
          onPointerMove={(e) => { if (drawing.current) paint(e); }}
          onPointerUp={() => { if (drawing.current) { drawing.current = false; exportMask(true); } }}
          onPointerCancel={() => { drawing.current = false; }}
        />
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
        <button type="button" className={mode === 'add' ? '' : 'ghost'} onClick={() => setMode('add')}>Add to wound</button>
        <button type="button" className={mode === 'erase' ? '' : 'ghost'} onClick={() => setMode('erase')}>Erase</button>
        <label style={{ margin: 0, flex: 1, minWidth: 140 }}>Brush size
          <input type="range" min={2} max={30} value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </label>
      </div>
      <p className="mute">Red = wound outline. Paint over any wound the model missed (including toes), erase skin or background it included, then press Recalculate tissue.</p>
    </div>
  );
}

'use client';
import { useEffect, useRef, useState } from 'react';

const N = 224; // same grid the model uses

export type Pt = { x: number; y: number }; // normalised 0..1 of the photo

/** Paint-to-edit wound outline, plus a 2-tap scale marker for converting area to cm². */
export default function WoundEditor({
  imageUrl, initialMaskB64, onMaskChange, onScalePoints,
}: {
  imageUrl: string;
  initialMaskB64: string | null;
  onMaskChange: (png: Blob, userEdited: boolean, cells: number) => void;
  onScalePoints: (pts: [Pt, Pt] | null) => void;
}) {
  const view = useRef<HTMLCanvasElement>(null);
  const maskC = useRef<HTMLCanvasElement | null>(null);
  const scaleRef = useRef<Pt[]>([]);
  const [mode, setMode] = useState<'add' | 'erase' | 'scale'>('add');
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
    const pts = scaleRef.current;
    if (pts.length) {
      ctx.strokeStyle = '#ffd400'; ctx.fillStyle = '#ffd400'; ctx.lineWidth = 3;
      pts.forEach((p) => { ctx.beginPath(); ctx.arc(p.x * v.width, p.y * v.height, 6, 0, Math.PI * 2); ctx.fill(); });
      if (pts.length === 2) {
        ctx.beginPath(); ctx.moveTo(pts[0].x * v.width, pts[0].y * v.height); ctx.lineTo(pts[1].x * v.width, pts[1].y * v.height); ctx.stroke();
      }
    }
  }

  async function exportMask(edited: boolean) {
    const m = getMask().getContext('2d')!.getImageData(0, 0, N, N).data;
    let cells = 0;
    for (let i = 3; i < m.length; i += 4) if (m[i] > 127) cells++;
    const t = document.createElement('canvas');
    t.width = N; t.height = N;
    const ctx = t.getContext('2d')!;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, N, N);
    ctx.drawImage(getMask(), 0, 0);
    const blob: Blob = await new Promise((res) => t.toBlob((b) => res(b!), 'image/png'));
    onMaskChange(blob, edited, cells);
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

  function pos(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = view.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
  }

  function paint(e: React.PointerEvent<HTMLCanvasElement>) {
    const p = pos(e);
    const ctx = getMask().getContext('2d')!;
    ctx.globalCompositeOperation = mode === 'add' ? 'source-over' : 'destination-out';
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(p.x * N, p.y * N, size, 0, Math.PI * 2); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    redraw();
  }

  function down(e: React.PointerEvent<HTMLCanvasElement>) {
    if (mode === 'scale') {
      const p = pos(e);
      scaleRef.current = scaleRef.current.length >= 2 ? [p] : [...scaleRef.current, p];
      redraw();
      onScalePoints(scaleRef.current.length === 2 ? [scaleRef.current[0], scaleRef.current[1]] : null);
      return;
    }
    drawing.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    paint(e);
  }

  return (
    <div>
      <div style={{ position: 'relative', width: '100%', aspectRatio: String(aspect), touchAction: 'none' }}>
        <img src={imageUrl} alt="Wound" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: 8 }} />
        <canvas
          ref={view} width={448} height={Math.round(448 / aspect)}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: 'crosshair' }}
          onPointerDown={down}
          onPointerMove={(e) => { if (drawing.current) paint(e); }}
          onPointerUp={() => { if (drawing.current) { drawing.current = false; exportMask(true); } }}
          onPointerCancel={() => { drawing.current = false; }}
        />
      </div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
        <button type="button" className={mode === 'add' ? '' : 'ghost'} onClick={() => setMode('add')}>Add to wound</button>
        <button type="button" className={mode === 'erase' ? '' : 'ghost'} onClick={() => setMode('erase')}>Erase</button>
        <button type="button" className={mode === 'scale' ? '' : 'ghost'} onClick={() => setMode('scale')}>Set scale</button>
        <label style={{ margin: 0, flex: 1, minWidth: 140 }}>Brush size
          <input type="range" min={2} max={30} value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </label>
      </div>
      <p className="mute">Red = wound outline. Paint over any wound the model missed (including toes), erase skin or background it included. For area in cm², choose Set scale and tap the two ends of the ruler or scale sticker in the photo.</p>
    </div>
  );
}

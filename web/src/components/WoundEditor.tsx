'use client';
import { useEffect, useRef, useState } from 'react';

const N = 224;   // grid the model uses
const V = 448;   // drawing resolution of the view canvas

export type Pt = { x: number; y: number }; // normalised 0..1 of the photo
type Kind = 'pen' | 'hl' | 'ring';
type Stroke = { kind: Kind; color: string; w: number; pts: Pt[] };
type Mode = 'add' | 'erase' | 'scale' | Kind;

const COLOURS: [string, string][] = [
  ['#E5322D', 'Red'], ['#F5C400', 'Yellow'], ['#1E88E5', 'Blue'], ['#2EA44F', 'Green'], ['#FFFFFF', 'White'], ['#111111', 'Black'],
];

function drawStrokes(ctx: CanvasRenderingContext2D, strokes: Stroke[], W: number, H: number, k: number) {
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const s of strokes) {
    ctx.strokeStyle = s.color;
    if (s.kind === 'ring') {
      const p = s.pts[0]; ctx.globalAlpha = 1; ctx.lineWidth = 3 * k;
      ctx.beginPath(); ctx.arc(p.x * W, p.y * H, 14 * k, 0, Math.PI * 2); ctx.stroke();
      continue;
    }
    ctx.globalAlpha = s.kind === 'hl' ? 0.35 : 1;
    ctx.lineWidth = s.w * (s.kind === 'hl' ? 4 : 1) * k;
    ctx.beginPath();
    s.pts.forEach((p, i) => (i ? ctx.lineTo(p.x * W, p.y * H) : ctx.moveTo(p.x * W, p.y * H)));
    if (s.pts.length === 1) ctx.lineTo(s.pts[0].x * W + 0.1, s.pts[0].y * H);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/** Wound outline (red wash), 2-tap scale, and optional freehand pen / highlighter / ring markers. */
export default function WoundEditor({
  imageUrl, initialMaskB64, onMaskChange, onScalePoints, onAnnotated,
}: {
  imageUrl: string;
  initialMaskB64: string | null;
  onMaskChange: (png: Blob, userEdited: boolean, cells: number) => void;
  onScalePoints: (pts: [Pt, Pt] | null) => void;
  onAnnotated: (jpg: Blob | null) => void;
}) {
  const view = useRef<HTMLCanvasElement>(null);
  const maskC = useRef<HTMLCanvasElement | null>(null);
  const scaleRef = useRef<Pt[]>([]);
  const strokes = useRef<Stroke[]>([]);
  const current = useRef<Stroke | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [mode, setMode] = useState<Mode>('add');
  const [size, setSize] = useState(8);
  const [penW, setPenW] = useState(4);
  const [colour, setColour] = useState(COLOURS[0][0]);
  const [aspect, setAspect] = useState(1);
  const [nStrokes, setNStrokes] = useState(0);
  const drawing = useRef(false);

  function getMask() {
    if (!maskC.current) { const c = document.createElement('canvas'); c.width = N; c.height = N; maskC.current = c; }
    return maskC.current;
  }

  function redraw() {
    const v = view.current; if (!v) return;
    const ctx = v.getContext('2d')!;
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, v.width, v.height);
    ctx.drawImage(getMask(), 0, 0, v.width, v.height);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = 'rgba(255,60,60,0.35)';
    ctx.fillRect(0, 0, v.width, v.height);
    ctx.globalCompositeOperation = 'source-over';
    drawStrokes(ctx, current.current ? [...strokes.current, current.current] : strokes.current, v.width, v.height, 1);
    const pts = scaleRef.current;
    if (pts.length) {
      ctx.strokeStyle = '#ffd400'; ctx.fillStyle = '#ffd400'; ctx.lineWidth = 3;
      pts.forEach((p) => { ctx.beginPath(); ctx.arc(p.x * v.width, p.y * v.height, 6, 0, Math.PI * 2); ctx.fill(); });
      if (pts.length === 2) { ctx.beginPath(); ctx.moveTo(pts[0].x * v.width, pts[0].y * v.height); ctx.lineTo(pts[1].x * v.width, pts[1].y * v.height); ctx.stroke(); }
    }
  }

  async function exportMask(edited: boolean) {
    const m = getMask().getContext('2d')!.getImageData(0, 0, N, N).data;
    let cells = 0;
    for (let i = 3; i < m.length; i += 4) if (m[i] > 127) cells++;
    const t = document.createElement('canvas'); t.width = N; t.height = N;
    const ctx = t.getContext('2d')!;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, N, N);
    ctx.drawImage(getMask(), 0, 0);
    const blob: Blob = await new Promise((res) => t.toBlob((b) => res(b!), 'image/png'));
    onMaskChange(blob, edited, cells);
  }

  // photo with only the clinician's marks on it, at the photo's own resolution
  async function exportAnnotated() {
    const im = imgRef.current;
    if (!strokes.current.length || !im || !im.naturalWidth) { onAnnotated(null); return; }
    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(im, 0, 0);
    drawStrokes(ctx, strokes.current, c.width, c.height, c.width / V);
    const blob: Blob = await new Promise((res) => c.toBlob((b) => res(b!), 'image/jpeg', 0.88));
    onAnnotated(blob);
  }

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
          d.data[i] = d.data[i + 1] = d.data[i + 2] = 255; d.data[i + 3] = on ? 255 : 0;
        }
        m.putImageData(d, 0, 0);
        redraw(); exportMask(false);
      };
      im.src = `data:image/png;base64,${initialMaskB64}`;
    } else { redraw(); exportMask(false); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialMaskB64]);

  useEffect(() => {
    strokes.current = []; setNStrokes(0); onAnnotated(null);
    const im = new Image();
    im.onload = () => { imgRef.current = im; setAspect(im.width / im.height); };
    im.src = imageUrl;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [imageUrl]);

  function pos(e: React.PointerEvent<HTMLCanvasElement>): Pt {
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
    if (mode === 'ring') {
      strokes.current.push({ kind: 'ring', color: colour, w: 3, pts: [pos(e)] });
      setNStrokes(strokes.current.length); redraw(); exportAnnotated();
      return;
    }
    drawing.current = true;
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
    if (mode === 'pen' || mode === 'hl') { current.current = { kind: mode, color: colour, w: penW, pts: [pos(e)] }; redraw(); }
    else paint(e);
  }

  function move(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawing.current) return;
    if (current.current) { current.current.pts.push(pos(e)); redraw(); } else paint(e);
  }

  function up() {
    if (!drawing.current) return;
    drawing.current = false;
    if (current.current) {
      strokes.current.push(current.current); current.current = null;
      setNStrokes(strokes.current.length); redraw(); exportAnnotated();
    } else exportMask(true);
  }

  function undo() { strokes.current.pop(); setNStrokes(strokes.current.length); redraw(); exportAnnotated(); }
  function clearMarks() { strokes.current = []; setNStrokes(0); redraw(); onAnnotated(null); }

  const maskTool = mode === 'add' || mode === 'erase';
  const markTool = mode === 'pen' || mode === 'hl' || mode === 'ring';
  const b = (m: Mode, label: string) => <button type="button" className={mode === m ? '' : 'ghost'} onClick={() => setMode(m)}>{label}</button>;

  return (
    <div>
      <div style={{ position: 'relative', width: '100%', aspectRatio: String(aspect), touchAction: 'none' }}>
        <img src={imageUrl} alt="Wound" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', borderRadius: 2 }} />
        <canvas
          ref={view} width={V} height={Math.round(V / aspect)}
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', touchAction: 'none', cursor: 'crosshair' }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drawing.current = false; current.current = null; redraw(); }}
        />
      </div>

      <p className="mute" style={{ margin: '10px 0 4px' }}><b>Wound outline</b> (the tissue is calculated inside it)</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{b('add', 'Add to wound')}{b('erase', 'Erase')}{b('scale', 'Set scale')}</div>
      {maskTool && (
        <label style={{ maxWidth: 260 }}>Brush size
          <input type="range" min={2} max={30} value={size} onChange={(e) => setSize(Number(e.target.value))} />
        </label>
      )}

      <p className="mute" style={{ margin: '14px 0 4px' }}><b>Mark on the photo</b> (optional, does not change the calculation)</p>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        {b('pen', 'Pen')}{b('hl', 'Highlighter')}{b('ring', 'Ring marker')}
        <button type="button" className="ghost" disabled={!nStrokes} onClick={undo}>Undo</button>
        <button type="button" className="ghost" disabled={!nStrokes} onClick={clearMarks}>Clear marks</button>
      </div>
      <div style={{ display: 'flex', gap: 10, marginTop: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {COLOURS.map(([c, name]) => (
          <button key={c} type="button" aria-label={name} title={name} onClick={() => setColour(c)}
            style={{ width: 32, height: 32, padding: 0, borderRadius: 99, background: c, border: colour === c ? '3px solid var(--acc)' : '1px solid #9AA29A', outlineOffset: 2 }} />
        ))}
        {markTool && mode !== 'ring' && (
          <label style={{ margin: 0, minWidth: 140 }}>Thickness
            <input type="range" min={1} max={14} value={penW} onChange={(e) => setPenW(Number(e.target.value))} />
          </label>
        )}
      </div>
      <p className="mute">Red wash = wound outline. Paint over wound the model missed (including toes) and erase skin it included. For area in cm², choose Set scale and tap both ends of the ruler in the photo. Finger, stylus or mouse all work.</p>
    </div>
  );
}

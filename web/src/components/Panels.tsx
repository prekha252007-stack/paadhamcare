import type { Changes, LbrsResult } from '@/lib/scoring';
import type { Measures } from '@/lib/types';

const f = (v: number | null | undefined, d = 1) => (v == null ? '-' : Number(v).toFixed(d));
const sgn = (v: number | null, d = 1, unit = '') => (v == null ? '-' : `${v > 0 ? '+' : ''}${v.toFixed(d)}${unit}`);
const SCORE = { '1': '+1 (decrease)', '0': '0 (stable)', '-1': '-1 (increase)' } as const;

export function BaselinePanel({ m }: { m: Measures }) {
  const rows: [string, string][] = [
    ['NLR', f(m.nlr, 2)],
    ['hsCRP (mg/L)', f(m.hscrp, 1)],
    ['HbA1c (%)', f(m.hba1c, 1)],
    ['Wound-fluid PDGF', m.pdgf == null ? 'not available' : f(m.pdgf, 1)],
    ['Saint Elian score', f(m.saint_elian, 0)],
    ['Wound area (cm²)', f(m.wound_area_cm2, 2)],
    ['Granulation / slough / eschar (%)', [m.gi_pct, m.slough_pct, m.eschar_pct].every((v) => v == null) ? '-' : `${f(m.gi_pct)} / ${f(m.slough_pct)} / ${f(m.eschar_pct)}`],
  ];
  return (
    <div className="card">
      <h2>Baseline</h2>
      <table><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td><b>{v}</b></td></tr>)}</tbody></table>
      <p className="mute">Continuous values only. No cut-offs or categories are applied at baseline (protocol 21.1).</p>
    </div>
  );
}

export function FollowUpPanel({ lb, ch, tp }: { lb: LbrsResult; ch: Changes; tp: 6 | 12 }) {
  return (
    <div className="card">
      <h2>Week {tp}: change from baseline</h2>

      <h2 style={{ fontSize: 15, marginTop: 12 }}>Longitudinal Biomarker Response Score (exploratory)</h2>
      <table>
        <thead><tr><th>Marker</th><th>Baseline</th><th>Week {tp}</th><th>% change</th><th>LBRS</th></tr></thead>
        <tbody>
          {lb.markers.map((m) => (
            <tr key={m.key}>
              <td>{m.label}</td><td>{f(m.base, 2)}</td><td>{f(m.cur, 2)}</td>
              <td>{sgn(m.pctChange, 1, '%')}</td>
              <td>{m.score == null ? <span className="mute">n/a ({m.reason})</span> : SCORE[String(m.score) as keyof typeof SCORE]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Composite LBRS: <b>{lb.total == null ? 'unavailable' : `${lb.total > 0 ? '+' : ''}${lb.total}`}</b>{' '}
        <span className="mute">(range {lb.range[0]} to +{lb.range[1]})</span>
        {lb.band && <> · <b>{lb.band}</b></>}
      </p>
      {lb.note && <p className="mute">{lb.note}</p>}

      <h2 style={{ fontSize: 15, marginTop: 12 }}>Wound-fluid PDGF (analysed separately, no direction score)</h2>
      <p>Change: {sgn(ch.pdgfAbs, 1)} ({sgn(ch.pdgfPct, 1, '%')})</p>

      <h2 style={{ fontSize: 15, marginTop: 12 }}>Wound measures</h2>
      <table><tbody>
        <tr><td>Wound area</td><td>{sgn(ch.areaAbs, 2, ' cm²')} ({sgn(ch.areaPct, 1, '%')})</td></tr>
        <tr><td>Saint Elian score</td><td>{sgn(ch.saintElianDelta, 0)}</td></tr>
        <tr><td>Granulation (percentage points)</td><td>{sgn(ch.giDelta)}</td></tr>
        <tr><td>Slough (percentage points)</td><td>{sgn(ch.sloughDelta)}</td></tr>
        <tr><td>Eschar (percentage points)</td><td>{sgn(ch.escharDelta)}</td></tr>
      </tbody></table>

      <p className="mute">
        Exploratory research measures only (rules {lb.configVersion}). Not a validated clinical score, and not used to direct treatment or amputation decisions (protocol 21.6).
      </p>
    </div>
  );
}

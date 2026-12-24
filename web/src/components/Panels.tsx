import type { BaselineProfile, FollowUpResult } from '@/lib/scoring';

const T = { improving: '↓ better', stable: '→ stable', worsening: '↑ worse' } as const;

export function BaselinePanel({ p }: { p: BaselineProfile }) {
  const rows: [string, string][] = [
    ['Inflammation (CXCL8/CXCL10)', p.inflammation],
    ['Glycation (GA%)', p.glycation],
    ['Wound severity (Saint Elian)', p.gradeLabel],
    ['Granulation index', p.gi],
    ['Angiogenesis', p.angiogenesis],
  ];
  return (
    <div className="card">
      <h2>Baseline biological profile</h2>
      <table><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td><b>{v}</b></td></tr>)}</tbody></table>
      {p.gaDisclaimer && <p className="mute">{p.gaDisclaimer}</p>}
      <p className="mute">No composite score at baseline. Trends are assessed from Week 6.</p>
    </div>
  );
}

export function FollowUpPanel({ r, tp }: { r: FollowUpResult; tp: 6 | 12 }) {
  const rows: [string, string, number | null][] = [
    ['CXCL8/CXCL10 ratio', r.trends.ratio, r.points.ratio],
    ['VEGF', r.trends.vegf, r.points.vegf],
    ['GA%', r.trends.ga, r.points.ga],
    ['Saint Elian', r.trends.saintElian, r.points.saintElian],
    ['Granulation (not scored)', r.trends.gi ?? 'n/a', null],
  ];
  return (
    <div className="card">
      <h2>Week {tp} {tp === 6 ? '(provisional)' : '(definitive)'}</h2>
      <table><tbody>
        {rows.map(([k, t, pts]) => (
          <tr key={k}><td>{k}</td><td className={t}>{(T as any)[t] ?? t}</td><td>{pts ?? ''}</td></tr>
        ))}
      </tbody></table>
      <p>
        Composite risk score <b>{r.composite}/8</b> (0 = all improving, 8 = all worsening) ·{' '}
        <b className={r.risk}>{r.risk} risk</b> · <b>{r.responseClass}</b>
      </p>
      {r.axes.length > 0 && <p>Dominant axis: <b>{r.axes.join(', ')}</b></p>}
      {r.flags.map((f) => <p key={f} className="err">{f}</p>)}
      <p>{r.nextStep}</p>
      <p className="mute">Rules version {r.configVersion} (draft thresholds, pending validation). Decision support only; clinician judgement prevails.</p>
    </div>
  );
}

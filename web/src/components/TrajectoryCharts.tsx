'use client';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer } from 'recharts';

type Row = { label: string; ratio: number; vegf: number; ga_pct: number; saint_elian: number; gi_pct: number | null };

const SERIES: [keyof Row, string, string][] = [
  ['ratio', 'CXCL8/CXCL10 ratio', '#f85149'],
  ['vegf', 'VEGF (pg/mL)', '#3fb950'],
  ['ga_pct', 'GA %', '#d29922'],
  ['saint_elian', 'Saint Elian', '#a371f7'],
  ['gi_pct', 'Granulation %', '#2f81f7'],
];

export default function TrajectoryCharts({ rows }: { rows: Row[] }) {
  if (rows.length < 2) return <p className="mute">Trajectory appears after a second timepoint is saved.</p>;
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))' }}>
      {SERIES.map(([k, title, colour]) => (
        <div className="card" key={k}>
          <h2>{title}</h2>
          <div style={{ height: 180 }}>
            <ResponsiveContainer>
              <LineChart data={rows}>
                <CartesianGrid stroke="#30363d" />
                <XAxis dataKey="label" stroke="#8b949e" />
                <YAxis stroke="#8b949e" domain={['auto', 'auto']} />
                <Tooltip contentStyle={{ background: '#161b22', border: '1px solid #30363d' }} />
                <Line type="monotone" dataKey={k} stroke={colour} strokeWidth={2} dot connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      ))}
    </div>
  );
}

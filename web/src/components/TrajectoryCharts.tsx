'use client';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend } from 'recharts';

export type TrajRow = {
  label: string;
  nlr: number | null; hscrp: number | null; hba1c: number | null; pdgf: number | null;
  saint_elian: number | null; area: number | null;
  gi: number | null; slough: number | null; eschar: number | null;
};

const SINGLE: [keyof TrajRow, string, string][] = [
  ['nlr', 'NLR', '#f85149'],
  ['hscrp', 'hsCRP (mg/L)', '#d29922'],
  ['hba1c', 'HbA1c (%)', '#a371f7'],
  ['pdgf', 'Wound-fluid PDGF', '#3fb950'],
  ['saint_elian', 'Saint Elian score', '#2f81f7'],
  ['area', 'Wound area (cm²)', '#ff7b72'],
];

const axis = { stroke: '#8b949e' };
const tip = { contentStyle: { background: '#161b22', border: '1px solid #30363d' } };

export default function TrajectoryCharts({ rows }: { rows: TrajRow[] }) {
  if (rows.length < 2) return <p className="mute">Trajectory appears after a second timepoint is saved.</p>;
  return (
    <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))' }}>
      {SINGLE.map(([k, title, colour]) => (
        <div className="card" key={k}>
          <h2>{title}</h2>
          <div style={{ height: 180 }}>
            <ResponsiveContainer>
              <LineChart data={rows}>
                <CartesianGrid stroke="#30363d" />
                <XAxis dataKey="label" {...axis} />
                <YAxis {...axis} domain={['auto', 'auto']} />
                <Tooltip {...tip} />
                <Line type="monotone" dataKey={k} stroke={colour} strokeWidth={2} dot connectNulls />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      ))}
      <div className="card" style={{ gridColumn: '1 / -1' }}>
        <h2>Wound tissue composition (%)</h2>
        <div style={{ height: 220 }}>
          <ResponsiveContainer>
            <LineChart data={rows}>
              <CartesianGrid stroke="#30363d" />
              <XAxis dataKey="label" {...axis} />
              <YAxis {...axis} domain={[0, 100]} />
              <Tooltip {...tip} />
              <Legend />
              <Line type="monotone" name="Granulation" dataKey="gi" stroke="#3fb950" strokeWidth={2} dot connectNulls />
              <Line type="monotone" name="Slough" dataKey="slough" stroke="#d29922" strokeWidth={2} dot connectNulls />
              <Line type="monotone" name="Eschar" dataKey="eschar" stroke="#8b949e" strokeWidth={2} dot connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

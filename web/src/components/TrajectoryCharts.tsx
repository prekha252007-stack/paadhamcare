'use client';
import { LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend } from 'recharts';

export type TrajRow = {
  label: string;
  nlr: number | null; hscrp: number | null; hba1c: number | null; pdgf: number | null;
  saint_elian: number | null; area: number | null;
  gi: number | null; slough: number | null; eschar: number | null;
};

const SINGLE: [keyof TrajRow, string, string][] = [
  ['nlr', 'NLR', '#A33A4A'],
  ['hscrp', 'hsCRP (mg/L)', '#A8741A'],
  ['hba1c', 'HbA1c (%)', '#6B4FA0'],
  ['pdgf', 'Wound-fluid PDGF', '#1E7F74'],
  ['saint_elian', 'Saint Elian score', '#2B4C9B'],
  ['area', 'Wound area (cm²)', '#3D5A6C'],
];

const axis = { stroke: '#5F6B72' };
const tip = { contentStyle: { background: '#FDFDFB', border: '1px solid #D8DCD5', color: '#16222B' } };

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
                <CartesianGrid stroke="#E3E6E0" />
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
              <CartesianGrid stroke="#E3E6E0" />
              <XAxis dataKey="label" {...axis} />
              <YAxis {...axis} domain={[0, 100]} />
              <Tooltip {...tip} />
              <Legend />
              <Line type="monotone" name="Granulation" dataKey="gi" stroke="#3E8E5A" strokeWidth={2} dot connectNulls />
              <Line type="monotone" name="Slough" dataKey="slough" stroke="#C9A227" strokeWidth={2} dot connectNulls />
              <Line type="monotone" name="Eschar" dataKey="eschar" stroke="#4A4F52" strokeWidth={2} dot connectNulls />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

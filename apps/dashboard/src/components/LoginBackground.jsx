import React from 'react';

// Two motifs layered together: a repeating tile of furniture silhouettes (the retail
// business itself) and a knowledge-graph overlay of scattered red "failure" nodes
// converging through connections into green "learned" nodes (the platform's job —
// turning complaints/failures into resolved, reusable learning). Pure inline SVG, no
// external image asset, so it renders identically offline and in both themes.
const FURNITURE_GLYPHS = [
  // armchair
  'M6 20v10 M26 20v10 M6 20h20 M4 20v-6a4 4 0 0 1 4-4h16a4 4 0 0 1 4 4v6 M4 26h2v4H4z M26 26h2v4h-2z',
  // sofa
  'M4 24v6 M28 24v6 M2 24h28 M6 24v-6a3 3 0 0 1 3-3h14a3 3 0 0 1 3 3v6 M2 18h4v6H2z M26 18h4v6h-4z',
  // table lamp
  'M16 2l6 10H10z M16 12v14 M10 30h12',
  // dining table
  'M2 10h28 M4 10v18 M28 10v18 M2 26h28',
];

const GRAPH_NODES = [
  { x: 8, y: 14, r: 3.4, tone: 'bad' },
  { x: 20, y: 8, r: 2.6, tone: 'bad' },
  { x: 14, y: 26, r: 2.6, tone: 'bad' },
  { x: 34, y: 20, r: 3.2, tone: 'mid' },
  { x: 30, y: 40, r: 2.6, tone: 'mid' },
  { x: 50, y: 12, r: 3.6, tone: 'good' },
  { x: 58, y: 30, r: 2.8, tone: 'good' },
  { x: 46, y: 46, r: 3.2, tone: 'good' },
  { x: 70, y: 22, r: 2.6, tone: 'good' },
  { x: 76, y: 42, r: 3.4, tone: 'good' },
  { x: 88, y: 16, r: 2.6, tone: 'mid' },
  { x: 92, y: 38, r: 2.8, tone: 'bad' },
];
const GRAPH_EDGES = [
  [0, 3], [1, 3], [2, 4], [3, 5], [4, 5], [3, 6], [5, 6], [6, 7], [5, 8], [8, 9], [6, 9], [8, 10], [9, 11], [10, 9],
];
const TONE_COLOR = { bad: '#e0655f', mid: '#f4c76b', good: '#5fbf8a' };

export default function LoginBackground() {
  return (
    <div style={{ position: 'fixed', inset: 0, overflow: 'hidden', zIndex: 0, pointerEvents: 'none' }}>
      <svg width="100%" height="100%" style={{ position: 'absolute', inset: 0, opacity: 0.07 }}>
        <defs>
          <pattern id="furniturePattern" width="140" height="140" patternUnits="userSpaceOnUse">
            {FURNITURE_GLYPHS.map((d, i) => (
              <path
                key={i}
                d={d}
                transform={`translate(${(i % 2) * 70 + 6} ${Math.floor(i / 2) * 70 + 6}) scale(1.1)`}
                fill="none"
                stroke="var(--text-primary)"
                strokeWidth="1.4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            ))}
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#furniturePattern)" />
      </svg>

      <svg viewBox="0 0 100 56" preserveAspectRatio="xMidYMid slice" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.5 }}>
        {GRAPH_EDGES.map(([a, b], i) => {
          const n1 = GRAPH_NODES[a]; const n2 = GRAPH_NODES[b];
          return <line key={i} x1={n1.x} y1={n1.y} x2={n2.x} y2={n2.y} stroke="var(--border-strong)" strokeWidth="0.25" />;
        })}
        {GRAPH_NODES.map((n, i) => (
          <circle key={i} cx={n.x} cy={n.y} r={n.r * 0.28} fill={TONE_COLOR[n.tone]} opacity="0.8" />
        ))}
      </svg>
    </div>
  );
}

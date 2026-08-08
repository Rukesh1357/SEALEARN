import React from 'react';

export default function TimeRangePicker({ range, onRangeChange, from, to, onFromChange, onToChange }) {
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
      <div className="range-toggle">
        {['monthly', 'quarterly', 'custom'].map((r) => (
          <button key={r} className={range === r ? 'active' : ''} onClick={() => onRangeChange(r)}>
            {r[0].toUpperCase() + r.slice(1)}
          </button>
        ))}
      </div>
      {range === 'custom' && (
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="date" className="input" style={{ width: 140 }} value={from || ''} onChange={(e) => onFromChange(e.target.value)} />
          <span className="text-muted text-sm">to</span>
          <input type="date" className="input" style={{ width: 140 }} value={to || ''} onChange={(e) => onToChange(e.target.value)} />
        </div>
      )}
    </div>
  );
}

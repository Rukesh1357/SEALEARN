import React, { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

export default function SearchBar({ onOpenIncident, onOpenNode }) {
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [focused, setFocused] = useState(false);
  const wrapRef = useRef(null);

  useEffect(() => {
    if (!q.trim()) { setResults(null); return; }
    const t = setTimeout(() => {
      api.search(q).then(setResults).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  useEffect(() => {
    function onClickOutside(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setFocused(false);
    }
    document.addEventListener('mousedown', onClickOutside);
    return () => document.removeEventListener('mousedown', onClickOutside);
  }, []);

  const show = focused && results && (results.incidents.length > 0 || results.nodes.length > 0);

  return (
    <div className="search-wrap" ref={wrapRef} style={{ flex: 1, maxWidth: 520 }}>
      <div className="search-bar">
        <span>🔎</span>
        <input
          placeholder="Search incidents, patterns, brands, SOPs…"
          value={q}
          onFocus={() => setFocused(true)}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>
      {show && (
        <div className="search-results">
          {results.incidents.length > 0 && (
            <div>
              <div className="group-label">Incidents</div>
              {results.incidents.map((r) => (
                <div key={r.id} className="search-result-row" onClick={() => { onOpenIncident(r.id); setFocused(false); setQ(''); }}>
                  {r.title}
                  <div className="sub">{r.channel} · {r.brand || 'N/A'} · {r.status}</div>
                </div>
              ))}
            </div>
          )}
          {results.nodes.length > 0 && (
            <div>
              <div className="group-label">Learning Ledger Patterns</div>
              {results.nodes.map((n) => (
                <div key={n.id} className="search-result-row" onClick={() => { onOpenNode?.(n.id); setFocused(false); setQ(''); }}>
                  {n.title}
                  <div className="sub">Recurrence {n.recurrence_count}× · {n.risk_level} risk</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

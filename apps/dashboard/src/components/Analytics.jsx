import React, { useEffect, useState, useCallback } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LineChart, Line, Cell } from 'recharts';
import { api } from '../api.js';
import { formatMoney } from './shared.jsx';
import TimeRangePicker from './TimeRangePicker.jsx';

const chartTooltipStyle = { background: 'var(--surface-3)', border: '1px solid var(--border-strong)', borderRadius: 8, fontSize: 12 };
const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)', 'var(--series-7)', 'var(--series-8)'];

export default function Analytics({ refreshKey, onNavigate }) {
  const [channelBreakdown, setChannelBreakdown] = useState([]);
  const [severity, setSeverity] = useState([]);
  const [topLocations, setTopLocations] = useState([]);
  const [range, setRange] = useState('monthly');
  const [growth, setGrowth] = useState([]);

  const load = useCallback(async () => {
    const [cb, sv, tl, lg] = await Promise.all([
      api.channelBreakdown(),
      api.severityBreakdown(),
      api.topLocations(),
      api.learningGrowth({ range }),
    ]);
    setChannelBreakdown(cb.items);
    setSeverity(sv.items);
    setTopLocations(tl.items);
    setGrowth(lg.items);
  }, [range]);

  useEffect(() => { load().catch(console.error); }, [load, refreshKey]);

  const severityPivot = ['low', 'medium', 'high', 'critical'].map((sev) => ({
    severity: sev,
    customer_complaint: severity.find((s) => s.severity === sev && s.category === 'customer_complaint')?.c || 0,
    internal_failure: severity.find((s) => s.severity === sev && s.category === 'internal_failure')?.c || 0,
  }));

  return (
    <div>
      <div className="grid grid-2" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Volume by Channel</div>
              <div className="card-subtitle">Which input channels generate the most signal</div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={channelBreakdown} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid stroke="var(--gridline)" horizontal={false} />
              <XAxis type="number" stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={{ stroke: 'var(--baseline)' }} />
              <YAxis type="category" dataKey="channel" stroke="var(--muted)" fontSize={11} width={120} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Bar dataKey="c" name="Incidents" radius={[0, 4, 4, 0]} cursor="pointer"
                onClick={(entry) => onNavigate?.({ tab: 'incoming', channel: entry.channel, category: entry.category })}>
                {channelBreakdown.map((entry, i) => (
                  <Cell key={i} fill={entry.category === 'customer_complaint' ? 'var(--series-1)' : 'var(--series-7)'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
          <div className="legend-row">
            <span><span className="legend-swatch" style={{ background: 'var(--series-1)' }} />Customer Complaints</span>
            <span><span className="legend-swatch" style={{ background: 'var(--series-7)' }} />Internal Service Failures</span>
          </div>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Severity Distribution</div>
              <div className="card-subtitle">By category</div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={320}>
            <BarChart data={severityPivot} margin={{ left: 4, right: 12 }}>
              <CartesianGrid stroke="var(--gridline)" vertical={false} />
              <XAxis dataKey="severity" stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={{ stroke: 'var(--baseline)' }} />
              <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Bar dataKey="customer_complaint" name="Customer Complaints" stackId="a" fill="var(--series-1)" radius={[0, 0, 0, 0]} />
              <Bar dataKey="internal_failure" name="Internal Failures" stackId="a" fill="var(--series-7)" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-2" style={{ marginBottom: 16 }}>
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Top Showroom / DC Locations by Volume</div>
              <div className="card-subtitle">Business impact shown per location</div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={topLocations} margin={{ left: 4, right: 12 }}>
              <CartesianGrid stroke="var(--gridline)" vertical={false} />
              <XAxis dataKey="city" stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={{ stroke: 'var(--baseline)' }} />
              <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={chartTooltipStyle} formatter={(v, n) => [n === 'impact' ? formatMoney(v) : v, n === 'impact' ? 'Business impact' : 'Incidents']} />
              <Bar dataKey="c" name="Incidents" fill="var(--series-4)" radius={[4, 4, 0, 0]} cursor="pointer"
                onClick={(entry) => onNavigate?.({ tab: 'incoming' })} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Learning Ledger Growth</div>
              <div className="card-subtitle">Cumulative patterns learned over time</div>
            </div>
            <TimeRangePicker range={range} onRangeChange={setRange} />
          </div>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={growth} margin={{ left: 4, right: 12 }}>
              <CartesianGrid stroke="var(--gridline)" vertical={false} />
              <XAxis dataKey="period" stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={{ stroke: 'var(--baseline)' }} />
              <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Line type="monotone" dataKey="totalNodes" name="Total learned patterns" stroke="var(--series-3)" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}

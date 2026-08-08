import React, { useEffect, useState, useCallback } from 'react';
import { AreaChart, Area, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from 'recharts';
import { api } from '../api.js';
import { formatMoney, formatPct } from './shared.jsx';
import TimeRangePicker from './TimeRangePicker.jsx';

function Kpi({ label, value, sub, icon, color, onClick }) {
  return (
    <div className={`card kpi-tile${onClick ? ' clickable-tile' : ''}`} onClick={onClick} role={onClick ? 'button' : undefined} tabIndex={onClick ? 0 : undefined}>
      <div className="kpi-icon" style={{ background: `${color}22`, color }}>{icon}</div>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {sub && <div className="kpi-delta">{sub}</div>}
    </div>
  );
}

const chartTooltipStyle = { background: 'var(--surface-3)', border: '1px solid var(--border-strong)', borderRadius: 8, fontSize: 12 };

function formatHours(h) {
  if (h === null || h === undefined) return '—';
  if (h >= 24) return `${(h / 24).toFixed(1)}d`;
  return `${h.toFixed(1)}h`;
}

export default function Overview({ refreshKey, onOpenIncident, onNavigate }) {
  const [overview, setOverview] = useState(null);
  const [bizMetrics, setBizMetrics] = useState(null);
  const [range, setRange] = useState('monthly');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [bizValue, setBizValue] = useState([]);
  const [automation, setAutomation] = useState([]);
  const [statusBreakdown, setStatusBreakdown] = useState([]);

  const load = useCallback(async () => {
    const params = range === 'custom' ? { range: 'daily', from, to } : { range };
    const [ov, bm, bv, ar, sb] = await Promise.all([
      api.overview(),
      api.businessMetrics(),
      api.businessValue(params),
      api.automationRate(params),
      api.statusBreakdown(),
    ]);
    setOverview(ov);
    setBizMetrics(bm);
    setBizValue(bv.items);
    setAutomation(ar.items);
    setStatusBreakdown(sb.items);
  }, [range, from, to]);

  useEffect(() => { load().catch(console.error); }, [load, refreshKey]);

  const pieColors = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)', 'var(--series-4)', 'var(--series-5)', 'var(--series-6)', 'var(--series-7)', 'var(--series-8)'];

  return (
    <div>
      <div className="card" style={{ marginBottom: 16, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, padding: '14px 20px' }}>
        <div>
          <span className="sealearn-title" style={{ fontSize: 16 }}>SEALEARN</span>
          <span className="sealearn-sub" style={{ marginLeft: 8 }}>service evidence &amp; analysis · learning for enterprise assurance, recovery &amp; non-recurrence</span>
        </div>
        <a className="btn btn-sm" href="http://localhost:5175" target="_blank" rel="noreferrer">Open Reliability &amp; Governance ↗</a>
      </div>

      <div className="grid grid-kpi" style={{ marginBottom: 16 }}>
        <Kpi label="Total Incidents Tracked" value={overview?.totalIncidents?.toLocaleString() ?? '—'} icon="📋" color="var(--series-1)"
          onClick={() => onNavigate?.({ tab: 'incoming' })} />
        <Kpi label="Auto-Resolution Rate" value={formatPct(overview?.autoResolutionRate)} sub={`of ${overview?.knownIssuesTotal ?? 0} known issues seen`} icon="🤖" color="var(--series-3)"
          onClick={() => onNavigate?.({ tab: 'incoming', status: 'resolved' })} />
        <Kpi label="Business Value Protected" value={formatMoney(overview?.businessValueProtected)} icon="💰" color="var(--series-4)"
          onClick={() => onNavigate?.({ tab: 'analytics' })} />
        <Kpi label="Active Learning Nodes" value={overview?.activeLearningNodes?.toLocaleString() ?? '—'} icon="🧠" color="var(--series-7)"
          onClick={() => onNavigate?.({ tab: 'ledger' })} />
        <Kpi label="Pending Human Review" value={overview?.pendingHumanReview?.toLocaleString() ?? '—'} icon="🧑‍💻" color="var(--series-2)"
          onClick={() => onNavigate?.({ tab: 'incoming', status: 'awaiting_human,awaiting_approval' })} />
        <Kpi label="Avg Resolution Time" value={overview ? formatHours(overview.avgResolutionMinutes / 60) : '—'} icon="⏱" color="var(--series-5)"
          onClick={() => onNavigate?.({ tab: 'analytics' })} />
      </div>

      {overview?.knownIssuesRequiringHuman > 0 && (
        <div
          className="card clickable-tile"
          style={{ marginBottom: 16, padding: '12px 18px', borderColor: 'var(--status-warning)', display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }}
          onClick={() => onNavigate?.({ tab: 'incoming', status: 'awaiting_approval' })}
          role="button" tabIndex={0}
        >
          <span style={{ fontSize: 20 }}>⚠️</span>
          <div>
            <div style={{ fontWeight: 700, color: 'var(--status-warning)' }}>
              {overview.knownIssuesRequiringHuman} known issue{overview.knownIssuesRequiringHuman === 1 ? '' : 's'} the AI could NOT auto-resolve
            </div>
            <div className="text-muted text-sm">A fix is documented in the learning ledger, but these require human sign-off (high risk / approval-required) before action — click to review.</div>
          </div>
        </div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div>
            <div className="card-title">Business Impact Metrics</div>
            <div className="card-subtitle">Retail service-operations KPIs, computed across the full operating history</div>
          </div>
        </div>
        <div className="grid grid-kpi">
          <div className="kpi-tile">
            <div className="kpi-label">MTTR</div>
            <div className="kpi-value">{bizMetrics ? formatHours(bizMetrics.mttrHours) : '—'}</div>
            <div className="text-muted text-sm">Mean time to resolution</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">CSAT</div>
            <div className="kpi-value">{bizMetrics ? `${bizMetrics.csatScore.toFixed(1)}%` : '—'}</div>
            <div className="text-muted text-sm">Customer satisfaction score</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Churn Risk Rate</div>
            <div className="kpi-value">{bizMetrics ? formatPct(bizMetrics.churnRate) : '—'}</div>
            <div className="text-muted text-sm">Severe complaints, not auto-resolved</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">Repeat Ticket Rate</div>
            <div className="kpi-value">{bizMetrics ? formatPct(bizMetrics.repeatTicketRate) : '—'}</div>
            <div className="text-muted text-sm">Matches a known recurring pattern</div>
          </div>
          <div className="kpi-tile">
            <div className="kpi-label">First Contact Resolution</div>
            <div className="kpi-value">{bizMetrics ? formatPct(bizMetrics.firstContactResolutionRate) : '—'}</div>
            <div className="text-muted text-sm">Resolved by AI, no human touch</div>
          </div>
        </div>
      </div>

      <div className="card" style={{ marginBottom: 16 }}>
        <div className="card-header">
          <div>
            <div className="card-title">Business Value Protected Over Time</div>
            <div className="card-subtitle">Cumulative value recovered / risk avoided from resolved failures & complaints</div>
          </div>
          <TimeRangePicker range={range} onRangeChange={setRange} from={from} to={to} onFromChange={setFrom} onToChange={setTo} />
        </div>
        <ResponsiveContainer width="100%" height={260}>
          <AreaChart data={bizValue} margin={{ left: 4, right: 12, top: 8 }}>
            <defs>
              <linearGradient id="bizGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--series-1)" stopOpacity={0.4} />
                <stop offset="100%" stopColor="var(--series-1)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--gridline)" vertical={false} />
            <XAxis dataKey="period" stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={{ stroke: 'var(--baseline)' }} />
            <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => formatMoney(v)} />
            <Tooltip contentStyle={chartTooltipStyle} formatter={(v, n) => [n === 'value' ? formatMoney(v) : v, n === 'value' ? 'Business value' : 'Incidents resolved']} />
            <Area type="monotone" dataKey="value" stroke="var(--series-1)" strokeWidth={2} fill="url(#bizGrad)" />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-2">
        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Automation vs Human Resolution</div>
              <div className="card-subtitle">AI auto-resolution grows as the learning ledger matures</div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={230}>
            <LineChart data={automation} margin={{ left: 4, right: 12, top: 8 }}>
              <CartesianGrid stroke="var(--gridline)" vertical={false} />
              <XAxis dataKey="period" stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={{ stroke: 'var(--baseline)' }} />
              <YAxis stroke="var(--muted)" fontSize={11} tickLine={false} axisLine={false} />
              <Tooltip contentStyle={chartTooltipStyle} />
              <Legend wrapperStyle={{ fontSize: 12 }} />
              <Line type="monotone" dataKey="autoResolved" name="AI auto-resolved" stroke="var(--series-3)" strokeWidth={2} dot={false} />
              <Line type="monotone" dataKey="humanResolved" name="Human resolved" stroke="var(--series-2)" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="card">
          <div className="card-header">
            <div>
              <div className="card-title">Failure Status Breakdown</div>
              <div className="card-subtitle">Live pipeline distribution across all incoming failures & complaints</div>
            </div>
          </div>
          <ResponsiveContainer width="100%" height={230}>
            <PieChart>
              <Pie data={statusBreakdown} dataKey="c" nameKey="status" innerRadius={55} outerRadius={85} paddingAngle={2}
                onClick={(entry) => onNavigate?.({ tab: 'incoming', status: entry.status })} cursor="pointer">
                {statusBreakdown.map((entry, i) => <Cell key={entry.status} fill={pieColors[i % pieColors.length]} stroke="var(--surface-1)" strokeWidth={2} />)}
              </Pie>
              <Tooltip contentStyle={chartTooltipStyle} />
            </PieChart>
          </ResponsiveContainer>
          <div className="legend-row">
            {statusBreakdown.map((s, i) => (
              <span key={s.status} className="clickable-legend" onClick={() => onNavigate?.({ tab: 'incoming', status: s.status })}>
                <span className="legend-swatch" style={{ background: pieColors[i % pieColors.length] }} />{s.status.replace(/_/g, ' ')} ({s.c})</span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

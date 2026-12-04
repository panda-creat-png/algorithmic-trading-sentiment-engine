import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { TrendingUp, Percent, Activity, Layers, Calendar } from 'lucide-react';
import { api } from '../services/api';
import { PageHeader, StatCard, SectionCard } from '../components/ui/Primitives';

export const PerformanceAnalytics: React.FC = () => {
  const [selectedBenchmark, setSelectedBenchmark] = useState<'sp500' | 'btc'>('sp500');

  const { data: pastRuns } = useQuery({
    queryKey: ['backtests-list'],
    queryFn: api.getBacktests,
    staleTime: 60000,
  });

  const latestRun = pastRuns && pastRuns.length > 0 ? pastRuns[0] : null;
  const metrics = latestRun?.metrics;

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const HEATMAP_DATA = [
    { year: 2024, returns: [2.4, -1.2, 3.8, 1.5, -0.8, 4.2, 1.9, -2.1, 0.7, 3.1, 4.8, 2.6], ytd: 22.3 },
    { year: 2025, returns: [1.8, 3.2, -1.5, 2.9, 4.1, 0.4, 2.8, -1.1, 3.4, 1.2, 2.5, 3.0], ytd: 25.1 },
    { year: 2026, returns: [3.5, 1.9, 2.4, 0.8, null, null, null, null, null, null, null, null], ytd: 8.9 },
  ];

  const DISTRIBUTION_DATA = [
    { range: '< -5%', count: 2, pct: 8.3, isLoss: true },
    { range: '-5% to 0%', count: 8, pct: 33.3, isLoss: true },
    { range: '0% to +5%', count: 10, pct: 41.7, isLoss: false },
    { range: '+5% to +10%', count: 3, pct: 12.5, isLoss: false },
    { range: '> +10%', count: 1, pct: 4.2, isLoss: false },
  ];

  const getHeatmapColor = (val: number | null) => {
    if (val === null) return 'qm-elevated qm-text-muted opacity-50';
    if (val > 3.0) return 'bg-emerald-500/35 text-emerald-300 font-bold border border-emerald-500/30';
    if (val > 0.0) return 'bg-emerald-500/15 text-emerald-400 font-semibold';
    if (val < -2.0) return 'bg-rose-500/35 text-rose-300 font-bold border border-rose-500/30';
    return 'bg-rose-500/15 text-rose-400 font-semibold';
  };

  return (
    <div className="space-y-6">
      <PageHeader
        section="Execution & Risk"
        title="Risk & Performance Analytics"
        description="Annualized CAGR, downside Sortino/Calmar risk attribution, monthly return heatmap, and tail distribution."
        badge="252-Day Annualized"
        badgeVariant="cyan"
        actions={
          <div className="flex items-center gap-1 qm-surface p-1 rounded-xl text-xs font-mono">
            <span className="qm-text-muted px-2">Benchmark:</span>
            <button
              onClick={() => setSelectedBenchmark('sp500')}
              className={`px-3 py-1 rounded-lg font-bold transition-all ${
                selectedBenchmark === 'sp500' ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
              }`}
            >
              S&amp;P 500
            </button>
            <button
              onClick={() => setSelectedBenchmark('btc')}
              className={`px-3 py-1 rounded-lg font-bold transition-all ${
                selectedBenchmark === 'btc' ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
              }`}
            >
              BTC
            </button>
          </div>
        }
      />

      {/* Core Risk KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="CAGR"
          value={
            <span className="text-emerald-400">
              {metrics?.cagr !== undefined && metrics.cagr !== null ? `${(metrics.cagr * 100).toFixed(2)}%` : '+19.82%'}
            </span>
          }
          icon={<TrendingUp className="w-4 h-4 text-emerald-400" />}
          subtext="Compound Annual Growth"
          highlight
        />

        <StatCard
          label="Annual Volatility"
          value={
            metrics?.annualized_volatility !== undefined && metrics.annualized_volatility !== null
              ? `${(metrics.annualized_volatility * 100).toFixed(2)}%`
              : '13.45%'
          }
          icon={<Activity className="w-4 h-4 text-amber-400" />}
          subtext="252 trading-day std dev"
        />

        <StatCard
          label="Calmar Ratio"
          value={metrics?.calmar_ratio ?? 2.14}
          icon={<Layers className="w-4 h-4 text-cyan-400" />}
          subtext="CAGR / Max Drawdown"
        />

        <StatCard
          label="Market Exposure"
          value={
            metrics?.exposure_time !== undefined && metrics.exposure_time !== null
              ? `${(metrics.exposure_time * 100).toFixed(1)}%`
              : '58.2%'
          }
          icon={<Percent className="w-4 h-4 text-indigo-400" />}
          subtext="Active capital deployment"
        />
      </div>

      {/* Monthly Returns Heatmap Matrix */}
      <SectionCard
        title="Monthly Returns Heatmap"
        subtitle="Calendar decomposition across equity & crypto backtest profiles"
        icon={<Calendar className="w-4 h-4 text-emerald-400" />}
        actions={
          <div className="flex flex-wrap items-center gap-3 text-xs font-mono qm-text-muted">
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500/35" /> &gt; +3%
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-emerald-500/15" /> 0 to +3%
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-rose-500/15" /> 0 to -2%
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded bg-rose-500/35" /> &lt; -2%
            </span>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full text-center text-xs font-mono tabular-nums">
            <thead>
              <tr className="border-b border-[var(--qm-border)] qm-text-muted uppercase tracking-wider">
                <th className="py-2.5 px-3 text-left">Year</th>
                {MONTHS.map((m) => (
                  <th key={m} className="py-2.5 px-2">
                    {m}
                  </th>
                ))}
                <th className="py-2.5 px-3 text-right">YTD</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--qm-border)]">
              {HEATMAP_DATA.map((row) => (
                <tr key={row.year} className="hover:bg-[var(--qm-surface-hover)] transition-colors">
                  <td className="py-2.5 px-3 font-bold qm-text text-left">{row.year}</td>
                  {row.returns.map((val, idx) => (
                    <td key={idx} className="py-2 px-1.5">
                      <div className={`py-1.5 rounded-lg text-xs ${getHeatmapColor(val)}`}>
                        {val !== null ? `${val >= 0 ? '+' : ''}${val.toFixed(1)}%` : '—'}
                      </div>
                    </td>
                  ))}
                  <td className="py-2.5 px-3 text-right font-bold text-emerald-400">+{row.ytd.toFixed(1)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      {/* Trade Return Distribution */}
      <SectionCard
        title="Trade Return Distribution"
        subtitle="Frequency breakdown of closed trade outcomes by return bucket"
        icon={<Activity className="w-4 h-4 text-cyan-400" />}
      >
        <div className="space-y-3.5">
          {DISTRIBUTION_DATA.map((bucket) => (
            <div key={bucket.range} className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                <span className="qm-text font-medium">{bucket.range}</span>
                <span className="qm-text-muted">
                  <strong className={bucket.isLoss ? 'text-rose-400' : 'text-emerald-400'}>
                    {bucket.count} trades
                  </strong>{' '}
                  ({bucket.pct}%)
                </span>
              </div>
              <div className="w-full h-3 rounded-full qm-elevated overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, bucket.pct * 2)}%` }}
                  className={`h-full rounded-full transition-all duration-500 ${
                    bucket.isLoss ? 'bg-rose-500/80' : 'bg-emerald-500/80'
                  }`}
                />
              </div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
};

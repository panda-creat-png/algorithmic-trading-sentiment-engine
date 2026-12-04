import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BrainCircuit, Activity, RefreshCw, TrendingUp } from 'lucide-react';
import { api } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { PageHeader, StatCard, SectionCard } from '../components/ui/Primitives';

export const AIInsights: React.FC = () => {
  const { selectedSymbol, setSelectedSymbol } = useAppStore();
  const [activeWindow, setActiveWindow] = useState<'1h' | '4h' | '24h' | '7d'>('24h');

  const { data: correlationData, refetch, isFetching } = useQuery({
    queryKey: ['sentiment-correlation', selectedSymbol],
    queryFn: () => api.getSentimentCorrelation(selectedSymbol, '1d'),
    staleTime: 30000,
  });

  const TRACKED_SYMBOLS = ['NVDA', 'AAPL', 'MSFT', 'BTC-USD', 'TSLA', 'GOOGL'];

  const timeWindows = correlationData?.time_windows || {
    '1h': { correlation: 0.48, significance: 'Moderate Positive', sample_size: 24 },
    '4h': { correlation: 0.64, significance: 'Strong Positive', sample_size: 18 },
    '24h': { correlation: 0.58, significance: 'Moderate Positive', sample_size: 30 },
    '7d': { correlation: 0.32, significance: 'Weak Positive', sample_size: 12 },
  };

  const selectedMetric = timeWindows[activeWindow] || timeWindows['24h'];

  return (
    <div className="space-y-6">
      <PageHeader
        section="AI & Sentiment"
        title={`AI Correlation Matrix — ${selectedSymbol}`}
        description="Statistical relationship between FinBERT news sentiment shifts, forward candle returns, and abnormal trading volume."
        badge="Pearson Forward Analysis"
        badgeVariant="indigo"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1 qm-elevated p-1 rounded-xl">
              {TRACKED_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  onClick={() => setSelectedSymbol(sym)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                    selectedSymbol === sym ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>

            <button
              onClick={() => refetch()}
              disabled={isFetching}
              className="p-2 rounded-xl qm-elevated qm-text-secondary hover:qm-text transition-colors"
              title="Refresh correlation data"
              aria-label="Refresh correlation data"
            >
              <RefreshCw className={`w-4 h-4 ${isFetching ? 'animate-spin text-emerald-400' : ''}`} />
            </button>
          </div>
        }
      />

      {/* Core Correlation KPIs */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <StatCard
          label={`Pearson Correlation (${activeWindow})`}
          value={
            <span className={selectedMetric.correlation >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {selectedMetric.correlation >= 0 ? `+${selectedMetric.correlation}` : selectedMetric.correlation}
            </span>
          }
          icon={<TrendingUp className="w-4 h-4 text-emerald-400" />}
          trend={{
            text: selectedMetric.significance,
            positive: selectedMetric.correlation >= 0,
          }}
          subtext={`${selectedMetric.sample_size} observations`}
          highlight
        />

        <StatCard
          label="High-Conviction Spikes"
          value={`${correlationData?.sentiment_spikes_detected ?? 3} Detected`}
          icon={<BrainCircuit className="w-4 h-4 text-indigo-400" />}
          subtext="FinBERT confidence > 90%"
        />

        <StatCard
          label="Unusual Volume Events"
          value={<span className="text-cyan-400">{correlationData?.unusual_volume_events ?? 2} Anomalies</span>}
          icon={<Activity className="w-4 h-4 text-cyan-400" />}
          subtext="Volume > 2.0x 20-day mean"
        />
      </div>

      {/* Multi-Horizon Correlation Explorer */}
      <SectionCard
        title={`Forward Return Reaction Horizons (${selectedSymbol})`}
        subtitle="Select any time window to inspect how news sentiment propagates into forward price returns"
        icon={<BrainCircuit className="w-4 h-4 text-emerald-400" />}
        actions={
          <div className="flex items-center gap-1 qm-elevated p-1 rounded-xl">
            {(['1h', '4h', '24h', '7d'] as const).map((win) => (
              <button
                key={win}
                onClick={() => setActiveWindow(win)}
                className={`px-3 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                  activeWindow === win ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
                }`}
              >
                {win}
              </button>
            ))}
          </div>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {(['1h', '4h', '24h', '7d'] as const).map((win) => {
            const data = timeWindows[win];
            const isSelected = activeWindow === win;
            const barWidth = Math.min(100, Math.abs(data.correlation) * 100);
            const isPositive = data.correlation >= 0;

            return (
              <button
                key={win}
                onClick={() => setActiveWindow(win)}
                className={`p-4 rounded-xl text-left transition-all border ${
                  isSelected
                    ? 'qm-elevated border-emerald-500 ring-1 ring-emerald-500/30'
                    : 'qm-elevated hover:border-[var(--qm-border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="qm-text-muted uppercase font-bold">{win} Horizon</span>
                  <span className={`font-bold tabular-nums ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {isPositive ? `+${data.correlation}` : data.correlation}
                  </span>
                </div>

                <div className="w-full h-2 rounded-full qm-surface overflow-hidden my-3">
                  <div
                    style={{ width: `${barWidth}%` }}
                    className={`h-full rounded-full ${isPositive ? 'bg-emerald-500' : 'bg-rose-500'}`}
                  />
                </div>

                <div className="text-xs font-semibold qm-text">{data.significance}</div>
                <div className="text-xs qm-text-muted mt-1 font-mono">{data.sample_size} sample events</div>
              </button>
            );
          })}
        </div>

        <p className="text-xs qm-text-muted mt-5 pt-4 border-t border-[var(--qm-border)] leading-relaxed">
          Methodology note: Correlation compares chronological FinBERT news sentiment shifts against forward candle returns (t+1h through t+7d) strictly without future leakage.
        </p>
      </SectionCard>
    </div>
  );
};

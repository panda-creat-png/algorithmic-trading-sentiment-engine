import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Play, Sliders, Cpu, ArrowRight } from 'lucide-react';
import { api } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import type { Strategy } from '../types';
import { PageHeader } from '../components/ui/Primitives';

const STRATEGY_CATEGORY_META: Record<string, { category: string; edge: string; accent: string }> = {
  vwap_reclaim: {
    category: 'Institutional Orderflow',
    edge: 'VWAP Bands + RVOL Surge',
    accent: 'text-emerald-400 bg-emerald-500/12 border-emerald-500/30',
  },
  smc_liquidity_sweep: {
    category: 'Smart Money (ICT)',
    edge: 'Liquidity Sweep + BOS',
    accent: 'text-cyan-400 bg-cyan-500/12 border-cyan-500/30',
  },
  supertrend_adx: {
    category: 'Adaptive Trend',
    edge: 'ATR Trailing + ADX Gate',
    accent: 'text-indigo-400 bg-indigo-500/12 border-indigo-500/30',
  },
  ttm_squeeze: {
    category: 'Volatility Compression',
    edge: 'BB / Keltner Squeeze',
    accent: 'text-amber-400 bg-amber-500/12 border-amber-500/30',
  },
  zscore_stat_arb: {
    category: 'Stat-Arb Reversion',
    edge: 'Z-Score Fair Value',
    accent: 'text-emerald-400 bg-emerald-500/12 border-emerald-500/30',
  },
  donchian_atr: {
    category: 'CTA / Managed Futures',
    edge: 'Asymmetric Channel Breakout',
    accent: 'text-cyan-400 bg-cyan-500/12 border-cyan-500/30',
  },
  ai_sentiment_alpha: {
    category: 'AI NLP Alpha',
    edge: 'FinBERT Decay + Regime',
    accent: 'text-indigo-400 bg-indigo-500/12 border-indigo-500/30',
  },
};

const FALLBACK_STRATEGIES: Partial<Strategy>[] = [
  {
    id: 1,
    name: 'VWAP Institutional Reclaim',
    strategy_type: 'vwap_reclaim',
    description: 'Rolling Anchored VWAP + 1.5σ deviation bands with Relative Volume (RVOL) orderflow confirmation.',
    parameters: { vwap_window: 20, std_mult: 1.5, min_rvol: 1.05 },
    is_active: true,
  },
  {
    id: 2,
    name: 'SMC Liquidity Sweep & BOS',
    strategy_type: 'smc_liquidity_sweep',
    description: 'Smart Money Concepts stop-hunt sweep below Sell-Side Liquidity pools with displacement reclaim & Break of Structure.',
    parameters: { swing_lookback: 10, sweep_wick_ratio: 0.55, ema_trend: 50 },
    is_active: true,
  },
  {
    id: 3,
    name: 'Adaptive Supertrend + ADX',
    strategy_type: 'supertrend_adx',
    description: 'Volatility-adaptive ATR Supertrend trailing flips gated by ADX trend-strength regime filtering.',
    parameters: { atr_period: 10, multiplier: 2.5, adx_period: 14, adx_threshold: 18.0 },
    is_active: true,
  },
  {
    id: 4,
    name: 'TTM Volatility Squeeze Breakout',
    strategy_type: 'ttm_squeeze',
    description: 'Volatility Compression (Bollinger Bands inside Keltner Channels) release with directional momentum surge.',
    parameters: { bb_period: 20, bb_std: 2.0, kc_mult: 1.5, mom_period: 12 },
    is_active: true,
  },
  {
    id: 5,
    name: 'Statistical Z-Score Mean Reversion',
    strategy_type: 'zscore_stat_arb',
    description: 'Quantitative Z-score deviation from rolling fair value entering confirmed statistical oversold reversals.',
    parameters: { lookback: 20, entry_z: 1.75, exit_z: 0.5 },
    is_active: true,
  },
  {
    id: 6,
    name: 'Donchian ATR Trend Channel',
    strategy_type: 'donchian_atr',
    description: 'Modern CTA / Managed Futures asymmetric breakout channels filtered by 50-EMA macro regime.',
    parameters: { entry_period: 20, exit_period: 10, ema_filter: 50 },
    is_active: true,
  },
  {
    id: 7,
    name: 'AI FinBERT Alpha + Regime Decay',
    strategy_type: 'ai_sentiment_alpha',
    description: 'Exponentially time-decayed FinBERT news sentiment alpha fused with EMA/RSI regime confluence.',
    parameters: { half_life_hours: 72.0, sentiment_threshold: 0.2, min_confidence: 0.6 },
    is_active: true,
  },
];

export const StrategyBuilder: React.FC = () => {
  const { setActiveTab, setSelectedStrategyType } = useAppStore();
  const [filterMode, setFilterMode] = useState<'all' | 'structure' | 'trend' | 'quant'>('all');

  const { data: strategies, isLoading } = useQuery({
    queryKey: ['strategies-list'],
    queryFn: api.getStrategies,
    staleTime: 60000,
  });

  const strategyList = strategies && strategies.length > 0 ? strategies : FALLBACK_STRATEGIES;

  const filteredList = strategyList.filter((s) => {
    const t = s.strategy_type || '';
    if (filterMode === 'structure') return t === 'vwap_reclaim' || t === 'smc_liquidity_sweep';
    if (filterMode === 'trend') return t === 'supertrend_adx' || t === 'ttm_squeeze' || t === 'donchian_atr';
    if (filterMode === 'quant') return t === 'zscore_stat_arb' || t === 'ai_sentiment_alpha';
    return true;
  });

  const handleLaunch = (stratType?: string) => {
    if (stratType) setSelectedStrategyType(stratType);
    setActiveTab('backtesting');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        section="Quant Lab"
        title="Modern Strategy Library"
        description="Seven institutional quantitative strategies with zero look-ahead bias. Select any model to run an event-driven backtest."
        badge={`${strategyList.length} Active Models`}
        badgeVariant="emerald"
        actions={
          <button
            onClick={() => handleLaunch()}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all shadow-md"
          >
            <Play className="w-3.5 h-3.5" />
            <span>Open Backtester</span>
          </button>
        }
      />

      {/* Category Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 qm-surface p-1.5 rounded-xl">
          {([
            { id: 'all', label: 'All Strategies (7)' },
            { id: 'structure', label: 'Orderflow & SMC' },
            { id: 'trend', label: 'Trend & Volatility' },
            { id: 'quant', label: 'Stat-Arb & AI Alpha' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterMode(tab.id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                filterMode === tab.id ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <span className="text-xs qm-text-muted font-mono">
          Signals on close(t) → Executed on open(t+1)
        </span>
      </div>

      {/* Strategies Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {isLoading ? (
          <div className="col-span-2 p-12 text-center qm-text-muted font-mono text-sm">
            Loading quantitative strategies...
          </div>
        ) : (
          filteredList.map((strat) => {
            const meta = STRATEGY_CATEGORY_META[strat.strategy_type || ''] || {
              category: 'Quantitative Model',
              edge: strat.strategy_type || 'Custom',
              accent: 'text-emerald-400 bg-emerald-500/12 border-emerald-500/30',
            };

            return (
              <div
                key={strat.id}
                className="p-5 rounded-2xl qm-surface hover:border-[var(--qm-border-strong)] flex flex-col justify-between gap-5 transition-all"
              >
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl qm-elevated flex items-center justify-center shrink-0">
                        <Cpu className="w-4 h-4 text-emerald-400" />
                      </div>
                      <div>
                        <h3 className="text-base font-bold qm-text leading-snug">{strat.name}</h3>
                        <span className="text-xs font-mono qm-text-muted">{meta.edge}</span>
                      </div>
                    </div>

                    <span className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${meta.accent}`}>
                      {meta.category}
                    </span>
                  </div>

                  <p className="text-sm qm-text-secondary leading-relaxed">{strat.description}</p>
                </div>

                <div className="pt-4 border-t border-[var(--qm-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <Sliders className="w-3.5 h-3.5 qm-text-muted shrink-0 mr-0.5" />
                    {strat.parameters &&
                      Object.entries(strat.parameters).map(([k, v]) => (
                        <span
                          key={k}
                          className="px-2.5 py-1 rounded-lg qm-elevated text-xs font-mono qm-text-secondary"
                        >
                          {k}: <strong className="text-emerald-400">{String(v)}</strong>
                        </span>
                      ))}
                  </div>

                  <button
                    onClick={() => handleLaunch(strat.strategy_type)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors shrink-0"
                  >
                    <span>Backtest Model</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

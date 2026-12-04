import React, { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import {
  PlaySquare,
  TrendingUp,
  Activity,
  Percent,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  Sliders,
} from 'lucide-react';
import { api } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import { EquityCurveChart } from '../charts/EquityCurveChart';
import type { BacktestRun } from '../types';
import { PageHeader, StatCard, SectionCard } from '../components/ui/Primitives';

const STRATEGY_OPTIONS: Array<{
  key: string;
  label: string;
  parameters: Record<string, number>;
}> = [
  {
    key: 'vwap_reclaim',
    label: 'VWAP Institutional Reclaim (Orderflow + RVOL)',
    parameters: { vwap_window: 20, std_mult: 1.5, min_rvol: 1.05 },
  },
  {
    key: 'smc_liquidity_sweep',
    label: 'SMC Liquidity Sweep & BOS (ICT Structure)',
    parameters: { swing_lookback: 10, sweep_wick_ratio: 0.55, ema_trend: 50 },
  },
  {
    key: 'supertrend_adx',
    label: 'Adaptive Supertrend + ADX (Regime Filter)',
    parameters: { atr_period: 10, multiplier: 2.5, adx_period: 14, adx_threshold: 18.0 },
  },
  {
    key: 'ttm_squeeze',
    label: 'TTM Volatility Squeeze Breakout (BB/Keltner)',
    parameters: { bb_period: 20, bb_std: 2.0, kc_mult: 1.5, mom_period: 12 },
  },
  {
    key: 'zscore_stat_arb',
    label: 'Statistical Z-Score Mean Reversion (Stat-Arb)',
    parameters: { lookback: 20, entry_z: 1.75, exit_z: 0.5 },
  },
  {
    key: 'donchian_atr',
    label: 'Donchian ATR Trend Channel (CTA Breakout)',
    parameters: { entry_period: 20, exit_period: 10, ema_filter: 50 },
  },
  {
    key: 'ai_sentiment_alpha',
    label: 'AI FinBERT Alpha + Exponential Decay',
    parameters: { half_life_hours: 72.0, sentiment_threshold: 0.2, min_confidence: 0.6 },
  },
];

export const Backtesting: React.FC = () => {
  const { selectedSymbol, setSelectedSymbol, selectedStrategyType, setSelectedStrategyType } = useAppStore();

  const strategyType = selectedStrategyType || 'vwap_reclaim';
  const [timeframe, setTimeframe] = useState<string>('1d');
  const [initialCapital] = useState<number>(100000);
  const [stopLossPct, setStopLossPct] = useState<number | undefined>(0.05);
  const [takeProfitPct, setTakeProfitPct] = useState<number | undefined>(0.1);
  const [feeRate] = useState<number>(0.001);
  const [slippage] = useState<number>(0.0005);
  const [activeTabFilter, setActiveTabFilter] = useState<'all' | 'wins' | 'losses'>('all');

  const backtestMutation = useMutation({
    mutationFn: (payload: any) => api.runBacktest(payload),
  });

  const handleRunBacktest = () => {
    const selectedOpt = STRATEGY_OPTIONS.find((opt) => opt.key === strategyType);
    backtestMutation.mutate({
      symbol: selectedSymbol,
      strategy_type: strategyType,
      timeframe,
      initial_capital: initialCapital,
      fee_rate: feeRate,
      slippage,
      stop_loss_pct: stopLossPct,
      take_profit_pct: takeProfitPct,
      parameters: selectedOpt?.parameters || {},
    });
  };

  const backtestData: BacktestRun | undefined = backtestMutation.data;
  const metrics = backtestData?.metrics;
  const trades = backtestData?.trades || [];

  const filteredTrades = trades.filter((t) => {
    if (activeTabFilter === 'wins') return t.realized_pnl > 0;
    if (activeTabFilter === 'losses') return t.realized_pnl < 0;
    return true;
  });

  const TRACKED_SYMBOLS = ['NVDA', 'AAPL', 'MSFT', 'BTC-USD'];

  return (
    <div className="space-y-6">
      <PageHeader
        section="Quant Lab"
        title="Event-Driven Backtester"
        description="Simulate strategies across historical candles with t+1 open execution, 0.1% commission, and 5 bps slippage."
        badge="Zero Look-Ahead Bias"
        badgeVariant="emerald"
        actions={
          <button
            onClick={handleRunBacktest}
            disabled={backtestMutation.isPending}
            className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all shadow-md disabled:opacity-50"
          >
            <PlaySquare className={`w-4 h-4 ${backtestMutation.isPending ? 'animate-spin' : ''}`} />
            <span>{backtestMutation.isPending ? 'Running Simulation...' : 'Run Backtest'}</span>
          </button>
        }
      />

      {/* Simulation Controls */}
      <SectionCard
        title="Simulation Setup"
        subtitle="Configure instrument, quantitative model, timeframe, and risk guardrails"
        icon={<Sliders className="w-4 h-4 text-emerald-400" />}
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className="text-xs qm-text-muted font-semibold mb-2 block">1. Asset Symbol</label>
            <div className="flex items-center gap-1 qm-elevated p-1 rounded-xl">
              {TRACKED_SYMBOLS.map((sym) => (
                <button
                  key={sym}
                  onClick={() => setSelectedSymbol(sym)}
                  className={`flex-1 py-1.5 text-xs font-mono font-bold rounded-lg transition-all ${
                    selectedSymbol === sym ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
                  }`}
                >
                  {sym}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs qm-text-muted font-semibold mb-2 block" htmlFor="strategy-select">
              2. Quantitative Model
            </label>
            <select
              id="strategy-select"
              value={strategyType}
              onChange={(e) => setSelectedStrategyType(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl qm-input text-xs font-medium focus:outline-none focus:border-emerald-500"
            >
              {STRATEGY_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs qm-text-muted font-semibold mb-2 block">3. Timeframe</label>
            <div className="flex items-center gap-1 qm-elevated p-1 rounded-xl">
              {(['1d', '4h', '1h'] as const).map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`flex-1 py-1.5 text-xs font-mono font-bold rounded-lg transition-all ${
                    timeframe === tf ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-xs qm-text-muted font-semibold mb-2 block">4. Stop-Loss & Take-Profit</label>
            <div className="grid grid-cols-2 gap-2">
              <select
                aria-label="Stop loss percentage"
                value={stopLossPct ?? ''}
                onChange={(e) => setStopLossPct(e.target.value ? parseFloat(e.target.value) : undefined)}
                className="w-full px-2.5 py-2.5 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
              >
                <option value="">No SL</option>
                <option value="0.02">SL: 2%</option>
                <option value="0.05">SL: 5%</option>
                <option value="0.10">SL: 10%</option>
              </select>
              <select
                aria-label="Take profit percentage"
                value={takeProfitPct ?? ''}
                onChange={(e) => setTakeProfitPct(e.target.value ? parseFloat(e.target.value) : undefined)}
                className="w-full px-2.5 py-2.5 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
              >
                <option value="">No TP</option>
                <option value="0.05">TP: 5%</option>
                <option value="0.10">TP: 10%</option>
                <option value="0.20">TP: 20%</option>
              </select>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* Metrics Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Return"
          value={
            metrics?.total_return !== undefined ? (
              <span className={metrics.total_return >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                {metrics.total_return >= 0 ? '+' : ''}
                {(metrics.total_return * 100).toFixed(2)}%
              </span>
            ) : (
              <span className="qm-text-muted">—</span>
            )
          }
          icon={<DollarSign className="w-4 h-4 text-emerald-400" />}
          subtext={
            metrics?.benchmark_return !== undefined && metrics.benchmark_return !== null
              ? `Buy & Hold: ${(metrics.benchmark_return * 100).toFixed(2)}%`
              : 'Click Run Backtest'
          }
        />

        <StatCard
          label="Sharpe Ratio"
          value={metrics?.sharpe_ratio !== undefined && metrics.sharpe_ratio !== null ? metrics.sharpe_ratio : <span className="qm-text-muted">—</span>}
          icon={<Activity className="w-4 h-4 text-indigo-400" />}
          subtext={
            metrics?.sortino_ratio !== undefined && metrics.sortino_ratio !== null
              ? `Sortino: ${metrics.sortino_ratio}`
              : 'Risk-adjusted return'
          }
        />

        <StatCard
          label="Max Drawdown"
          value={
            metrics?.max_drawdown !== undefined && metrics.max_drawdown !== null ? (
              <span className="text-rose-400">{(metrics.max_drawdown * 100).toFixed(2)}%</span>
            ) : (
              <span className="qm-text-muted">—</span>
            )
          }
          icon={<Percent className="w-4 h-4 text-rose-400" />}
          subtext={
            metrics?.calmar_ratio !== undefined && metrics.calmar_ratio !== null
              ? `Calmar: ${metrics.calmar_ratio}`
              : 'Peak-to-trough decline'
          }
        />

        <StatCard
          label="Win Rate"
          value={
            metrics?.win_rate !== undefined && metrics.win_rate !== null
              ? `${(metrics.win_rate * 100).toFixed(1)}%`
              : <span className="qm-text-muted">—</span>
          }
          icon={<TrendingUp className="w-4 h-4 text-cyan-400" />}
          subtext={
            metrics
              ? `${metrics.total_trades} Trades • PF ${metrics.profit_factor ?? '--'}`
              : 'Round-trip accuracy'
          }
        />
      </div>

      {/* Equity Curve */}
      <SectionCard
        title="Simulated Equity Curve vs. Benchmark"
        subtitle="Marked to market at each candle close • Initial Capital: $100,000"
        icon={<TrendingUp className="w-4 h-4 text-emerald-400" />}
      >
        <EquityCurveChart
          equityCurve={backtestData?.equity_curve || []}
          initialCapital={initialCapital}
          benchmarkReturn={metrics?.benchmark_return ?? undefined}
        />
      </SectionCard>

      {/* Trade Log */}
      <SectionCard
        title="Execution Trade History"
        subtitle={`${filteredTrades.length} round-trip simulation trade${filteredTrades.length === 1 ? '' : 's'}`}
        icon={<PlaySquare className="w-4 h-4 text-cyan-400" />}
        actions={
          <div className="flex items-center gap-1 qm-elevated p-1 rounded-xl">
            {(['all', 'wins', 'losses'] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => setActiveTabFilter(filter)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize transition-all ${
                  activeTabFilter === filter ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
                }`}
              >
                {filter}
              </button>
            ))}
          </div>
        }
      >
        {filteredTrades.length === 0 ? (
          <div className="py-10 text-center text-sm qm-text-muted">
            No simulation trades yet. Select a strategy above and click <strong className="qm-text">Run Backtest</strong>.
          </div>
        ) : (
          <div className="overflow-x-auto -mx-5 -mb-5">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead>
                <tr className="border-b border-[var(--qm-border)] qm-elevated qm-text-muted uppercase tracking-wider">
                  <th className="py-3 px-4">#</th>
                  <th className="py-3 px-3">Side</th>
                  <th className="py-3 px-3">Entry Date</th>
                  <th className="py-3 px-3">Exit Date</th>
                  <th className="py-3 px-3">Entry</th>
                  <th className="py-3 px-3">Exit</th>
                  <th className="py-3 px-3">Size</th>
                  <th className="py-3 px-3">Fees</th>
                  <th className="py-3 px-3">Realized P&L</th>
                  <th className="py-3 px-3">Return</th>
                  <th className="py-3 px-4">Exit Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--qm-border)]">
                {filteredTrades.map((t) => {
                  const isWin = t.realized_pnl >= 0;
                  return (
                    <tr key={t.id} className="hover:bg-[var(--qm-surface-hover)] transition-colors">
                      <td className="py-3 px-4 qm-text-muted">{t.id}</td>
                      <td className="py-3 px-3">
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-bold uppercase bg-emerald-500/12 text-emerald-400 border border-emerald-500/25">
                          {t.side}
                        </span>
                      </td>
                      <td className="py-3 px-3 qm-text-secondary">{new Date(t.entry_time).toLocaleDateString()}</td>
                      <td className="py-3 px-3 qm-text-secondary">{new Date(t.exit_time).toLocaleDateString()}</td>
                      <td className="py-3 px-3 qm-text">${t.entry_price.toFixed(2)}</td>
                      <td className="py-3 px-3 qm-text">${t.exit_price.toFixed(2)}</td>
                      <td className="py-3 px-3 qm-text-muted">{t.size.toFixed(2)}</td>
                      <td className="py-3 px-3 qm-text-muted">${t.fee.toFixed(2)}</td>
                      <td className={`py-3 px-3 font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                        <span className="inline-flex items-center gap-1">
                          {isWin ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                          {isWin ? `+$${t.realized_pnl.toFixed(2)}` : `-$${Math.abs(t.realized_pnl).toFixed(2)}`}
                        </span>
                      </td>
                      <td className={`py-3 px-3 font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {isWin ? `+${t.pnl_percentage.toFixed(2)}%` : `${t.pnl_percentage.toFixed(2)}%`}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[11px] font-semibold uppercase ${
                            t.exit_reason === 'take_profit'
                              ? 'bg-emerald-500/12 text-emerald-400'
                              : t.exit_reason === 'stop_loss'
                              ? 'bg-rose-500/12 text-rose-400'
                              : 'qm-elevated qm-text-secondary'
                          }`}
                        >
                          {t.exit_reason}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </div>
  );
};

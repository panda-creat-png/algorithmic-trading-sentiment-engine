import React, { useState, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAppStore } from '../store/useAppStore';
import { api } from '../services/api';
import { useMarketWebSocket } from '../hooks/useMarketWebSocket';
import { LightweightCandleChart } from '../charts/LightweightCandleChart';
import { PageHeader, SectionCard } from '../components/ui/Primitives';
import {
  BarChart3,
  RefreshCw,
  ArrowUpRight,
  ArrowDownRight,
  Zap,
  Sliders,
  TrendingUp,
  Maximize2,
  Minimize2,
  PlaySquare,
  Briefcase,
} from 'lucide-react';

export const AssetDetails: React.FC = () => {
  const queryClient = useQueryClient();
  const { selectedSymbol, setSelectedSymbol, setActiveTab } = useAppStore();
  const [timeframe, setTimeframe] = useState<string>('1d');
  const [candleLimit, setCandleLimit] = useState<number>(300);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [manualRefreshing, setManualRefreshing] = useState<boolean>(false);

  const TIMEFRAMES = ['1m', '5m', '15m', '1h', '4h', '1d', '1wk'];
  const DEPTHS = [100, 300, 500, 1000];
  const QUICK_SYMBOLS = ['NVDA', 'AAPL', 'MSFT', 'TSLA', 'BTC-USD', 'ETH-USD'];

  const isIntraday = timeframe !== '1d' && timeframe !== '1wk';

  const {
    data: historyData,
    isFetching: historyFetching,
  } = useQuery({
    queryKey: ['market-history', selectedSymbol, timeframe, candleLimit],
    queryFn: () => api.getMarketHistory(selectedSymbol, timeframe, candleLimit),
    staleTime: timeframe === '1m' ? 15000 : 30000,
    refetchInterval: timeframe === '1m' ? 30000 : false,
  });

  const handleForceRefresh = async () => {
    setManualRefreshing(true);
    try {
      const freshHistory = await api.getMarketHistory(selectedSymbol, timeframe, candleLimit, true);
      queryClient.setQueryData(['market-history', selectedSymbol, timeframe, candleLimit], freshHistory);
      await refetchIndicators();
    } finally {
      setManualRefreshing(false);
    }
  };

  const { isConnected: isWsConnected, liveQuote, priceDirection } = useMarketWebSocket(selectedSymbol);

  const { data: quoteData } = useQuery({
    queryKey: ['market-quote', selectedSymbol],
    queryFn: () => api.getQuote(selectedSymbol),
    refetchInterval: isWsConnected ? false : 10000,
  });

  const displayQuote = liveQuote || quoteData;

  const { data: indicatorData, refetch: refetchIndicators } = useQuery({
    queryKey: ['technical-indicators', selectedSymbol, timeframe],
    queryFn: () => api.getTechnicalIndicators(selectedSymbol, timeframe, 60),
    staleTime: 30000,
  });

  const candles = historyData?.candles || [];
  const latestCandle = candles.length > 0 ? candles[candles.length - 1] : null;
  const isPositive = (displayQuote?.change ?? 0) >= 0;

  const metrics = indicatorData?.latest_metrics || {};
  const signals = indicatorData?.signals || [];
  const bias = indicatorData?.bias || 'NEUTRAL';
  const rsiValue = typeof metrics.rsi_14 === 'number' ? metrics.rsi_14 : 50;

  const toggleFullscreen = () => {
    if (!isFullscreen) {
      setIsFullscreen(true);
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      setIsFullscreen(false);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isFullscreen) setIsFullscreen(false);
    };
    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && isFullscreen) setIsFullscreen(false);
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, [isFullscreen]);

  useEffect(() => {
    document.body.style.overflow = isFullscreen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [isFullscreen]);

  return (
    <div className="space-y-6">
      <PageHeader
        section="Live Market Charts"
        title={`${selectedSymbol} Market Terminal`}
        description="Interactive candlestick chart with real-time WebSocket L1 tick streaming and quantitative indicators."
        badge={isWsConnected ? 'LIVE (WS)' : 'POLLING'}
        badgeVariant={isWsConnected ? 'emerald' : 'amber'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setActiveTab('backtesting')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl qm-elevated hover:border-cyan-500/40 text-xs font-semibold qm-text transition-colors"
            >
              <PlaySquare className="w-3.5 h-3.5 text-cyan-400" />
              <span>Backtest {selectedSymbol}</span>
            </button>
            <button
              onClick={() => setActiveTab('portfolio-simulator')}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-colors"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span>Paper Trade</span>
            </button>
          </div>
        }
      />

      {/* Asset Quote & Controls Bar */}
      <div className="p-5 rounded-2xl qm-surface flex flex-col xl:flex-row xl:items-center justify-between gap-5">
        <div className="flex flex-wrap items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-cyan-600 flex items-center justify-center font-black text-lg text-white font-mono shadow-md shrink-0">
            {selectedSymbol.slice(0, 3)}
          </div>

          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl font-extrabold qm-text font-mono">{selectedSymbol}</span>
              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold qm-elevated qm-text-secondary">
                {selectedSymbol.includes('-USD') ? 'Crypto 24/7' : 'US Equity'}
              </span>
              <span
                className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase border ${
                  bias === 'BULLISH'
                    ? 'bg-emerald-500/12 text-emerald-400 border-emerald-500/30'
                    : bias === 'BEARISH'
                    ? 'bg-rose-500/12 text-rose-400 border-rose-500/30'
                    : 'qm-elevated qm-text-muted'
                }`}
              >
                Bias: {bias}
              </span>
            </div>

            <div className="flex items-baseline gap-3 mt-1">
              <span
                className={`text-2xl font-extrabold font-mono tabular-nums transition-colors ${
                  priceDirection === 'up'
                    ? 'text-emerald-400'
                    : priceDirection === 'down'
                    ? 'text-rose-400'
                    : 'qm-text'
                }`}
              >
                ${(displayQuote?.price ?? latestCandle?.close ?? 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
              {displayQuote && (
                <span className={`flex items-center text-xs font-mono tabular-nums font-bold ${isPositive ? 'text-emerald-400' : 'text-rose-400'}`}>
                  {isPositive ? <ArrowUpRight className="w-4 h-4 mr-0.5" /> : <ArrowDownRight className="w-4 h-4 mr-0.5" />}
                  {isPositive ? `+${displayQuote.change}` : displayQuote.change} ({displayQuote.change_percent}%)
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Quick Asset Switcher + Timeframe & Depth */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 qm-elevated p-1 rounded-xl">
            {QUICK_SYMBOLS.map((sym) => (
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

          <div className="flex items-center gap-1 qm-elevated p-1 rounded-xl">
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                  timeframe === tf ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 qm-elevated p-1 rounded-xl">
            <span className="text-[11px] font-mono qm-text-muted px-1.5 font-semibold">Bars:</span>
            {DEPTHS.map((dep) => (
              <button
                key={dep}
                onClick={() => setCandleLimit(dep)}
                className={`px-2 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                  candleLimit === dep ? 'bg-cyan-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
                }`}
              >
                {dep}
              </button>
            ))}
          </div>

          <button
            onClick={handleForceRefresh}
            disabled={historyFetching || manualRefreshing}
            className="p-2 rounded-xl qm-elevated qm-text-secondary hover:qm-text transition-colors"
            title="Force refresh live candles & indicators"
            aria-label="Force refresh live candles and indicators"
          >
            <RefreshCw className={`w-4 h-4 ${historyFetching || manualRefreshing ? 'animate-spin text-emerald-400' : ''}`} />
          </button>
        </div>
      </div>

      {/* Candlestick Chart Card / Fullscreen */}
      <div
        className={
          isFullscreen
            ? 'fixed inset-0 z-50 bg-[var(--qm-canvas)] p-5 flex flex-col w-screen h-screen overflow-hidden'
            : 'p-5 rounded-2xl qm-surface'
        }
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-[var(--qm-border)] gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <BarChart3 className="w-5 h-5 text-emerald-400" />
            <span className="font-bold qm-text text-sm font-mono">{selectedSymbol} Price Action</span>
            <span className="px-2 py-0.5 rounded-md text-xs font-mono font-semibold qm-elevated text-emerald-400">
              {timeframe}
            </span>
            <span className="px-2 py-0.5 rounded-md text-xs font-mono font-semibold qm-elevated text-cyan-400">
              {candles.length} bars
            </span>
            {candles.length > 0 && (
              <span className="text-xs qm-text-muted font-mono hidden md:inline">
                {isIntraday
                  ? `${new Date(candles[0].timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })} → ${new Date(candles[candles.length - 1].timestamp).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`
                  : `${new Date(candles[0].timestamp).toLocaleDateString()} → ${new Date(candles[candles.length - 1].timestamp).toLocaleDateString()}`}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {latestCandle && (
              <div className="hidden lg:flex items-center gap-3 text-xs font-mono tabular-nums qm-text-muted">
                <span>O <strong className="qm-text">{latestCandle.open.toFixed(2)}</strong></span>
                <span>H <strong className="qm-text">{latestCandle.high.toFixed(2)}</strong></span>
                <span>L <strong className="qm-text">{latestCandle.low.toFixed(2)}</strong></span>
                <span>C <strong className="text-emerald-400">{latestCandle.close.toFixed(2)}</strong></span>
                <span>Vol <strong className="qm-text">{latestCandle.volume.toLocaleString()}</strong></span>
              </div>
            )}

            <button
              onClick={toggleFullscreen}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                isFullscreen
                  ? 'bg-rose-500/15 text-rose-400 border-rose-500/30 hover:bg-rose-500/25'
                  : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30 hover:bg-emerald-500/25'
              }`}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-4 h-4" />
                  <span>Exit Fullscreen (ESC)</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-4 h-4" />
                  <span>Full Screen</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className={`mt-4 ${isFullscreen ? 'flex-1 w-full h-full min-h-0' : ''}`}>
          <LightweightCandleChart
            candles={candles}
            symbol={selectedSymbol}
            timeframe={timeframe}
            isFullscreen={isFullscreen}
            onToggleFullscreen={toggleFullscreen}
          />
        </div>
      </div>

      {/* Technical Indicators & Signals */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <SectionCard
          title="Trend Structure"
          subtitle="Moving average alignment"
          icon={<Sliders className="w-4 h-4 text-emerald-400" />}
        >
          <div className="space-y-3 font-mono text-xs tabular-nums">
            <div className="flex justify-between items-center">
              <span className="qm-text-muted">SMA 20</span>
              <span className="qm-text font-bold">${metrics.sma_20 ? metrics.sma_20.toFixed(2) : '--'}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="qm-text-muted">SMA 50</span>
              <span className="qm-text font-bold">${metrics.sma_50 ? metrics.sma_50.toFixed(2) : '--'}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="qm-text-muted">EMA 20</span>
              <span className="qm-text font-bold">${metrics.ema_20 ? metrics.ema_20.toFixed(2) : '--'}</span>
            </div>
            <div className="pt-2.5 border-t border-[var(--qm-border)] flex justify-between items-center">
              <span className="qm-text-muted">Alignment</span>
              <span
                className={`font-bold ${
                  metrics.sma_20 && metrics.sma_50 && metrics.sma_20 > metrics.sma_50
                    ? 'text-emerald-400'
                    : 'text-rose-400'
                }`}
              >
                {metrics.sma_20 && metrics.sma_50 && metrics.sma_20 > metrics.sma_50 ? 'Bullish Stack' : 'Bearish Stack'}
              </span>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Momentum & Volatility"
          subtitle="RSI oscillator, MACD & ATR"
          icon={<TrendingUp className="w-4 h-4 text-cyan-400" />}
        >
          <div className="space-y-3 font-mono text-xs tabular-nums">
            <div>
              <div className="flex justify-between items-center mb-1.5">
                <span className="qm-text-muted">RSI (14)</span>
                <span
                  className={`font-bold ${
                    rsiValue > 70 ? 'text-rose-400' : rsiValue < 30 ? 'text-emerald-400' : 'text-cyan-400'
                  }`}
                >
                  {metrics.rsi_14 ? metrics.rsi_14.toFixed(1) : '--'}
                </span>
              </div>
              <div className="w-full h-2 rounded-full qm-elevated overflow-hidden">
                <div
                  style={{ width: `${Math.min(100, Math.max(0, rsiValue))}%` }}
                  className={`h-full rounded-full ${
                    rsiValue > 70 ? 'bg-rose-500' : rsiValue < 30 ? 'bg-emerald-500' : 'bg-cyan-500'
                  }`}
                />
              </div>
            </div>
            <div className="flex justify-between items-center">
              <span className="qm-text-muted">MACD Histogram</span>
              <span className={`font-bold ${(metrics.macd_hist ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                {metrics.macd_hist ? metrics.macd_hist.toFixed(3) : '--'}
              </span>
            </div>
            <div className="flex justify-between items-center">
              <span className="qm-text-muted">ATR (14)</span>
              <span className="qm-text font-bold">${metrics.atr_14 ? metrics.atr_14.toFixed(2) : '--'}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="qm-text-muted">Bollinger Upper</span>
              <span className="qm-text font-bold">${metrics.bb_upper ? metrics.bb_upper.toFixed(2) : '--'}</span>
            </div>
          </div>
        </SectionCard>

        <SectionCard
          title="Active Quant Signals"
          subtitle={`Triggered conditions on ${timeframe}`}
          icon={<Zap className="w-4 h-4 text-amber-400" />}
        >
          <div className="space-y-2.5">
            {signals.length === 0 ? (
              <div className="p-4 rounded-xl qm-elevated text-center text-xs qm-text-muted">
                No active signal triggers on {timeframe}. Try switching timeframe.
              </div>
            ) : (
              signals.map((sig: any, i: number) => {
                const isObj = typeof sig === 'object' && sig !== null;
                const sigType = isObj ? (sig.type ? String(sig.type).replace(/_/g, ' ') : String(sig.signal || 'SIGNAL')) : String(sig);
                const isBullish = isObj ? String(sig.signal || '').includes('BULL') : true;
                const indicator = isObj ? sig.indicator : '';
                const strength = isObj && sig.strength !== undefined ? `${Math.round(sig.strength * 100)}%` : null;

                return (
                  <div
                    key={i}
                    className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs font-mono ${
                      isBullish
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                        : 'bg-rose-500/10 border-rose-500/30 text-rose-400'
                    }`}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${isBullish ? 'bg-emerald-400' : 'bg-rose-400'}`} />
                      <span className="font-bold truncate">{sigType}</span>
                      {indicator && <span className="text-[11px] opacity-80">({indicator})</span>}
                    </div>
                    {strength && (
                      <span className="px-2 py-0.5 rounded-md qm-elevated font-bold text-[11px] shrink-0">
                        {strength}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </SectionCard>
      </div>
    </div>
  );
};

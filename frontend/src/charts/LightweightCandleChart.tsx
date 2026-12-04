import React, { useEffect, useRef } from 'react';
import {
  createChart,
  ColorType,
  CandlestickSeries,
  HistogramSeries,
  CrosshairMode,
  type IChartApi,
  type ISeriesApi,
  type UTCTimestamp,
} from 'lightweight-charts';
import type { Candle } from '../types';
import { useAppStore } from '../store/useAppStore';
import { ZoomIn, ZoomOut, Maximize2, Minimize2, RotateCcw, Scan } from 'lucide-react';

interface LightweightCandleChartProps {
  candles: Candle[];
  symbol: string;
  timeframe: string;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  className?: string;
}

export const LightweightCandleChart: React.FC<LightweightCandleChartProps> = ({
  candles,
  symbol,
  timeframe,
  isFullscreen = false,
  onToggleFullscreen,
  className = '',
}) => {
  const isDarkTheme = useAppStore((s) => s.isDarkTheme);
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  useEffect(() => {
    if (!chartContainerRef.current) return;

    const bgColor = isDarkTheme ? '#090e1c' : '#ffffff';
    const textColor = isDarkTheme ? '#94a3b8' : '#334155';
    const gridColor = isDarkTheme ? 'rgba(30, 41, 59, 0.45)' : 'rgba(148, 163, 184, 0.25)';
    const borderColor = isDarkTheme ? '#1e293b' : '#cbd5e1';

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { type: ColorType.Solid, color: bgColor },
        textColor,
        fontSize: 12,
        fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      },
      grid: {
        vertLines: { color: gridColor },
        horzLines: { color: gridColor },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#06b6d4',
          width: 1,
          style: 1,
          labelBackgroundColor: isDarkTheme ? '#0f172a' : '#1e293b',
        },
        horzLine: {
          color: '#06b6d4',
          width: 1,
          style: 1,
          labelBackgroundColor: isDarkTheme ? '#0f172a' : '#1e293b',
        },
      },
      timeScale: {
        borderColor,
        timeVisible: timeframe !== '1d' && timeframe !== '1wk',
        secondsVisible: false,
        rightOffset: 6,
        barSpacing: 9,
        minBarSpacing: 0.5,
        fixLeftEdge: true,
        fixRightEdge: false,
      },
      rightPriceScale: {
        borderColor,
        autoScale: true,
      },
      handleScale: {
        mouseWheel: true,
        pinch: true,
        axisPressedMouseMove: { time: true, price: true },
      },
      handleScroll: {
        mouseWheel: false,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: true,
      },
    });

    chartRef.current = chart;

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#ef4444',
      borderUpColor: '#10b981',
      borderDownColor: '#ef4444',
      wickUpColor: '#10b981',
      wickDownColor: '#ef4444',
    });
    candleSeriesRef.current = candleSeries;

    const volumeSeries = chart.addSeries(HistogramSeries, {
      color: '#0ea5e9',
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    });

    chart.priceScale('volume').applyOptions({
      scaleMargins: { top: 0.8, bottom: 0 },
    });
    volumeSeriesRef.current = volumeSeries;

    const resizeObserver = new ResizeObserver((entries) => {
      if (entries.length === 0 || !entries[0].contentRect) return;
      const { width, height } = entries[0].contentRect;
      if (width > 0 && height > 0) {
        chart.applyOptions({ width, height });
      }
    });

    resizeObserver.observe(chartContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [timeframe, isDarkTheme]);

  useEffect(() => {
    if (!candleSeriesRef.current || !volumeSeriesRef.current || candles.length === 0) return;

    const formattedCandles = candles.map((c) => {
      const timeInSec = Math.floor(new Date(c.timestamp).getTime() / 1000) as UTCTimestamp;
      return {
        time: timeInSec,
        open: c.open,
        high: c.high,
        low: c.low,
        close: c.close,
      };
    });

    const formattedVolumes = candles.map((c) => {
      const timeInSec = Math.floor(new Date(c.timestamp).getTime() / 1000) as UTCTimestamp;
      return {
        time: timeInSec,
        value: c.volume,
        color: c.close >= c.open ? 'rgba(16, 185, 129, 0.35)' : 'rgba(239, 68, 68, 0.35)',
      };
    });

    try {
      candleSeriesRef.current.setData(formattedCandles);
      volumeSeriesRef.current.setData(formattedVolumes);

      const totalBars = formattedCandles.length;
      if (totalBars > 0 && chartRef.current) {
        const visibleBars = Math.min(totalBars, 75);
        chartRef.current.timeScale().setVisibleLogicalRange({
          from: Math.max(0, totalBars - visibleBars),
          to: totalBars + 5,
        });
      }
    } catch (err) {
      console.warn('Error rendering candles in chart:', err);
    }
  }, [candles, isDarkTheme]);

  const handleResetToLatest = () => {
    if (!chartRef.current || candles.length === 0) return;
    const totalBars = candles.length;
    const visibleBars = Math.min(totalBars, 75);
    chartRef.current.timeScale().setVisibleLogicalRange({
      from: Math.max(0, totalBars - visibleBars),
      to: totalBars + 5,
    });
  };

  const handleFitAll = () => {
    chartRef.current?.timeScale().fitContent();
  };

  const handleZoomIn = () => {
    if (!chartRef.current) return;
    const range = chartRef.current.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const delta = Math.max(2, Math.floor((range.to - range.from) * 0.2));
    chartRef.current.timeScale().setVisibleLogicalRange({
      from: range.from + delta,
      to: range.to,
    });
  };

  const handleZoomOut = () => {
    if (!chartRef.current) return;
    const range = chartRef.current.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const delta = Math.max(2, Math.floor((range.to - range.from) * 0.2));
    chartRef.current.timeScale().setVisibleLogicalRange({
      from: Math.max(0, range.from - delta),
      to: range.to + delta / 2,
    });
  };

  return (
    <div
      className={`relative w-full ${
        isFullscreen ? 'flex-1 h-full min-h-[500px]' : 'h-[480px]'
      } group ${className}`}
    >
      <div
        ref={chartContainerRef}
        className="w-full h-full rounded-xl overflow-hidden border border-[var(--qm-border)]"
      />

      {/* Chart Control Pill */}
      <div className="absolute top-3 right-3 z-10 flex items-center gap-1 qm-surface backdrop-blur-md px-2 py-1 rounded-xl border border-[var(--qm-border-strong)] shadow-xl">
        <button
          onClick={handleResetToLatest}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold qm-text-secondary hover:qm-text hover:bg-[var(--qm-surface-hover)] transition-colors"
          title="Snap to latest candles"
        >
          <RotateCcw className="w-3.5 h-3.5 text-emerald-400" />
          <span>Latest</span>
        </button>
        <button
          onClick={handleFitAll}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-semibold qm-text-secondary hover:qm-text hover:bg-[var(--qm-surface-hover)] transition-colors"
          title="Fit all history"
        >
          <Scan className="w-3.5 h-3.5 text-cyan-400" />
          <span>Fit All</span>
        </button>
        <div className="w-px h-4 bg-[var(--qm-border)] my-auto" />
        <button
          onClick={handleZoomIn}
          className="p-1.5 rounded-lg qm-text-muted hover:qm-text hover:bg-[var(--qm-surface-hover)] transition-colors"
          title="Zoom In"
          aria-label="Zoom in chart"
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
        <button
          onClick={handleZoomOut}
          className="p-1.5 rounded-lg qm-text-muted hover:qm-text hover:bg-[var(--qm-surface-hover)] transition-colors"
          title="Zoom Out"
          aria-label="Zoom out chart"
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>

        {onToggleFullscreen && (
          <>
            <div className="w-px h-4 bg-[var(--qm-border)] my-auto" />
            <button
              onClick={onToggleFullscreen}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-mono font-bold transition-all ${
                isFullscreen
                  ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30'
                  : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
              }`}
              title={isFullscreen ? 'Exit Full Screen (ESC)' : 'Expand Chart'}
            >
              {isFullscreen ? (
                <>
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Exit</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Expand</span>
                </>
              )}
            </button>
          </>
        )}
      </div>

      {candles.length === 0 && (
        <div className="absolute inset-0 flex items-center justify-center qm-elevated rounded-xl">
          <span className="text-sm qm-text-muted font-mono">Loading {symbol} market candles...</span>
        </div>
      )}
    </div>
  );
};

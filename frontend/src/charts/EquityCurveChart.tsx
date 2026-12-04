import React, { useMemo } from 'react';
import type { EquityPoint } from '../types';
import { useAppStore } from '../store/useAppStore';

interface EquityCurveChartProps {
  equityCurve: EquityPoint[];
  initialCapital: number;
  benchmarkReturn?: number;
}

export const EquityCurveChart: React.FC<EquityCurveChartProps> = ({
  equityCurve,
  initialCapital,
  benchmarkReturn,
}) => {
  const isDarkTheme = useAppStore((s) => s.isDarkTheme);

  const { points, minEq, maxEq, benchmarkFinal } = useMemo(() => {
    if (!equityCurve || equityCurve.length === 0) {
      return {
        points: [],
        minEq: 0,
        maxEq: 0,
        benchmarkFinal: undefined,
      };
    }

    let min = Infinity;
    let max = -Infinity;

    equityCurve.forEach((pt) => {
      if (pt.equity < min) min = pt.equity;
      if (pt.equity > max) max = pt.equity;
    });

    const benchFinal = benchmarkReturn !== undefined ? initialCapital * (1.0 + benchmarkReturn) : undefined;
    if (benchFinal !== undefined) {
      if (benchFinal < min) min = benchFinal;
      if (benchFinal > max) max = benchFinal;
    }

    const padding = (max - min) * 0.05 || 1000;
    min -= padding;
    max += padding;

    return {
      points: equityCurve,
      minEq: min,
      maxEq: max,
      benchmarkFinal: benchFinal,
    };
  }, [equityCurve, initialCapital, benchmarkReturn]);

  if (!equityCurve || equityCurve.length === 0) {
    return (
      <div className="h-64 rounded-xl qm-elevated flex items-center justify-center font-mono text-xs qm-text-muted px-4 text-center">
        No equity simulation curve yet. Select your parameters above and click &quot;Run Backtest&quot;.
      </div>
    );
  }

  const width = 800;
  const height = 240;
  const padLeft = 60;
  const padRight = 20;
  const padTop = 20;
  const padBottom = 30;

  const chartW = width - padLeft - padRight;
  const chartH = height - padTop - padBottom;

  const getX = (index: number) => padLeft + (index / (points.length - 1 || 1)) * chartW;
  const getY = (val: number) => {
    const range = maxEq - minEq || 1;
    return padTop + chartH - ((val - minEq) / range) * chartH;
  };

  const pathD = points.reduce((acc, pt, i) => {
    const x = getX(i);
    const y = getY(pt.equity);
    return i === 0 ? `M ${x} ${y}` : `${acc} L ${x} ${y}`;
  }, '');

  const areaD = `${pathD} L ${getX(points.length - 1)} ${getY(minEq)} L ${getX(0)} ${getY(minEq)} Z`;

  const benchPathD =
    benchmarkFinal !== undefined
      ? `M ${getX(0)} ${getY(initialCapital)} L ${getX(points.length - 1)} ${getY(benchmarkFinal)}`
      : '';

  const yTicks = [
    maxEq,
    minEq + (maxEq - minEq) * 0.75,
    minEq + (maxEq - minEq) * 0.5,
    minEq + (maxEq - minEq) * 0.25,
    minEq,
  ];

  const gridStroke = isDarkTheme ? '#1e293b' : '#cbd5e1';
  const axisLabelFill = isDarkTheme ? '#94a3b8' : '#475569';

  return (
    <div className="w-full relative">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs qm-text-muted mb-2.5 px-1">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400" />
            <span className="font-mono font-medium qm-text-secondary">Strategy Equity</span>
          </div>
          {benchmarkFinal !== undefined && (
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-0.5 bg-slate-400 border-t border-dashed border-slate-400" />
              <span className="font-mono qm-text-muted">Buy &amp; Hold Benchmark</span>
            </div>
          )}
        </div>
        <div className="font-mono tabular-nums text-xs qm-text-muted">
          Range: ${minEq.toLocaleString(undefined, { maximumFractionDigits: 0 })} – $
          {maxEq.toLocaleString(undefined, { maximumFractionDigits: 0 })}
        </div>
      </div>

      <div className="w-full overflow-hidden rounded-xl qm-elevated p-2">
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-56 sm:h-64" preserveAspectRatio="none">
          <defs>
            <linearGradient id="equityGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {yTicks.map((tick, i) => {
            const y = getY(tick);
            return (
              <g key={i}>
                <line x1={padLeft} y1={y} x2={width - padRight} y2={y} stroke={gridStroke} strokeDasharray="4 4" />
                <text x={padLeft - 6} y={y + 3} textAnchor="end" fill={axisLabelFill} fontSize="10" fontFamily="monospace">
                  ${(tick / 1000).toFixed(0)}k
                </text>
              </g>
            );
          })}

          <path d={areaD} fill="url(#equityGrad)" />

          {benchPathD && (
            <path d={benchPathD} fill="none" stroke="#64748b" strokeWidth="1.5" strokeDasharray="4 4" />
          )}

          <path
            d={pathD}
            fill="none"
            stroke="#10b981"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {points.length > 0 && (
            <>
              <circle cx={getX(0)} cy={getY(points[0].equity)} r="3" fill="#10b981" />
              <circle
                cx={getX(points.length - 1)}
                cy={getY(points[points.length - 1].equity)}
                r="4"
                fill="#10b981"
                stroke={isDarkTheme ? '#020617' : '#ffffff'}
                strokeWidth="2"
              />
            </>
          )}

          {points.length > 1 && (
            <>
              <text x={padLeft} y={height - 8} fill={axisLabelFill} fontSize="10" fontFamily="monospace">
                {new Date(points[0].timestamp).toLocaleDateString()}
              </text>
              <text
                x={width - padRight}
                y={height - 8}
                textAnchor="end"
                fill={axisLabelFill}
                fontSize="10"
                fontFamily="monospace"
              >
                {new Date(points[points.length - 1].timestamp).toLocaleDateString()}
              </text>
            </>
          )}
        </svg>
      </div>
    </div>
  );
};

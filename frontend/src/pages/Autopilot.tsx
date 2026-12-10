import React, { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Circle,
  Clock,
  Gauge,
  ListChecks,
  Lock,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Target,
  TrendingUp,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../services/api';
import { PageHeader, SectionCard, StatCard } from '../components/ui/Primitives';
import type { AutotraderDecision, AutotraderGateCheck, AutotraderSymbolGate } from '../types';

const DECISION_STYLES: Record<AutotraderDecision, { label: string; className: string; dot: string }> = {
  BUY: {
    label: 'BUY SIGNAL',
    className: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    dot: 'bg-emerald-400',
  },
  HOLD: {
    label: 'IN POSITION',
    className: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/30',
    dot: 'bg-cyan-400',
  },
  WAIT: {
    label: 'WAITING',
    className: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    dot: 'bg-amber-400',
  },
  BLOCKED: {
    label: 'RISK BLOCKED',
    className: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    dot: 'bg-rose-400',
  },
  DATA_BLOCKED: {
    label: 'DATA BLOCKED',
    className: 'bg-slate-500/15 qm-text-secondary border-slate-500/30',
    dot: 'bg-slate-400',
  },
  ERROR: {
    label: 'ERROR',
    className: 'bg-rose-500/15 text-rose-400 border-rose-500/30',
    dot: 'bg-rose-500',
  },
};

const formatTime = (value?: string) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
};

const DecisionBadge: React.FC<{ decision: AutotraderDecision }> = ({ decision }) => {
  const style = DECISION_STYLES[decision] ?? DECISION_STYLES.WAIT;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wide border ${style.className}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
      {style.label}
    </span>
  );
};

const CheckRow: React.FC<{ check: AutotraderGateCheck }> = ({ check }) => {
  const Icon = check.passed ? CheckCircle2 : check.required ? XCircle : Circle;
  const color = check.passed
    ? 'text-emerald-400'
    : check.required
    ? 'text-rose-400'
    : 'qm-text-muted';
  return (
    <div className="flex items-start gap-2 py-1">
      <Icon className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${color}`} />
      <div className="min-w-0 text-[11.5px] leading-snug">
        <span className={`font-semibold ${check.passed ? 'qm-text' : check.required ? 'text-rose-300' : 'qm-text-secondary'}`}>
          {check.label}
        </span>
        <span className="qm-text-muted"> — {check.value}</span>
      </div>
    </div>
  );
};

const GateCard: React.FC<{ gate: AutotraderSymbolGate }> = ({ gate }) => {
  const isPerfect = gate.confidence_pct >= 100;
  const barColor = isPerfect
    ? 'bg-emerald-500'
    : gate.confidence_pct >= 70
    ? 'bg-amber-500'
    : 'bg-rose-500';

  return (
    <div
      className={`rounded-2xl qm-surface p-5 transition-all ${
        gate.decision === 'BUY'
          ? 'ring-1 ring-emerald-500/50'
          : gate.decision === 'BLOCKED' || gate.decision === 'ERROR'
          ? 'ring-1 ring-rose-500/30'
          : ''
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-extrabold qm-text font-mono tracking-tight">{gate.symbol}</h3>
            <DecisionBadge decision={gate.decision} />
          </div>
          <p className="text-[11px] qm-text-muted mt-1 font-mono">
            Evaluated {formatTime(gate.evaluated_at)} · {gate.checks_passed}/{gate.checks_required} confirmations
          </p>
        </div>
        <div className="text-right">
          <div className={`text-2xl font-bold font-mono tabular-nums ${isPerfect ? 'text-emerald-400' : 'qm-text'}`}>
            {gate.confidence_pct.toFixed(0)}%
          </div>
          <div className="text-[10px] uppercase tracking-wider qm-text-muted">confluence</div>
        </div>
      </div>

      <div className="w-full h-1.5 rounded-full qm-elevated overflow-hidden my-3">
        <div
          className={`h-full rounded-full transition-all duration-500 ${barColor}`}
          style={{ width: `${Math.max(2, Math.min(100, gate.confidence_pct))}%` }}
        />
      </div>

      <div className="grid grid-cols-3 gap-2 mb-3">
        <div className="rounded-lg qm-elevated px-2.5 py-2">
          <div className="text-[10px] uppercase tracking-wider qm-text-muted">Price</div>
          <div className="text-xs font-mono font-semibold qm-text">{gate.price ?? '—'}</div>
        </div>
        <div className="rounded-lg qm-elevated px-2.5 py-2">
          <div className="text-[10px] uppercase tracking-wider qm-text-muted">RSI</div>
          <div className="text-xs font-mono font-semibold qm-text">{gate.rsi ?? '—'}</div>
        </div>
        <div className="rounded-lg qm-elevated px-2.5 py-2">
          <div className="text-[10px] uppercase tracking-wider qm-text-muted">ATR%</div>
          <div className="text-xs font-mono font-semibold qm-text">{gate.atr_pct ?? '—'}</div>
        </div>
      </div>

      <div className="space-y-0.5">
        {gate.checks.length === 0 ? (
          <p className="text-xs qm-text-muted py-1">{gate.reason}</p>
        ) : (
          gate.checks.map((check) => <CheckRow key={check.key} check={check} />)
        )}
      </div>

      <div
        className={`mt-3 pt-3 border-t border-[var(--qm-border)] text-[11px] leading-relaxed ${
          gate.decision === 'BUY' ? 'text-emerald-400' : 'qm-text-muted'
        }`}
      >
        {gate.reason}
      </div>
    </div>
  );
};

export const Autopilot: React.FC = () => {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const { data: status, isLoading, isFetching, error } = useQuery({
    queryKey: ['autotrader-status'],
    queryFn: () => api.getAutotraderStatus(),
    refetchInterval: 12000,
    staleTime: 5000,
  });

  const runAction = async (action: 'start' | 'stop' | 'scan') => {
    setPending(action);
    setActionError(null);
    try {
      const next =
        action === 'start'
          ? await api.startAutotrader()
          : action === 'stop'
          ? await api.stopAutotrader()
          : await api.scanAutotraderNow();
      queryClient.setQueryData(['autotrader-status'], next);
    } catch (err: any) {
      setActionError(err?.response?.data?.detail || err?.message || 'Autopilot action failed.');
    } finally {
      setPending(null);
    }
  };

  const sortedGates = useMemo(() => {
    if (!status) return [];
    const rank: Record<string, number> = { BUY: 0, HOLD: 1, BLOCKED: 2, WAIT: 3, DATA_BLOCKED: 4, ERROR: 5 };
    return [...status.gates].sort((a, b) => (rank[a.decision] ?? 9) - (rank[b.decision] ?? 9));
  }, [status]);

  if (isLoading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-emerald-500/20 border-t-emerald-500" />
          <span className="text-xs font-mono uppercase tracking-widest qm-text-muted">Loading Autopilot…</span>
        </div>
      </div>
    );
  }

  if (!status) {
    return (
      <div className="rounded-2xl qm-surface p-6 text-sm qm-text-muted">
        {error instanceof Error ? error.message : 'Autopilot status unavailable. Is the backend running?'}
      </div>
    );
  }

  const config = status.config;
  const openPnl = status.positions.reduce((sum, p) => sum + p.unrealized_pnl, 0);
  const anyBuy = status.gates.some((g) => g.decision === 'BUY');

  return (
    <div className="space-y-6">
      <PageHeader
        section="Execution & Risk"
        title="Autopilot — 100% Confluence Gate"
        description="A self-driving paper-trading engine. It scans the watchlist continuously but only opens a position when every mandatory confirmation agrees at the same time."
        badge="Self-Driving · Paper"
        badgeVariant={status.enabled ? 'emerald' : 'amber'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => runAction(status.enabled ? 'stop' : 'start')}
              disabled={pending !== null}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all disabled:opacity-50 ${
                status.enabled
                  ? 'bg-rose-500/15 text-rose-400 border border-rose-500/30 hover:bg-rose-500/25'
                  : 'bg-emerald-500 text-slate-950 hover:brightness-110'
              }`}
            >
              {status.enabled ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
              {pending === 'start' || pending === 'stop'
                ? 'Working…'
                : status.enabled
                ? 'Pause Autopilot'
                : 'Start Autopilot'}
            </button>
            <button
              onClick={() => runAction('scan')}
              disabled={pending !== null}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold qm-elevated qm-text hover:border-[var(--qm-border-strong)] transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${pending === 'scan' || isFetching ? 'animate-spin text-emerald-400' : ''}`} />
              {pending === 'scan' ? 'Scanning…' : 'Scan Now'}
            </button>
          </div>
        }
      />

      {actionError && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{actionError}</span>
        </div>
      )}

      {/* Guard banner */}
      <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5 flex flex-col sm:flex-row gap-4">
        <div className="w-11 h-11 rounded-xl bg-emerald-500/15 flex items-center justify-center shrink-0">
          <ShieldCheck className="w-6 h-6 text-emerald-400" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-sm font-bold text-emerald-400">No trade until every confirmation agrees</h2>
          <p className="text-xs qm-text-secondary leading-relaxed">{status.guard}</p>
          <p className="text-[11px] qm-text-muted leading-relaxed">{status.disclaimer}</p>
        </div>
      </div>

      {/* KPI row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          label="Engine Status"
          value={
            <span className={status.enabled ? 'text-emerald-400' : 'text-amber-400'}>
              {status.enabled ? 'ACTIVE' : 'PAUSED'}
            </span>
          }
          icon={<Bot className={`w-4 h-4 ${status.enabled ? 'text-emerald-400' : 'text-amber-400'}`} />}
          trend={{
            text: status.running ? 'Loop running' : status.enabled ? 'Starting…' : 'Halted',
            positive: status.running,
            neutral: !status.running,
          }}
          subtext={`${status.mode} · ${status.scan_count} scans`}
          highlight={status.running}
        />
        <StatCard
          label="Confluence Required"
          value={`${config.min_confluence_pct.toFixed(0)}%`}
          icon={<Lock className="w-4 h-4 text-emerald-400" />}
          trend={{
            text: config.min_confluence_pct >= 100 ? 'Every check locked' : 'Threshold mode',
            positive: config.min_confluence_pct >= 100,
          }}
          subtext={`${config.timeframe} candles · ${config.watchlist.length} symbols`}
        />
        <StatCard
          label="Autopilot Trades"
          value={`${status.trades_opened} / ${status.trades_closed}`}
          icon={<Target className="w-4 h-4 text-cyan-400" />}
          subtext="Opened / closed (paper)"
        />
        <StatCard
          label="Open P&L (Autopilot)"
          value={
            <span className={openPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {openPnl >= 0 ? '+' : ''}${openPnl.toFixed(2)}
            </span>
          }
          icon={<TrendingUp className="w-4 h-4 text-emerald-400" />}
          trend={{
            text: `${status.positions.length} open`,
            positive: openPnl >= 0,
            neutral: status.positions.length === 0,
          }}
          subtext={`Next scan ${formatTime(status.next_scan_at)}`}
        />
      </div>

      {/* Gates */}
      <SectionCard
        title="Live Confluence Gates"
        subtitle="Each row is an independent confirmation. A single red mandatory row vetoes the entry."
        icon={<ListChecks className="w-4 h-4 text-emerald-400" />}
        actions={
          <div className="flex items-center gap-2 text-[11px] qm-text-muted font-mono">
            <span className={`w-2 h-2 rounded-full ${status.enabled ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
            Last scan {formatTime(status.last_scan_at)}
          </div>
        }
      >
        {!anyBuy && (
          <div className="mb-4 rounded-xl qm-elevated border border-[var(--qm-border)] px-4 py-3 text-[11.5px] qm-text-secondary leading-relaxed">
            <span className="font-semibold qm-text">No BUY yet — and that is normal.</span> The gate is designed to sit
            out most of the time. Sitting in cash while confirmations disagree is a valid, capital-preserving outcome,
            not a malfunction.
          </div>
        )}
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
          {sortedGates.map((gate) => (
            <GateCard key={gate.symbol} gate={gate} />
          ))}
        </div>
      </SectionCard>

      {/* Positions + journal */}
      <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
        <SectionCard
          title="Autopilot Positions"
          subtitle="Every position is protected by an ATR stop-loss and take-profit"
          icon={<Target className="w-4 h-4 text-cyan-400" />}
          className="xl:col-span-3"
        >
          {status.positions.length === 0 ? (
            <div className="rounded-xl qm-elevated px-4 py-8 text-center">
              <Gauge className="w-8 h-8 qm-text-muted mx-auto mb-2 opacity-50" />
              <p className="text-xs qm-text-muted">
                No autopilot positions open. The engine is waiting for a 100% confluence setup.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-left qm-text-muted border-b border-[var(--qm-border)]">
                    <th className="py-2 pr-3 font-semibold">Symbol</th>
                    <th className="py-2 pr-3 font-semibold text-right">Qty</th>
                    <th className="py-2 pr-3 font-semibold text-right">Entry</th>
                    <th className="py-2 pr-3 font-semibold text-right">Last</th>
                    <th className="py-2 pr-3 font-semibold text-right">Stop</th>
                    <th className="py-2 pr-3 font-semibold text-right">Target</th>
                    <th className="py-2 font-semibold text-right">Unrealized</th>
                  </tr>
                </thead>
                <tbody>
                  {status.positions.map((pos) => (
                    <tr key={pos.symbol} className="border-b border-[var(--qm-border)] last:border-0">
                      <td className="py-2.5 pr-3 font-mono font-bold qm-text">{pos.symbol}</td>
                      <td className="py-2.5 pr-3 text-right font-mono qm-text-secondary">{pos.quantity}</td>
                      <td className="py-2.5 pr-3 text-right font-mono qm-text-secondary">{pos.entry_price}</td>
                      <td className="py-2.5 pr-3 text-right font-mono qm-text">{pos.current_price}</td>
                      <td className="py-2.5 pr-3 text-right font-mono text-rose-400">{pos.stop_loss}</td>
                      <td className="py-2.5 pr-3 text-right font-mono text-emerald-400">{pos.take_profit}</td>
                      <td
                        className={`py-2.5 text-right font-mono font-semibold ${
                          pos.unrealized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {pos.unrealized_pnl >= 0 ? '+' : ''}${pos.unrealized_pnl.toFixed(2)} ({pos.unrealized_pnl_pct.toFixed(2)}%)
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        <SectionCard
          title="Decision Journal"
          subtitle="Entries, exits and risk vetoes"
          icon={<Activity className="w-4 h-4 text-emerald-400" />}
          className="xl:col-span-2"
        >
          {status.events.length === 0 ? (
            <p className="text-xs qm-text-muted">No events yet. The journal fills as the engine scans.</p>
          ) : (
            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {status.events.slice(0, 14).map((event) => (
                <div key={event.id} className="flex items-start gap-2 rounded-lg qm-elevated px-3 py-2">
                  <span
                    className={`mt-1 w-1.5 h-1.5 rounded-full shrink-0 ${
                      event.level === 'success'
                        ? 'bg-emerald-400'
                        : event.level === 'warning'
                        ? 'bg-amber-400'
                        : event.level === 'error'
                        ? 'bg-rose-400'
                        : 'bg-slate-400'
                    }`}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-[10px] qm-text-muted font-mono">
                      <Clock className="w-3 h-3" />
                      {formatTime(event.timestamp)}
                      {event.symbol && <span className="font-bold qm-text-secondary">{event.symbol}</span>}
                      <span className="uppercase tracking-wider">{event.kind}</span>
                    </div>
                    <p className="text-[11px] qm-text-secondary leading-snug mt-0.5 break-words">{event.message}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      {/* Risk config */}
      <SectionCard
        title="Risk Governor"
        subtitle="Even a perfect confluence setup cannot exceed these hard limits"
        icon={<Lock className="w-4 h-4 text-amber-400" />}
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {[
            { label: 'Risk / trade', value: `${config.risk_per_trade_pct}%`, icon: ShieldCheck },
            { label: 'Max position', value: `${config.max_position_pct}%`, icon: Zap },
            { label: 'Max positions', value: `${config.max_positions}`, icon: ListChecks },
            { label: 'Stop', value: `${config.stop_atr_mult}× ATR`, icon: XCircle },
            { label: 'Target', value: `${config.target_atr_mult}× ATR`, icon: CheckCircle2 },
            { label: 'Cooldown', value: `${config.cooldown_minutes}m`, icon: Clock },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.label} className="rounded-xl qm-elevated px-3 py-3">
                <div className="flex items-center gap-1.5 text-[10px] uppercase tracking-wider qm-text-muted">
                  <Icon className="w-3 h-3" />
                  {item.label}
                </div>
                <div className="mt-1 text-sm font-mono font-bold qm-text">{item.value}</div>
              </div>
            );
          })}
        </div>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-[11px] qm-text-muted font-mono">
          <span>Watchlist: {config.watchlist.join(' · ')}</span>
          <span>RSI band: {config.rsi_band}</span>
          <span>Volume ≥ {config.min_volume_ratio}× avg</span>
          <span>Sentiment ≥ {config.min_sentiment_score.toFixed(2)}</span>
          <span>Scan every {config.interval_seconds}s</span>
          <span>News sync {formatTime(status.news_last_sync_at)}</span>
        </div>
      </SectionCard>
    </div>
  );
};

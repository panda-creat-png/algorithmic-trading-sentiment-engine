import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Wallet,
  TrendingUp,
  DollarSign,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  BrainCircuit,
  Lightbulb,
  X,
  ChevronDown,
  ChevronUp,
  Sliders,
  Activity,
} from 'lucide-react';
import { api } from '../services/api';
import { useAppStore } from '../store/useAppStore';
import type { PortfolioOverview, TradeDiagnostic, PositionAnalysisResponse } from '../types';
import { PageHeader, StatCard, SectionCard } from '../components/ui/Primitives';

export const PortfolioSimulator: React.FC = () => {
  const queryClient = useQueryClient();
  const { setSelectedSymbol, setActiveTab } = useAppStore();

  const [activeTabSection, setActiveTabSection] = useState<'positions' | 'journal'>('positions');
  const [orderSymbol, setOrderSymbol] = useState<string>('NVDA');
  const [orderSide, setOrderSide] = useState<'buy' | 'sell'>('buy');
  const [orderQuantity, setOrderQuantity] = useState<number>(10);
  const [orderFeedback, setOrderFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [expandedTradeId, setExpandedTradeId] = useState<string | null>(null);
  const [analyzingSymbol, setAnalyzingSymbol] = useState<string | null>(null);
  const [positionDiagnosis, setPositionDiagnosis] = useState<PositionAnalysisResponse | null>(null);

  const { data: portfolio, isFetching, refetch } = useQuery<PortfolioOverview>({
    queryKey: ['portfolio-overview'],
    queryFn: api.getPortfolio,
    refetchInterval: 10000,
  });

  const { data: tradeDiagnostics = [], refetch: refetchDiagnostics } = useQuery<TradeDiagnostic[]>({
    queryKey: ['trade-diagnostics'],
    queryFn: api.getTradeDiagnostics,
    refetchInterval: 10000,
  });

  const { data: symbolQuote } = useQuery({
    queryKey: ['market-quote', orderSymbol],
    queryFn: () => api.getQuote(orderSymbol),
    staleTime: 15000,
  });

  const orderMutation = useMutation({
    mutationFn: (payload: { symbol: string; side: 'buy' | 'sell'; quantity: number }) =>
      api.executePaperOrder(payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ['portfolio-overview'] });
      queryClient.invalidateQueries({ queryKey: ['trade-diagnostics'] });
      setOrderFeedback({
        type: 'success',
        message: `Order filled: ${variables.side.toUpperCase()} ${variables.quantity} ${variables.symbol}`,
      });
      setTimeout(() => setOrderFeedback(null), 4000);
      if (variables.side.toLowerCase() === 'sell') {
        setActiveTabSection('journal');
      }
    },
    onError: (err: any) => {
      setOrderFeedback({
        type: 'error',
        message: err.response?.data?.detail || err.message || 'Order failed',
      });
      setTimeout(() => setOrderFeedback(null), 5000);
    },
  });

  const resetMutation = useMutation({
    mutationFn: api.resetPortfolio,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['portfolio-overview'] });
      queryClient.invalidateQueries({ queryKey: ['trade-diagnostics'] });
      setOrderFeedback({
        type: 'success',
        message: 'Paper portfolio reset to $100,000 liquid cash.',
      });
      setTimeout(() => setOrderFeedback(null), 4000);
    },
  });

  const handleExecuteOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (orderQuantity <= 0) return;
    orderMutation.mutate({
      symbol: orderSymbol,
      side: orderSide,
      quantity: orderQuantity,
    });
  };

  const handleAnalyzePosition = async (symbol: string) => {
    try {
      setAnalyzingSymbol(symbol);
      const res = await api.analyzePosition(symbol);
      setPositionDiagnosis(res);
    } catch (err: any) {
      console.error('Position analysis error:', err);
    } finally {
      setAnalyzingSymbol(null);
    }
  };

  const currentPrice = symbolQuote?.price ?? 100.0;
  const estimatedTotal = orderQuantity * currentPrice;

  const TRACKED_SYMBOLS = ['NVDA', 'AAPL', 'MSFT', 'BTC-USD', 'ETH-USD', 'TSLA'];
  const QUICK_QTYS = [1, 5, 10, 25, 50];

  const positions = portfolio?.positions || [];
  const totalEquity = portfolio?.total_equity || 100000;
  const cashBalance = portfolio?.cash_balance || 100000;
  const unrealizedPnl = portfolio?.unrealized_pnl || 0;
  const realizedPnl = portfolio?.realized_pnl || 0;
  const totalReturnPct = portfolio?.total_return_pct || 0;

  const positionsValue = totalEquity - cashBalance;
  const cashPct = Math.max(0, Math.min(100, (cashBalance / (totalEquity || 1)) * 100));
  const positionsPct = Math.max(0, Math.min(100, (positionsValue / (totalEquity || 1)) * 100));

  const totalTradesCount = tradeDiagnostics.length;
  const winTrades = tradeDiagnostics.filter((t) => t.outcome === 'WIN');
  const lossTrades = tradeDiagnostics.filter((t) => t.outcome === 'LOSS');
  const winRate = totalTradesCount > 0 ? (winTrades.length / totalTradesCount) * 100 : 0;
  const totalWinsDollar = winTrades.reduce((acc, t) => acc + t.realized_pnl, 0);
  const totalLossesDollar = Math.abs(lossTrades.reduce((acc, t) => acc + t.realized_pnl, 0));
  const profitFactor = totalLossesDollar > 0 ? totalWinsDollar / totalLossesDollar : totalWinsDollar > 0 ? 9.99 : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        section="Execution & Risk"
        title="Paper Portfolio & AI Trade Autopsy"
        description="Execute simulated market orders at live quotes, monitor mark-to-market P&L, and inspect AI trade attribution."
        badge="Persistent SQL Sandbox"
        badgeVariant="emerald"
        actions={
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                refetch();
                refetchDiagnostics();
              }}
              disabled={isFetching}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl qm-elevated hover:border-emerald-500/40 text-xs font-semibold qm-text transition-colors"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isFetching ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              onClick={() => {
                if (window.confirm('Reset paper portfolio to $100,000 cash balance?')) {
                  resetMutation.mutate();
                }
              }}
              disabled={resetMutation.isPending}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/12 border border-rose-500/30 text-xs font-semibold text-rose-400 hover:bg-rose-500/20 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset $100k</span>
            </button>
          </div>
        }
      />

      {/* Capital KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Total Equity"
          value={`$${totalEquity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          icon={<Wallet className="w-4 h-4 text-emerald-400" />}
          trend={{
            text: `${totalReturnPct >= 0 ? '+' : ''}${totalReturnPct.toFixed(2)}%`,
            positive: totalReturnPct >= 0,
          }}
          subtext="vs $100k start"
          highlight
        />

        <StatCard
          label="Liquid Cash"
          value={`$${cashBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          icon={<DollarSign className="w-4 h-4 text-cyan-400" />}
          trend={{ text: `${cashPct.toFixed(1)}% Free`, neutral: true }}
          subtext="Buying power"
        />

        <StatCard
          label="Unrealized P&L"
          value={
            <span className={unrealizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {unrealizedPnl >= 0
                ? `+$${unrealizedPnl.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                : `-$${Math.abs(unrealizedPnl).toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
            </span>
          }
          icon={<TrendingUp className="w-4 h-4 text-emerald-400" />}
          subtext={`${positions.length} open position${positions.length === 1 ? '' : 's'}`}
        />

        <StatCard
          label="Realized P&L"
          value={
            <span className={realizedPnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
              {realizedPnl >= 0
                ? `+$${realizedPnl.toLocaleString(undefined, { minimumFractionDigits: 2 })}`
                : `-$${Math.abs(realizedPnl).toLocaleString(undefined, { minimumFractionDigits: 2 })}`}
            </span>
          }
          icon={<ShieldCheck className="w-4 h-4 text-indigo-400" />}
          subtext={`${totalTradesCount} closed trade${totalTradesCount === 1 ? '' : 's'}`}
        />
      </div>

      {/* Capital Allocation Strip */}
      <div className="p-4 sm:p-5 rounded-2xl qm-surface space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-bold qm-text uppercase tracking-wider">Capital Allocation</span>
          <div className="flex items-center gap-4 font-mono tabular-nums">
            <span className="flex items-center gap-1.5 qm-text-secondary">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
              Invested ({positionsPct.toFixed(1)}%)
            </span>
            <span className="flex items-center gap-1.5 qm-text-secondary">
              <span className="w-2.5 h-2.5 rounded-full bg-cyan-500" />
              Liquid Cash ({cashPct.toFixed(1)}%)
            </span>
          </div>
        </div>
        <div className="w-full h-3 rounded-full qm-elevated overflow-hidden flex">
          <div
            style={{ width: `${positionsPct}%` }}
            className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-500"
          />
          <div
            style={{ width: `${cashPct}%` }}
            className="h-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-500"
          />
        </div>
      </div>

      {/* Main Grid: Order Ticket + Positions/Journal */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Order Ticket */}
        <SectionCard
          title="Order Ticket"
          subtitle="Instant paper execution at live quotes"
          icon={<Sliders className="w-4 h-4 text-emerald-400" />}
          className="h-fit"
        >
          <form onSubmit={handleExecuteOrder} className="space-y-4">
            <div className="space-y-2">
              <label className="text-xs font-semibold qm-text-muted block">Symbol</label>
              <div className="grid grid-cols-3 gap-1.5">
                {TRACKED_SYMBOLS.map((sym) => (
                  <button
                    key={sym}
                    type="button"
                    onClick={() => setOrderSymbol(sym)}
                    className={`py-2 px-2 rounded-xl text-xs font-mono font-bold transition-all ${
                      orderSymbol === sym
                        ? 'bg-emerald-500 text-slate-950 shadow-sm'
                        : 'qm-elevated qm-text-muted hover:qm-text'
                    }`}
                  >
                    {sym}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-xs font-semibold qm-text-muted block">Side</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setOrderSide('buy')}
                  className={`py-2.5 rounded-xl text-xs font-bold uppercase transition-all ${
                    orderSide === 'buy'
                      ? 'bg-emerald-500 text-slate-950 shadow-md'
                      : 'qm-elevated qm-text-muted hover:qm-text'
                  }`}
                >
                  Buy Long
                </button>
                <button
                  type="button"
                  onClick={() => setOrderSide('sell')}
                  className={`py-2.5 rounded-xl text-xs font-bold uppercase transition-all ${
                    orderSide === 'sell'
                      ? 'bg-rose-500 text-white shadow-md'
                      : 'qm-elevated qm-text-muted hover:qm-text'
                  }`}
                >
                  Sell / Close
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold qm-text-muted" htmlFor="order-qty">
                  Quantity (Shares / Units)
                </label>
                <div className="flex items-center gap-1">
                  {QUICK_QTYS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setOrderQuantity(q)}
                      className="px-1.5 py-0.5 rounded text-[11px] font-mono qm-elevated qm-text-muted hover:text-emerald-400"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
              <input
                id="order-qty"
                type="number"
                min="0.001"
                step="any"
                value={orderQuantity}
                onChange={(e) => setOrderQuantity(parseFloat(e.target.value) || 0)}
                className="w-full px-3.5 py-2.5 rounded-xl qm-input font-mono text-sm focus:outline-none focus:border-emerald-500"
                placeholder="10"
              />
            </div>

            <div className="p-3.5 rounded-xl qm-elevated text-xs font-mono tabular-nums space-y-2">
              <div className="flex items-center justify-between qm-text-muted">
                <span>Live Price ({orderSymbol})</span>
                <span className="qm-text font-semibold">${currentPrice.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between qm-text-muted">
                <span>Estimated Notional</span>
                <span className="text-emerald-400 font-bold text-sm">${estimatedTotal.toFixed(2)}</span>
              </div>
            </div>

            {orderFeedback && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
                  orderFeedback.type === 'success'
                    ? 'bg-emerald-500/12 border-emerald-500/30 text-emerald-400'
                    : 'bg-rose-500/12 border-rose-500/30 text-rose-400'
                }`}
              >
                {orderFeedback.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{orderFeedback.message}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={orderMutation.isPending || orderQuantity <= 0}
              className={`w-full py-3 rounded-xl text-xs font-bold uppercase transition-all shadow-md active:scale-95 disabled:opacity-50 ${
                orderSide === 'buy'
                  ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                  : 'bg-rose-500 hover:bg-rose-400 text-white'
              }`}
            >
              {orderMutation.isPending ? 'Routing Order...' : `Submit ${orderSide.toUpperCase()} Order`}
            </button>
          </form>
        </SectionCard>

        {/* Positions & Trade Autopsy */}
        <div className="lg:col-span-2 rounded-2xl qm-surface overflow-hidden">
          <div className="px-5 py-4 border-b border-[var(--qm-border)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 qm-elevated p-1 rounded-xl">
              <button
                onClick={() => setActiveTabSection('positions')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeTabSection === 'positions'
                    ? 'bg-emerald-500 text-slate-950 shadow-sm'
                    : 'qm-text-muted hover:qm-text'
                }`}
              >
                <Activity className="w-3.5 h-3.5" />
                <span>Open Positions ({positions.length})</span>
              </button>

              <button
                onClick={() => setActiveTabSection('journal')}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  activeTabSection === 'journal'
                    ? 'bg-cyan-500 text-slate-950 shadow-sm'
                    : 'qm-text-muted hover:qm-text'
                }`}
              >
                <BrainCircuit className="w-3.5 h-3.5" />
                <span>AI Trade Autopsy ({tradeDiagnostics.length})</span>
              </button>
            </div>

            <span className="text-xs qm-text-muted font-mono">
              {activeTabSection === 'positions' ? 'Live Mark-to-Market' : 'Post-Trade Attribution'}
            </span>
          </div>

          <div className="p-5">
            {activeTabSection === 'positions' && (
              <div>
                {positions.length === 0 ? (
                  <div className="py-12 text-center text-sm qm-text-muted">
                    No open positions yet. Submit a Buy order using the Order Ticket on the left.
                  </div>
                ) : (
                  <div className="overflow-x-auto -mx-5 -mb-5">
                    <table className="w-full text-left text-xs font-mono tabular-nums">
                      <thead>
                        <tr className="border-b border-[var(--qm-border)] qm-elevated qm-text-muted uppercase tracking-wider">
                          <th className="py-3 px-4">Symbol</th>
                          <th className="py-3 px-3">Qty</th>
                          <th className="py-3 px-3">Avg Entry</th>
                          <th className="py-3 px-3">Live Price</th>
                          <th className="py-3 px-3">Value</th>
                          <th className="py-3 px-3">Unrealized P&L</th>
                          <th className="py-3 px-3 text-center">AI Check</th>
                          <th className="py-3 px-4 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--qm-border)]">
                        {positions.map((pos) => {
                          const isWin = pos.unrealized_pnl >= 0;
                          return (
                            <tr key={pos.symbol} className="hover:bg-[var(--qm-surface-hover)] transition-colors">
                              <td className="py-3 px-4 font-bold qm-text">
                                <button
                                  onClick={() => {
                                    setSelectedSymbol(pos.symbol);
                                    setActiveTab('asset-details');
                                  }}
                                  className="hover:text-emerald-400 transition-colors"
                                >
                                  {pos.symbol}
                                </button>
                              </td>
                              <td className="py-3 px-3 qm-text-secondary">{pos.quantity}</td>
                              <td className="py-3 px-3 qm-text-secondary">${pos.average_entry_price.toFixed(2)}</td>
                              <td className="py-3 px-3 qm-text font-bold">${pos.current_price.toFixed(2)}</td>
                              <td className="py-3 px-3 qm-text">${pos.market_value.toFixed(2)}</td>
                              <td className={`py-3 px-3 font-bold ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                                <span className="inline-flex items-center gap-1">
                                  {isWin ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                                  {isWin ? `+$${pos.unrealized_pnl.toFixed(2)}` : `-$${Math.abs(pos.unrealized_pnl).toFixed(2)}`}
                                  <span className="opacity-80">({isWin ? `+${pos.unrealized_pnl_pct.toFixed(2)}%` : `${pos.unrealized_pnl_pct.toFixed(2)}%`})</span>
                                </span>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <button
                                  onClick={() => handleAnalyzePosition(pos.symbol)}
                                  disabled={analyzingSymbol === pos.symbol}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/12 hover:bg-indigo-500/20 text-indigo-400 border border-indigo-500/30 text-[11px] font-semibold transition-colors"
                                >
                                  <BrainCircuit className="w-3 h-3" />
                                  <span>{analyzingSymbol === pos.symbol ? 'Analyzing...' : 'Diagnose'}</span>
                                </button>
                              </td>
                              <td className="py-3 px-4 text-right">
                                <button
                                  onClick={() => {
                                    setOrderSymbol(pos.symbol);
                                    setOrderSide('sell');
                                    setOrderQuantity(pos.quantity);
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-rose-500/12 hover:bg-rose-500 hover:text-white text-rose-400 text-[11px] font-bold transition-colors"
                                >
                                  Close
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {activeTabSection === 'journal' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 rounded-xl qm-elevated text-xs font-mono tabular-nums">
                  <div>
                    <span className="qm-text-muted text-[11px] block">Win Rate</span>
                    <span className="text-emerald-400 font-bold text-base">{winRate.toFixed(1)}%</span>
                    <span className="text-[11px] qm-text-muted block">
                      {winTrades.length}W / {lossTrades.length}L
                    </span>
                  </div>
                  <div>
                    <span className="qm-text-muted text-[11px] block">Profit Factor</span>
                    <span className="text-cyan-400 font-bold text-base">{profitFactor.toFixed(2)}x</span>
                    <span className="text-[11px] qm-text-muted block">Gross Win / Loss</span>
                  </div>
                  <div>
                    <span className="qm-text-muted text-[11px] block">Top Win Driver</span>
                    <span className="text-emerald-400 font-bold text-xs block truncate">FinBERT Trend Align</span>
                    <span className="text-[11px] qm-text-muted block">Winning confluence</span>
                  </div>
                  <div>
                    <span className="qm-text-muted text-[11px] block">Top Loss Driver</span>
                    <span className="text-rose-400 font-bold text-xs block truncate">Overbought Entry</span>
                    <span className="text-[11px] qm-text-muted block">Risk timing mismatch</span>
                  </div>
                </div>

                {tradeDiagnostics.length === 0 ? (
                  <div className="py-10 text-center text-sm qm-text-muted">
                    No closed trades recorded yet. Close a position to generate its AI Trade Autopsy.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {tradeDiagnostics.map((trd) => {
                      const isWin = trd.outcome === 'WIN';
                      const isExpanded = expandedTradeId === trd.trade_id;

                      return (
                        <div
                          key={trd.trade_id}
                          className={`rounded-xl border transition-all qm-elevated ${
                            isWin ? 'border-emerald-500/30' : 'border-rose-500/30'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setExpandedTradeId(isExpanded ? null : trd.trade_id)}
                            className="w-full p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-left hover:bg-[var(--qm-surface-hover)] transition-colors rounded-xl"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold qm-text text-sm">{trd.symbol}</span>
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold uppercase border ${
                                  isWin
                                    ? 'bg-emerald-500/12 text-emerald-400 border-emerald-500/30'
                                    : 'bg-rose-500/12 text-rose-400 border-rose-500/30'
                                }`}
                              >
                                {isWin ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                                {isWin ? 'WIN' : 'LOSS'} ({isWin ? `+${trd.pnl_pct}%` : `${trd.pnl_pct}%`})
                              </span>
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-mono qm-surface qm-text-secondary">
                                Grade: <strong className={isWin ? 'text-emerald-400' : 'text-amber-400'}>{trd.execution_grade}</strong>
                              </span>
                              <span className="text-xs font-mono qm-text-muted">
                                {new Date(trd.exit_time).toLocaleDateString()}
                              </span>
                            </div>

                            <div className="flex items-center gap-3">
                              <div className="text-right font-mono tabular-nums">
                                <span className={`text-sm font-bold block ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                                  {isWin ? `+$${trd.realized_pnl.toFixed(2)}` : `-$${Math.abs(trd.realized_pnl).toFixed(2)}`}
                                </span>
                                <span className="text-[11px] qm-text-muted block">
                                  {trd.quantity} units @ ${trd.exit_price.toFixed(2)}
                                </span>
                              </div>
                              <span className="p-1.5 rounded-lg qm-surface qm-text-muted">
                                {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                              </span>
                            </div>
                          </button>

                          <div className="px-4 pb-3 flex items-start gap-2 text-xs">
                            <span className={`font-bold shrink-0 inline-flex items-center gap-1 ${isWin ? 'text-emerald-400' : 'text-rose-400'}`}>
                              {isWin ? <Lightbulb className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                              {isWin ? 'Why Won:' : 'Why Lost:'}
                            </span>
                            <span className="qm-text-secondary leading-relaxed">{trd.primary_reason}</span>
                          </div>

                          {isExpanded && (
                            <div className="px-4 pb-4 pt-3 border-t border-[var(--qm-border)] space-y-3">
                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                <div className="p-3 rounded-xl qm-surface space-y-1">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-cyan-400">
                                    <Sliders className="w-3.5 h-3.5" />
                                    <span>Technical Attribution</span>
                                  </div>
                                  <p className="text-xs qm-text-secondary leading-relaxed">{trd.technical_attribution}</p>
                                </div>
                                <div className="p-3 rounded-xl qm-surface space-y-1">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-indigo-400">
                                    <BrainCircuit className="w-3.5 h-3.5" />
                                    <span>FinBERT AI Sentiment</span>
                                  </div>
                                  <p className="text-xs qm-text-secondary leading-relaxed">{trd.sentiment_attribution}</p>
                                </div>
                                <div className="p-3 rounded-xl qm-surface space-y-1">
                                  <div className="flex items-center gap-1.5 text-xs font-bold text-amber-400">
                                    <ShieldCheck className="w-3.5 h-3.5" />
                                    <span>Risk &amp; Execution</span>
                                  </div>
                                  <p className="text-xs qm-text-secondary leading-relaxed">{trd.risk_attribution}</p>
                                </div>
                              </div>

                              <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-start gap-2.5">
                                <Lightbulb className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                                <div className="text-xs">
                                  <span className="font-bold text-emerald-400 block uppercase text-[11px] mb-0.5">
                                    Key Lesson Learned
                                  </span>
                                  <span className="qm-text-secondary leading-relaxed">{trd.recommendation}</span>
                                </div>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Position AI Diagnosis Modal */}
      {positionDiagnosis && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-xs p-4">
          <div className="w-full max-w-xl rounded-2xl qm-surface border border-[var(--qm-border-strong)] shadow-2xl p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-[var(--qm-border)] pb-3">
              <div className="flex items-center gap-2">
                <BrainCircuit className="w-5 h-5 text-indigo-400" />
                <h3 className="text-base font-bold qm-text font-mono">
                  AI Position Diagnosis: {positionDiagnosis.symbol}
                </h3>
              </div>
              <button
                onClick={() => setPositionDiagnosis(null)}
                className="p-1.5 rounded-lg qm-text-muted hover:qm-text hover:bg-[var(--qm-surface-hover)]"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-3 p-3.5 rounded-xl qm-elevated font-mono text-xs tabular-nums">
              <div>
                <span className="qm-text-muted text-[11px] block">Entry Price</span>
                <span className="qm-text font-bold">${positionDiagnosis.average_entry_price.toFixed(2)}</span>
              </div>
              <div>
                <span className="qm-text-muted text-[11px] block">Live Price</span>
                <span className="qm-text font-bold">${positionDiagnosis.current_price.toFixed(2)}</span>
              </div>
              <div>
                <span className="qm-text-muted text-[11px] block">Unrealized P&amp;L</span>
                <span
                  className={`font-bold ${
                    positionDiagnosis.unrealized_pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {positionDiagnosis.unrealized_pnl >= 0 ? '+' : ''}${positionDiagnosis.unrealized_pnl.toFixed(2)} (
                  {positionDiagnosis.unrealized_pnl_pct.toFixed(2)}%)
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between p-3.5 rounded-xl bg-indigo-500/12 border border-indigo-500/30 text-xs">
              <span className="text-indigo-400 font-bold">Recommended Action</span>
              <span className="px-3 py-1 rounded-lg bg-indigo-500 text-white font-bold uppercase tracking-wider">
                {positionDiagnosis.action_advice}
              </span>
            </div>

            <div className="space-y-3 text-xs">
              <div className="p-3.5 rounded-xl qm-elevated space-y-1">
                <span className="text-[11px] font-bold qm-text-muted uppercase block">Assessment</span>
                <p className="qm-text leading-relaxed">{positionDiagnosis.current_diagnosis}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3.5 rounded-xl qm-elevated space-y-1">
                  <span className="text-[11px] font-bold text-cyan-400 uppercase block">Technical Status</span>
                  <p className="qm-text-secondary leading-relaxed">{positionDiagnosis.technical_status}</p>
                </div>
                <div className="p-3.5 rounded-xl qm-elevated space-y-1">
                  <span className="text-[11px] font-bold text-indigo-400 uppercase block">Sentiment Status</span>
                  <p className="qm-text-secondary leading-relaxed">{positionDiagnosis.sentiment_status}</p>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={() => setPositionDiagnosis(null)}
                className="px-5 py-2 rounded-xl qm-elevated hover:border-emerald-500/40 qm-text text-xs font-bold transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

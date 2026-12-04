import React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Brain,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  BarChart2,
  Sparkles,
  DollarSign,
  TrendingUp,
  Newspaper,
  ChevronRight,
  CandlestickChart,
  PlaySquare,
  Briefcase,
  Wallet,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { useHealth } from '../hooks/useHealth';
import { api } from '../services/api';
import { PageHeader, StatCard, SectionCard } from '../components/ui/Primitives';

const FALLBACK_NEWS = [
  {
    id: 1,
    title: 'NVIDIA expands AI infrastructure roadmap with next-gen Blackwell deployment',
    source: 'Bloomberg Quant',
    published_at: '2026-12-04T04:45:00Z',
  },
  {
    id: 2,
    title: 'Apple services division reports record quarterly revenue growth exceeding consensus',
    source: 'Reuters Financial',
    published_at: '2026-12-04T04:15:00Z',
  },
  {
    id: 3,
    title: 'Cloud capital expenditure guidance adjusted amid datacenter capacity planning',
    source: 'WSJ Markets',
    published_at: '2026-12-04T03:30:00Z',
  },
];

const normalizePct = (value: number | undefined, fallback: number): number => {
  if (value === undefined || Number.isNaN(value)) return fallback;
  return value <= 1.0 && value >= 0 ? Math.round(value * 1000) / 10 : Math.round(value * 10) / 10;
};

export const Overview: React.FC = () => {
  const { setSelectedSymbol, health, setActiveTab } = useAppStore();
  const { refetch: refetchHealth, isFetching: isHealthFetching } = useHealth();

  const { data: nvdaQuote } = useQuery({ queryKey: ['market-quote', 'NVDA'], queryFn: () => api.getQuote('NVDA'), staleTime: 15000 });
  const { data: aaplQuote } = useQuery({ queryKey: ['market-quote', 'AAPL'], queryFn: () => api.getQuote('AAPL'), staleTime: 15000 });
  const { data: msftQuote } = useQuery({ queryKey: ['market-quote', 'MSFT'], queryFn: () => api.getQuote('MSFT'), staleTime: 15000 });
  const { data: tslaQuote } = useQuery({ queryKey: ['market-quote', 'TSLA'], queryFn: () => api.getQuote('TSLA'), staleTime: 15000 });
  const { data: btcQuote } = useQuery({ queryKey: ['market-quote', 'BTC-USD'], queryFn: () => api.getQuote('BTC-USD'), staleTime: 15000 });
  const { data: ethQuote } = useQuery({ queryKey: ['market-quote', 'ETH-USD'], queryFn: () => api.getQuote('ETH-USD'), staleTime: 15000 });

  const { data: newsFeed } = useQuery({ queryKey: ['overview-news'], queryFn: () => api.getNews(undefined, 8), staleTime: 30000 });
  const { data: marketSentiment } = useQuery({ queryKey: ['market-sentiment-overview'], queryFn: api.getMarketSentiment, staleTime: 30000 });
  const { data: portfolio } = useQuery({ queryKey: ['portfolio-overview'], queryFn: api.getPortfolio, staleTime: 15000 });

  const MARKET_ASSETS = [
    { symbol: 'NVDA', name: 'NVIDIA Corp', quote: nvdaQuote, defaultPrice: 138.25, defaultChange: 4.82, assetClass: 'Equity' },
    { symbol: 'AAPL', name: 'Apple Inc', quote: aaplQuote, defaultPrice: 227.4, defaultChange: 1.15, assetClass: 'Equity' },
    { symbol: 'MSFT', name: 'Microsoft Corp', quote: msftQuote, defaultPrice: 422.8, defaultChange: -0.45, assetClass: 'Equity' },
    { symbol: 'TSLA', name: 'Tesla, Inc.', quote: tslaQuote, defaultPrice: 218.9, defaultChange: -2.3, assetClass: 'Equity' },
    { symbol: 'BTC-USD', name: 'Bitcoin USD', quote: btcQuote, defaultPrice: 66420.0, defaultChange: 3.2, assetClass: 'Crypto' },
    { symbol: 'ETH-USD', name: 'Ethereum USD', quote: ethQuote, defaultPrice: 2640.0, defaultChange: 2.1, assetClass: 'Crypto' },
  ];

  const sortedByChange = [...MARKET_ASSETS].sort((a, b) => {
    const chgA = a.quote?.change_percent ?? a.defaultChange;
    const chgB = b.quote?.change_percent ?? b.defaultChange;
    return chgB - chgA;
  });

  const topGainers = sortedByChange.slice(0, 3);
  const topLosers = sortedByChange.slice(-3).reverse();
  const newsItems = newsFeed && newsFeed.length > 0 ? newsFeed : FALLBACK_NEWS;

  const bullishScore = normalizePct(marketSentiment?.bullish_index, 62.0);
  const bearishScore = normalizePct(marketSentiment?.bearish_index, 18.0);
  const neutralScore = normalizePct(marketSentiment?.neutral_index, 20.0);

  const totalEquity = portfolio?.total_equity ?? 100000;
  const cashBalance = portfolio?.cash_balance ?? 100000;
  const returnPct = portfolio?.total_return_pct ?? 0;
  const positionsCount = portfolio?.positions?.length ?? 0;

  const handleSelectAsset = (sym: string) => {
    setSelectedSymbol(sym);
    setActiveTab('asset-details');
  };

  return (
    <div className="space-y-7">
      <PageHeader
        section="Executive Overview"
        title="Command Center"
        description="Live market quotes, FinBERT AI sentiment regime, and paper portfolio telemetry in one clear view."
        badge={health?.status === 'ok' ? 'All Systems Online' : 'Live Terminal'}
        badgeVariant={health?.status === 'ok' ? 'emerald' : 'cyan'}
        actions={
          <button
            onClick={() => refetchHealth()}
            disabled={isHealthFetching}
            className="flex items-center gap-2 px-4 py-2 rounded-xl qm-elevated hover:border-emerald-500/40 text-xs font-semibold qm-text transition-all active:scale-95"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isHealthFetching ? 'animate-spin text-emerald-400' : 'text-emerald-400'}`} />
            <span>Sync Live Feeds</span>
          </button>
        }
      />

      {/* Top 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Paper Portfolio Equity"
          value={`$${totalEquity.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          icon={<DollarSign className="w-4 h-4 text-emerald-400" />}
          trend={{
            text: `${returnPct >= 0 ? '+' : ''}${returnPct.toFixed(2)}%`,
            positive: returnPct >= 0,
          }}
          subtext={`${positionsCount} active position${positionsCount === 1 ? '' : 's'}`}
          highlight
        />

        <StatCard
          label="Available Buying Power"
          value={`$${cashBalance.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
          icon={<Wallet className="w-4 h-4 text-cyan-400" />}
          trend={{
            text: `${((cashBalance / (totalEquity || 1)) * 100).toFixed(0)}% Liquid`,
            neutral: true,
          }}
          subtext="Simulated USD balance"
        />

        <StatCard
          label="AI Sentiment Regime"
          value={<span className="capitalize">{marketSentiment?.overall_sentiment ?? 'Bullish'}</span>}
          icon={<Brain className="w-4 h-4 text-indigo-400" />}
          trend={{
            text: `${bullishScore.toFixed(1)}% Bullish`,
            positive: bullishScore >= bearishScore,
          }}
          subtext="ProsusAI/finbert NLP"
        />

        <StatCard
          label="Data & Execution Engine"
          value={health?.status === 'ok' ? 'Connected' : 'Ready'}
          icon={<Activity className="w-4 h-4 text-emerald-400" />}
          trend={{
            text: `DB ${health?.database.latency_ms ?? '--'}ms`,
            positive: true,
          }}
          subtext="WebSocket L1 + Yahoo Feeds"
        />
      </div>

      {/* Quick Action Workflow Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <button
          onClick={() => setActiveTab('asset-details')}
          className="p-4 rounded-2xl qm-surface hover:border-emerald-500/40 text-left transition-all group flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center shrink-0">
              <CandlestickChart className="w-5 h-5 text-emerald-400" />
            </div>
            <div>
              <div className="text-sm font-bold qm-text group-hover:text-emerald-400 transition-colors">
                Open Live Charts
              </div>
              <div className="text-xs qm-text-muted mt-0.5">
                Inspect WebSocket ticks & technical indicators
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 qm-text-muted group-hover:text-emerald-400 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        <button
          onClick={() => setActiveTab('backtesting')}
          className="p-4 rounded-2xl qm-surface hover:border-cyan-500/40 text-left transition-all group flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/12 border border-cyan-500/25 flex items-center justify-center shrink-0">
              <PlaySquare className="w-5 h-5 text-cyan-400" />
            </div>
            <div>
              <div className="text-sm font-bold qm-text group-hover:text-cyan-400 transition-colors">
                Backtest Modern Strategies
              </div>
              <div className="text-xs qm-text-muted mt-0.5">
                Test VWAP Reclaim, SMC Sweep, Supertrend & more
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 qm-text-muted group-hover:text-cyan-400 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>

        <button
          onClick={() => setActiveTab('portfolio-simulator')}
          className="p-4 rounded-2xl qm-surface hover:border-indigo-500/40 text-left transition-all group flex items-center justify-between gap-4"
        >
          <div className="flex items-center gap-3.5">
            <div className="w-10 h-10 rounded-xl bg-indigo-500/12 border border-indigo-500/25 flex items-center justify-center shrink-0">
              <Briefcase className="w-5 h-5 text-indigo-400" />
            </div>
            <div>
              <div className="text-sm font-bold qm-text group-hover:text-indigo-400 transition-colors">
                Paper Trade & Autopsy
              </div>
              <div className="text-xs qm-text-muted mt-0.5">
                Execute simulated orders with AI trade diagnostics
              </div>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 qm-text-muted group-hover:text-indigo-400 group-hover:translate-x-0.5 transition-all shrink-0" />
        </button>
      </div>

      {/* Live Watchlist Grid */}
      <SectionCard
        title="Tracked Market Watchlist"
        subtitle="Click any asset card to open its interactive candlestick terminal"
        icon={<BarChart2 className="w-4 h-4 text-emerald-400" />}
        actions={
          <button
            onClick={() => setActiveTab('market-explorer')}
            className="text-xs font-semibold text-emerald-400 hover:text-emerald-300 flex items-center gap-1"
          >
            <span>View Full Directory</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        }
      >
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {MARKET_ASSETS.map((asset) => {
            const price = asset.quote?.price ?? asset.defaultPrice;
            const change = asset.quote?.change_percent ?? asset.defaultChange;
            const isPositive = change >= 0;
            return (
              <button
                key={asset.symbol}
                onClick={() => handleSelectAsset(asset.symbol)}
                className="p-4 rounded-xl qm-elevated hover:border-emerald-500/40 text-left transition-all hover:-translate-y-0.5 group"
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold qm-text text-xs font-mono group-hover:text-emerald-400 transition-colors">
                    {asset.symbol}
                  </span>
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-semibold qm-text-muted border border-[var(--qm-border)]">
                    {asset.assetClass}
                  </span>
                </div>
                <div className="text-lg font-bold qm-text font-mono tabular-nums mt-2">
                  ${price.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div
                  className={`text-xs font-mono tabular-nums font-semibold mt-1.5 flex items-center gap-0.5 ${
                    isPositive ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {isPositive ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
                  <span>{isPositive ? `+${change.toFixed(2)}%` : `${change.toFixed(2)}%`}</span>
                </div>
              </button>
            );
          })}
        </div>
      </SectionCard>

      {/* Bottom Analytical Trio */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Market Movers */}
        <SectionCard
          title="Top Market Movers"
          subtitle="24h performance leaders & laggards"
          icon={<TrendingUp className="w-4 h-4 text-emerald-400" />}
        >
          <div className="space-y-4">
            <div className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-400">
                Top Gainers
              </div>
              {topGainers.map((asset) => {
                const price = asset.quote?.price ?? asset.defaultPrice;
                const chg = asset.quote?.change_percent ?? asset.defaultChange;
                return (
                  <button
                    key={asset.symbol}
                    onClick={() => handleSelectAsset(asset.symbol)}
                    className="w-full p-3 rounded-xl qm-elevated hover:border-emerald-500/40 flex items-center justify-between transition-colors text-left"
                  >
                    <div>
                      <span className="font-bold qm-text text-xs font-mono">{asset.symbol}</span>
                      <span className="text-xs qm-text-muted block">{asset.name}</span>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xs font-semibold qm-text">${price.toFixed(2)}</div>
                      <div className="text-xs font-bold text-emerald-400">+{chg.toFixed(2)}%</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2 pt-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                Weakest Performers
              </div>
              {topLosers.map((asset) => {
                const price = asset.quote?.price ?? asset.defaultPrice;
                const chg = asset.quote?.change_percent ?? asset.defaultChange;
                return (
                  <button
                    key={asset.symbol}
                    onClick={() => handleSelectAsset(asset.symbol)}
                    className="w-full p-3 rounded-xl qm-elevated hover:border-rose-500/40 flex items-center justify-between transition-colors text-left"
                  >
                    <div>
                      <span className="font-bold qm-text text-xs font-mono">{asset.symbol}</span>
                      <span className="text-xs qm-text-muted block">{asset.name}</span>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-xs font-semibold qm-text">${price.toFixed(2)}</div>
                      <div className={`text-xs font-bold ${chg >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {chg >= 0 ? `+${chg.toFixed(2)}%` : `${chg.toFixed(2)}%`}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </SectionCard>

        {/* Sentiment Gauge */}
        <SectionCard
          title="FinBERT Sentiment Gauge"
          subtitle="Aggregated institutional news polarity"
          icon={<Brain className="w-4 h-4 text-indigo-400" />}
        >
          <div className="flex flex-col justify-between h-full space-y-6">
            <div className="p-4 rounded-xl qm-elevated text-center space-y-1">
              <div className="text-3xl font-extrabold text-emerald-400 font-mono tabular-nums">
                {bullishScore.toFixed(1)}% Bullish
              </div>
              <p className="text-xs qm-text-muted">
                Aggregated NLP polarity across tracked financial headlines
              </p>
            </div>

            <div className="space-y-4 font-mono text-xs">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-emerald-400 font-semibold">Bullish Weight</span>
                  <span className="qm-text font-bold tabular-nums">{bullishScore.toFixed(1)}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full qm-elevated overflow-hidden">
                  <div style={{ width: `${Math.min(100, bullishScore)}%` }} className="h-full bg-emerald-500 rounded-full" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-rose-400 font-semibold">Bearish Weight</span>
                  <span className="qm-text font-bold tabular-nums">{bearishScore.toFixed(1)}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full qm-elevated overflow-hidden">
                  <div style={{ width: `${Math.min(100, bearishScore)}%` }} className="h-full bg-rose-500 rounded-full" />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="qm-text-muted font-semibold">Neutral Weight</span>
                  <span className="qm-text font-bold tabular-nums">{neutralScore.toFixed(1)}%</span>
                </div>
                <div className="w-full h-2.5 rounded-full qm-elevated overflow-hidden">
                  <div style={{ width: `${Math.min(100, neutralScore)}%` }} className="h-full bg-slate-500 rounded-full" />
                </div>
              </div>
            </div>

            <button
              onClick={() => setActiveTab('ai-insights')}
              className="w-full py-2.5 rounded-xl qm-elevated hover:border-indigo-500/40 text-xs font-semibold text-indigo-400 transition-colors flex items-center justify-center gap-2"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Explore Sentiment Correlations →</span>
            </button>
          </div>
        </SectionCard>

        {/* Live Headlines */}
        <SectionCard
          title="Financial Headlines"
          subtitle="Latest FinBERT-scored news stream"
          icon={<Newspaper className="w-4 h-4 text-cyan-400" />}
          actions={
            <button
              onClick={() => setActiveTab('news-sentiment')}
              className="text-xs font-semibold text-cyan-400 hover:text-cyan-300"
            >
              All News →
            </button>
          }
        >
          <div className="space-y-3">
            {newsItems.slice(0, 4).map((item) => (
              <div key={item.id} className="p-3.5 rounded-xl qm-elevated space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-cyan-400">{item.source}</span>
                  <span className="qm-text-muted font-mono tabular-nums">
                    {new Date(item.published_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-xs sm:text-[13px] qm-text font-medium line-clamp-2 leading-relaxed">
                  {item.title}
                </p>
              </div>
            ))}
          </div>
        </SectionCard>
      </div>
    </div>
  );
};

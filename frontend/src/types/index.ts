// QuantMind AI - TypeScript Domain Interfaces

export type AssetClass = 'stock' | 'crypto' | 'forex';
export type SentimentType = 'positive' | 'negative' | 'neutral';
export type StrategyType =
  | 'vwap_reclaim'
  | 'smc_liquidity_sweep'
  | 'supertrend_adx'
  | 'ttm_squeeze'
  | 'zscore_stat_arb'
  | 'donchian_atr'
  | 'ai_sentiment_alpha';

export interface Asset {
  id: number;
  symbol: string;
  name: string;
  asset_class: AssetClass;
  exchange: string;
  currency: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Candle {
  timestamp: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  trades_count?: number;
  vwap?: number;
}

export interface MarketHistory {
  symbol: string;
  timeframe: string;
  source?: string;
  total_candles: number;
  candles: Candle[];
}

export interface MarketQuote {
  symbol: string;
  price: number;
  previous_close: number;
  change: number;
  change_percent: number;
  day_high: number;
  day_low: number;
  volume: number;
  year_high?: number;
  year_low?: number;
  currency: string;
  cached?: boolean;
  updated_at: string;
}

export interface MarketTick {
  type: 'tick';
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  change: number;
  change_percent: number;
  volume: number;
  timestamp: string;
}

export interface NewsArticle {
  id: number;
  title: string;
  url?: string;
  source: string;
  summary?: string;
  content?: string;
  published_at: string;
  author?: string;
}

export interface SentimentAnalysisResult {
  headline: string;
  symbol?: string;
  sentiment: SentimentType;
  positive_score: number;
  negative_score: number;
  neutral_score: number;
  confidence: number;
  relevance_score: number;
  model_name: string;
}

export interface MarketSentimentOverview {
  bullish_index: number;
  bearish_index: number;
  neutral_index: number;
  overall_sentiment: string;
  sentiment_trend: string;
  analyzed_headlines_count: number;
}

export interface Strategy {
  id: number;
  name: string;
  description?: string;
  strategy_type: StrategyType;
  is_active: boolean;
  parameters: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface BacktestMetrics {
  total_return?: number;
  cagr?: number;
  sharpe_ratio?: number;
  sortino_ratio?: number;
  max_drawdown?: number;
  calmar_ratio?: number;
  win_rate?: number;
  profit_factor?: number;
  total_trades: number;
  annualized_volatility?: number;
  exposure_time?: number;
  benchmark_return?: number;
}

export interface EquityPoint {
  timestamp: string;
  equity: number;
  cash: number;
  positions_value: number;
  position_size: number;
  unrealized_pnl: number;
  close: number;
}

export interface BacktestTrade {
  id: number;
  symbol: string;
  side: string;
  entry_time: string;
  exit_time: string;
  entry_price: number;
  exit_price: number;
  size: number;
  fee: number;
  slippage: number;
  realized_pnl: number;
  pnl_percentage: number;
  exit_reason: string;
}

export interface BacktestRun {
  id: number;
  strategy_id: number;
  asset_id: number;
  symbol?: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  start_date: string;
  end_date: string;
  timeframe: string;
  initial_capital: number;
  final_equity?: number;
  total_fees_paid?: number;
  metrics: BacktestMetrics;
  equity_curve?: EquityPoint[];
  trades?: BacktestTrade[];
  error_message?: string;
  created_at: string;
}

export interface Position {
  symbol: string;
  quantity: number;
  average_entry_price: number;
  current_price: number;
  market_value: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
}

export interface TradeDiagnostic {
  trade_id: string;
  symbol: string;
  side: string;
  quantity: number;
  entry_price: number;
  exit_price: number;
  realized_pnl: number;
  pnl_pct: number;
  outcome: 'WIN' | 'LOSS' | 'BREAKEVEN';
  entry_time: string;
  exit_time: string;
  primary_reason: string;
  technical_attribution: string;
  sentiment_attribution: string;
  risk_attribution: string;
  execution_grade: string;
  recommendation: string;
}

export interface PositionAnalysisResponse {
  symbol: string;
  current_price: number;
  average_entry_price: number;
  unrealized_pnl: number;
  unrealized_pnl_pct: number;
  status: 'PROFITABLE' | 'UNDERWATER' | 'NEUTRAL';
  current_diagnosis: string;
  technical_status: string;
  sentiment_status: string;
  action_advice: string;
}

export interface PortfolioOverview {
  total_equity: number;
  cash_balance: number;
  unrealized_pnl: number;
  realized_pnl: number;
  total_return_pct: number;
  positions: Position[];
  recent_trades?: TradeDiagnostic[];
  timestamp: string;
}

export interface ServiceStatus {
  status: string;
  latency_ms?: number;
  database_type?: string;
  backend?: string;
  note?: string;
  error?: string;
}

export interface HealthResponse {
  status: 'ok' | 'degraded' | 'critical';
  timestamp: string;
  version: string;
  environment: string;
  database: ServiceStatus;
  redis: ServiceStatus;
  meta: Record<string, any>;
}

export type NavTab = 
  | 'overview'
  | 'market-explorer'
  | 'asset-details'
  | 'news-sentiment'
  | 'ai-insights'
  | 'strategy-builder'
  | 'backtesting'
  | 'portfolio-simulator'
  | 'performance-analytics'
  | 'settings';


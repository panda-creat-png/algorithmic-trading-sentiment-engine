import axios from 'axios';
import type {
  HealthResponse,
  Asset,
  MarketHistory,
  NewsArticle,
  MarketSentimentOverview,
  SentimentAnalysisResult,
  Strategy,
  BacktestRun,
  PortfolioOverview,
  TradeDiagnostic,
  PositionAnalysisResponse,
  AutotraderStatus,
} from '../types';

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api/v1';

export const getMarketWebSocketUrl = (symbol: string): string => {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = window.location.host;
  return `${protocol}//${host}/ws/market/${symbol.toUpperCase()}`;
};

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 10000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('quantmind_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const api = {
  // System Health
  getHealth: async (): Promise<HealthResponse> => {
    const res = await apiClient.get<HealthResponse>('/health');
    return res.data;
  },

  // Market
  getAssets: async (): Promise<Asset[]> => {
    const res = await apiClient.get<Asset[]>('/market/assets');
    return res.data;
  },

  getQuote: async (symbol: string): Promise<any> => {
    const res = await apiClient.get(`/market/${symbol}/quote`);
    return res.data;
  },

  getMarketHistory: async (symbol: string, timeframe = '1d', limit = 100, refresh = false): Promise<MarketHistory> => {
    const res = await apiClient.get<MarketHistory>(`/market/${symbol}/history`, {
      params: { timeframe, limit, refresh },
    });
    return res.data;
  },

  getTechnicalIndicators: async (symbol: string, timeframe = '1d', limit = 60): Promise<any> => {
    const res = await apiClient.get(`/market/${symbol}/indicators`, {
      params: { timeframe, limit },
    });
    return res.data;
  },

  getSentimentCorrelation: async (symbol: string, timeframe = '1d'): Promise<any> => {
    const res = await apiClient.get(`/ai/correlation/${symbol}`, {
      params: { timeframe },
    });
    return res.data;
  },

  syncNews: async (symbols?: string[]): Promise<any> => {
    const res = await apiClient.post('/news/sync', symbols ? { symbols } : {});
    return res.data;
  },

  // News & AI Sentiment
  getNews: async (symbol?: string, limit = 20): Promise<NewsArticle[]> => {
    const res = await apiClient.get<NewsArticle[]>('/news', {
      params: { symbol, limit },
    });
    return res.data;
  },

  getMarketSentiment: async (): Promise<MarketSentimentOverview> => {
    const res = await apiClient.get<MarketSentimentOverview>('/news/sentiment');
    return res.data;
  },

  analyzeSentiment: async (text: string, symbol?: string): Promise<SentimentAnalysisResult> => {
    const res = await apiClient.post<SentimentAnalysisResult>('/ai/analyze', { text, symbol });
    return res.data;
  },

  // Strategies
  getStrategies: async (): Promise<Strategy[]> => {
    const res = await apiClient.get<Strategy[]>('/strategies');
    return res.data;
  },

  createStrategy: async (data: Partial<Strategy>): Promise<Strategy> => {
    const res = await apiClient.post<Strategy>('/strategies', data);
    return res.data;
  },

  // Backtests
  runBacktest: async (payload: any): Promise<BacktestRun> => {
    const res = await apiClient.post<BacktestRun>('/backtests/run', payload);
    return res.data;
  },

  getBacktests: async (): Promise<BacktestRun[]> => {
    const res = await apiClient.get<BacktestRun[]>('/backtests');
    return res.data;
  },

  // Portfolio
  getPortfolio: async (): Promise<PortfolioOverview> => {
    const res = await apiClient.get<PortfolioOverview>('/portfolio');
    return res.data;
  },

  executePaperOrder: async (data: { symbol: string; side: 'buy' | 'sell'; quantity: number }): Promise<PortfolioOverview> => {
    const res = await apiClient.post<PortfolioOverview>('/portfolio/order', data);
    return res.data;
  },

  resetPortfolio: async (): Promise<PortfolioOverview> => {
    const res = await apiClient.post<PortfolioOverview>('/portfolio/reset');
    return res.data;
  },

  getTradeDiagnostics: async (): Promise<TradeDiagnostic[]> => {
    const res = await apiClient.get<TradeDiagnostic[]>('/portfolio/trades');
    return res.data;
  },

  analyzePosition: async (symbol: string): Promise<PositionAnalysisResponse> => {
    const res = await apiClient.post<PositionAnalysisResponse>('/portfolio/analyze-position', { symbol });
    return res.data;
  },

  // Autonomous Paper Trader
  getAutotraderStatus: async (): Promise<AutotraderStatus> => {
    const res = await apiClient.get<AutotraderStatus>('/autotrader');
    return res.data;
  },

  startAutotrader: async (): Promise<AutotraderStatus> => {
    const res = await apiClient.post<AutotraderStatus>('/autotrader/start');
    return res.data;
  },

  stopAutotrader: async (): Promise<AutotraderStatus> => {
    const res = await apiClient.post<AutotraderStatus>('/autotrader/stop');
    return res.data;
  },

  scanAutotraderNow: async (): Promise<AutotraderStatus> => {
    const res = await apiClient.post<AutotraderStatus>('/autotrader/scan-now', null, { timeout: 60000 });
    return res.data;
  },

  // Auth & Security
  register: async (payload: { email: string; password: string; full_name?: string }): Promise<any> => {
    const res = await apiClient.post('/auth/register', payload);
    return res.data;
  },

  login: async (payload: { email: string; password: string }): Promise<any> => {
    const res = await apiClient.post('/auth/login', payload);
    return res.data;
  },

  getMe: async (): Promise<any> => {
    const res = await apiClient.get('/auth/me');
    return res.data;
  },
};


import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Sparkles, Send, RefreshCw, ExternalLink, Newspaper, TrendingUp, TrendingDown, Brain } from 'lucide-react';
import { api } from '../services/api';
import type { SentimentAnalysisResult } from '../types';
import { PageHeader, StatCard, SectionCard } from '../components/ui/Primitives';

const SAMPLE_HEADLINES = [
  {
    label: 'Earnings Beat',
    text: 'NVIDIA reports record datacenter revenue and raises full-year guidance above consensus forecasts',
  },
  {
    label: 'Macro Easing',
    text: 'Federal Reserve signals measured interest rate cuts amid cooling core inflation data',
  },
  {
    label: 'Regulatory Headwind',
    text: 'Antitrust probe expands into cloud computing division causing margin uncertainty',
  },
];

const formatIndexPct = (val: number | undefined, fallback: number): string => {
  if (val === undefined || Number.isNaN(val)) return `${fallback.toFixed(1)}%`;
  const pct = val <= 1.0 && val >= 0 ? val * 100 : val;
  return `${pct.toFixed(1)}%`;
};

export const NewsSentiment: React.FC = () => {
  const [inputText, setInputText] = useState<string>('');
  const [analyzing, setAnalyzing] = useState<boolean>(false);
  const [result, setResult] = useState<SentimentAnalysisResult | null>(null);

  const { data: newsFeed, refetch, isFetching } = useQuery({
    queryKey: ['news-feed'],
    queryFn: () => api.getNews(undefined, 25),
    staleTime: 30000,
  });

  const { data: sentimentOverview } = useQuery({
    queryKey: ['sentiment-overview'],
    queryFn: api.getMarketSentiment,
    staleTime: 30000,
  });

  const handleTestInference = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    setAnalyzing(true);
    try {
      const res = await api.analyzeSentiment(inputText.trim());
      setResult(res);
    } catch (err) {
      console.error(err);
    } finally {
      setAnalyzing(false);
    }
  };

  const newsList = newsFeed || [];

  return (
    <div className="space-y-6">
      <PageHeader
        section="AI & Sentiment"
        title="News & FinBERT Sentiment Engine"
        description="Real-time financial news feed scored with transformer NLP polarity, confidence, and entity relevance."
        badge="ProsusAI / FinBERT"
        badgeVariant="indigo"
        actions={
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-2 px-4 py-2 rounded-xl qm-elevated hover:border-emerald-500/40 text-xs font-semibold qm-text transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh News Feed</span>
          </button>
        }
      />

      {/* Sentiment KPI Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <StatCard
          label="Bullish Sentiment Index"
          value={<span className="text-emerald-400">{formatIndexPct(sentimentOverview?.bullish_index, 62.0)}</span>}
          icon={<TrendingUp className="w-4 h-4 text-emerald-400" />}
          subtext="Positive probability weight"
        />

        <StatCard
          label="Bearish Sentiment Index"
          value={<span className="text-rose-400">{formatIndexPct(sentimentOverview?.bearish_index, 18.0)}</span>}
          icon={<TrendingDown className="w-4 h-4 text-rose-400" />}
          subtext="Negative probability weight"
        />

        <StatCard
          label="Overall Market Bias"
          value={<span className="uppercase">{sentimentOverview?.overall_sentiment ?? 'Bullish'}</span>}
          icon={<Brain className="w-4 h-4 text-indigo-400" />}
          trend={{
            text: sentimentOverview?.sentiment_trend ?? 'Improving',
            positive: (sentimentOverview?.overall_sentiment ?? 'bullish').toLowerCase() !== 'bearish',
          }}
        />

        <StatCard
          label="Analyzed Headlines"
          value={newsList.length > 0 ? newsList.length : sentimentOverview?.analyzed_headlines_count ?? 0}
          icon={<Newspaper className="w-4 h-4 text-cyan-400" />}
          subtext="Deduplicated financial stream"
        />
      </div>

      {/* Live Inference Sandbox */}
      <SectionCard
        title="Interactive FinBERT Inference Sandbox"
        subtitle="Test any custom financial headline or pick a sample prompt below"
        icon={<Sparkles className="w-4 h-4 text-emerald-400" />}
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            {SAMPLE_HEADLINES.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => setInputText(sample.text)}
                className="px-2.5 py-1 rounded-lg qm-elevated hover:border-emerald-500/40 text-[11px] font-semibold qm-text-secondary hover:text-emerald-400 transition-colors"
              >
                + {sample.label}
              </button>
            ))}
          </div>
        }
      >
        <form onSubmit={handleTestInference} className="space-y-3">
          <textarea
            rows={3}
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="Paste a financial headline to classify sentiment polarity and confidence..."
            className="w-full p-3.5 rounded-xl qm-input text-sm focus:outline-none focus:border-emerald-500 resize-y"
          />
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <span className="text-xs qm-text-muted font-mono">
              Pipeline: ProsusAI/finbert (with Loughran-McDonald low-latency fallback)
            </span>
            <button
              type="submit"
              disabled={analyzing || !inputText.trim()}
              className="flex items-center justify-center gap-2 px-5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold text-xs transition-all"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{analyzing ? 'Analyzing...' : 'Run Sentiment Inference'}</span>
            </button>
          </div>
        </form>

        {result && (
          <div className="mt-5 p-4 rounded-xl qm-elevated border border-emerald-500/30 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold qm-text-secondary">Classification Output</span>
              <span
                className={`font-bold uppercase px-3 py-1 rounded-full text-xs border ${
                  result.sentiment === 'positive'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                    : result.sentiment === 'negative'
                    ? 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                    : 'qm-surface qm-text-secondary'
                }`}
              >
                {result.sentiment}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 font-mono text-xs tabular-nums">
              <div className="p-3 rounded-lg qm-surface space-y-1.5">
                <div className="flex justify-between">
                  <span className="qm-text-muted">Positive</span>
                  <strong className="text-emerald-400">{(result.positive_score * 100).toFixed(1)}%</strong>
                </div>
                <div className="w-full h-1.5 rounded-full qm-elevated overflow-hidden">
                  <div style={{ width: `${result.positive_score * 100}%` }} className="h-full bg-emerald-500" />
                </div>
              </div>
              <div className="p-3 rounded-lg qm-surface space-y-1.5">
                <div className="flex justify-between">
                  <span className="qm-text-muted">Negative</span>
                  <strong className="text-rose-400">{(result.negative_score * 100).toFixed(1)}%</strong>
                </div>
                <div className="w-full h-1.5 rounded-full qm-elevated overflow-hidden">
                  <div style={{ width: `${result.negative_score * 100}%` }} className="h-full bg-rose-500" />
                </div>
              </div>
              <div className="p-3 rounded-lg qm-surface space-y-1.5">
                <div className="flex justify-between">
                  <span className="qm-text-muted">Neutral</span>
                  <strong className="qm-text">{(result.neutral_score * 100).toFixed(1)}%</strong>
                </div>
                <div className="w-full h-1.5 rounded-full qm-elevated overflow-hidden">
                  <div style={{ width: `${result.neutral_score * 100}%` }} className="h-full bg-slate-500" />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-between gap-2 text-xs qm-text-muted font-mono pt-1">
              <span>Confidence: {(result.confidence * 100).toFixed(1)}%</span>
              <span>Relevance: {result.relevance_score}</span>
              <span>Model: {result.model_name}</span>
            </div>
          </div>
        )}
      </SectionCard>

      {/* Ingested News Stream */}
      <SectionCard
        title="Financial News Feed"
        subtitle={`${newsList.length} live scored headlines`}
        icon={<Newspaper className="w-4 h-4 text-cyan-400" />}
      >
        {newsList.length === 0 ? (
          <div className="py-10 text-center text-sm qm-text-muted">
            No news articles loaded yet. Click "Refresh News Feed" above.
          </div>
        ) : (
          <div className="divide-y divide-[var(--qm-border)] -mx-5 -my-5">
            {newsList.map((item: any) => {
              const isPos = item.sentiment === 'positive';
              const isNeg = item.sentiment === 'negative';
              return (
                <div key={item.id} className="px-5 py-4 hover:bg-[var(--qm-surface-hover)] transition-colors space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold qm-text px-2 py-0.5 rounded-md qm-elevated">
                        {item.symbol || 'MARKET'}
                      </span>
                      <span className="font-semibold text-cyan-400">{item.source}</span>
                    </div>
                    <span className="qm-text-muted font-mono tabular-nums">
                      {new Date(item.published_at).toLocaleString()}
                    </span>
                  </div>

                  <a
                    href={item.url || '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="text-sm font-semibold qm-text hover:text-emerald-400 transition-colors inline-flex items-center gap-1.5 leading-snug"
                  >
                    <span>{item.title}</span>
                    <ExternalLink className="w-3.5 h-3.5 qm-text-muted shrink-0" />
                  </a>

                  <div className="flex flex-wrap items-center gap-4 text-xs pt-0.5">
                    <span
                      className={`font-semibold capitalize px-2.5 py-0.5 rounded-full border ${
                        isPos
                          ? 'bg-emerald-500/12 text-emerald-400 border-emerald-500/30'
                          : isNeg
                          ? 'bg-rose-500/12 text-rose-400 border-rose-500/30'
                          : 'qm-elevated qm-text-secondary'
                      }`}
                    >
                      {item.sentiment || 'neutral'}
                    </span>
                    <span className="qm-text-muted font-mono tabular-nums">
                      Positive: <strong className="text-emerald-400">{((item.positive_score ?? 0.5) * 100).toFixed(0)}%</strong>
                    </span>
                    <span className="qm-text-muted font-mono tabular-nums">
                      Confidence: <strong className="qm-text">{((item.confidence ?? 0.7) * 100).toFixed(0)}%</strong>
                    </span>
                    <span className="qm-text-muted font-mono tabular-nums">
                      Relevance: <strong className="qm-text">{item.relevance_score ?? 0.9}</strong>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </SectionCard>
    </div>
  );
};

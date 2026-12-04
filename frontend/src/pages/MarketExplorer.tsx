import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Search, RefreshCw, CandlestickChart, PlaySquare, Globe } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { api } from '../services/api';
import type { Asset } from '../types';
import { PageHeader, SectionCard } from '../components/ui/Primitives';

const FALLBACK_ASSETS: Asset[] = [
  { id: 1, symbol: 'NVDA', name: 'NVIDIA Corporation', asset_class: 'stock', exchange: 'NASDAQ', currency: 'USD', is_active: true, created_at: '', updated_at: '' },
  { id: 2, symbol: 'AAPL', name: 'Apple Inc.', asset_class: 'stock', exchange: 'NASDAQ', currency: 'USD', is_active: true, created_at: '', updated_at: '' },
  { id: 3, symbol: 'MSFT', name: 'Microsoft Corporation', asset_class: 'stock', exchange: 'NASDAQ', currency: 'USD', is_active: true, created_at: '', updated_at: '' },
  { id: 4, symbol: 'GOOGL', name: 'Alphabet Inc.', asset_class: 'stock', exchange: 'NASDAQ', currency: 'USD', is_active: true, created_at: '', updated_at: '' },
  { id: 5, symbol: 'AMZN', name: 'Amazon.com Inc.', asset_class: 'stock', exchange: 'NASDAQ', currency: 'USD', is_active: true, created_at: '', updated_at: '' },
  { id: 6, symbol: 'TSLA', name: 'Tesla, Inc.', asset_class: 'stock', exchange: 'NASDAQ', currency: 'USD', is_active: true, created_at: '', updated_at: '' },
  { id: 7, symbol: 'BTC-USD', name: 'Bitcoin USD', asset_class: 'crypto', exchange: 'CRYPTO', currency: 'USD', is_active: true, created_at: '', updated_at: '' },
  { id: 8, symbol: 'ETH-USD', name: 'Ethereum USD', asset_class: 'crypto', exchange: 'CRYPTO', currency: 'USD', is_active: true, created_at: '', updated_at: '' },
];

export const MarketExplorer: React.FC = () => {
  const { setSelectedSymbol, setActiveTab } = useAppStore();
  const [filterClass, setFilterClass] = useState<'all' | 'stock' | 'crypto'>('all');
  const [query, setQuery] = useState<string>('');

  const { data: assetsData, refetch, isFetching } = useQuery({
    queryKey: ['tracked-assets'],
    queryFn: api.getAssets,
    staleTime: 60000,
  });

  const assets: Asset[] = assetsData && assetsData.length > 0 ? assetsData : FALLBACK_ASSETS;

  const filtered = assets.filter((a) => {
    if (filterClass !== 'all' && a.asset_class !== filterClass) return false;
    if (
      query &&
      !a.symbol.toLowerCase().includes(query.toLowerCase()) &&
      !a.name.toLowerCase().includes(query.toLowerCase())
    ) {
      return false;
    }
    return true;
  });

  const handleOpenChart = (sym: string) => {
    setSelectedSymbol(sym);
    setActiveTab('asset-details');
  };

  const handleOpenBacktest = (sym: string) => {
    setSelectedSymbol(sym);
    setActiveTab('backtesting');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        section="Markets"
        title="Market Explorer"
        description="Browse all tracked institutional US equities and crypto pairs with instant access to live charts and backtesting."
        badge={`${assets.length} Tracked Assets`}
        badgeVariant="emerald"
        actions={
          <button
            onClick={() => refetch()}
            disabled={isFetching}
            className="flex items-center gap-2 px-4 py-2 rounded-xl qm-elevated hover:border-emerald-500/40 text-xs font-semibold qm-text transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isFetching ? 'animate-spin' : ''}`} />
            <span>Refresh Directory</span>
          </button>
        }
      />

      <SectionCard
        title="Tracked Securities Directory"
        subtitle={`Showing ${filtered.length} of ${assets.length} active instruments`}
        icon={<Globe className="w-4 h-4 text-emerald-400" />}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-60">
              <Search className="w-4 h-4 qm-text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter by ticker or name..."
                aria-label="Filter market symbols"
                className="w-full pl-9 pr-3 py-1.5 rounded-xl qm-input text-xs focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div className="flex items-center qm-elevated p-1 rounded-xl text-xs">
              {([
                { id: 'all', label: 'All' },
                { id: 'stock', label: 'Equities' },
                { id: 'crypto', label: 'Crypto' },
              ] as const).map((cls) => (
                <button
                  key={cls.id}
                  onClick={() => setFilterClass(cls.id)}
                  className={`px-3 py-1 rounded-lg font-semibold transition-all ${
                    filterClass === cls.id
                      ? 'bg-emerald-500 text-slate-950 shadow-sm'
                      : 'qm-text-muted hover:qm-text'
                  }`}
                >
                  {cls.label}
                </button>
              ))}
            </div>
          </div>
        }
      >
        <div className="overflow-x-auto -mx-5 -mb-5">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-[var(--qm-border)] qm-elevated text-xs uppercase tracking-wider qm-text-muted">
                <th className="py-3.5 px-5 font-semibold">Instrument</th>
                <th className="py-3.5 px-4 font-semibold">Asset Class</th>
                <th className="py-3.5 px-4 font-semibold">Exchange</th>
                <th className="py-3.5 px-4 font-semibold">Currency</th>
                <th className="py-3.5 px-4 font-semibold text-center">Feed Status</th>
                <th className="py-3.5 px-5 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--qm-border)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm qm-text-muted">
                    No instruments match "{query}". Try clearing the search filter.
                  </td>
                </tr>
              ) : (
                filtered.map((asset) => (
                  <tr key={asset.symbol} className="hover:bg-[var(--qm-surface-hover)] transition-colors">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center font-mono font-bold text-xs text-emerald-400 shrink-0">
                          {asset.symbol.slice(0, 3)}
                        </div>
                        <div>
                          <div className="font-mono font-bold qm-text text-sm">{asset.symbol}</div>
                          <div className="text-xs qm-text-muted">{asset.name}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <span className="px-2.5 py-1 rounded-lg text-xs capitalize font-semibold qm-elevated qm-text-secondary">
                        {asset.asset_class === 'stock' ? 'US Equity' : 'Crypto 24/7'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs qm-text-secondary">{asset.exchange}</td>
                    <td className="py-3.5 px-4 font-mono text-xs qm-text-muted">{asset.currency}</td>
                    <td className="py-3.5 px-4 text-center">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/12 text-emerald-400 border border-emerald-500/25">
                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                        Active
                      </span>
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          onClick={() => handleOpenBacktest(asset.symbol)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg qm-elevated hover:border-cyan-500/40 text-xs font-semibold qm-text-secondary hover:text-cyan-400 transition-colors"
                        >
                          <PlaySquare className="w-3.5 h-3.5" />
                          <span>Backtest</span>
                        </button>
                        <button
                          onClick={() => handleOpenChart(asset.symbol)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-colors"
                        >
                          <CandlestickChart className="w-3.5 h-3.5" />
                          <span>Live Chart</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  Bell,
  Sun,
  Moon,
  Database,
  Server,
  Zap,
  Menu,
  TrendingUp,
  CheckCircle2,
  AlertTriangle,
  XCircle,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import { useHealth } from '../../hooks/useHealth';

const QUICK_TICKERS = [
  { symbol: 'NVDA', name: 'NVIDIA Corp' },
  { symbol: 'AAPL', name: 'Apple Inc.' },
  { symbol: 'MSFT', name: 'Microsoft' },
  { symbol: 'GOOGL', name: 'Alphabet' },
  { symbol: 'AMZN', name: 'Amazon' },
  { symbol: 'TSLA', name: 'Tesla, Inc.' },
  { symbol: 'BTC-USD', name: 'Bitcoin USD' },
  { symbol: 'ETH-USD', name: 'Ethereum USD' },
];

export const TopNavbar: React.FC = () => {
  const {
    selectedSymbol,
    setSelectedSymbol,
    searchQuery,
    setSearchQuery,
    isDarkTheme,
    toggleTheme,
    health,
    currentUser,
    setActiveTab,
    setMobileNavOpen,
  } = useAppStore();

  useHealth();

  const [currentTimeUtc, setCurrentTimeUtc] = useState<string>('');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const [alertsOpen, setAlertsOpen] = useState<boolean>(false);
  const searchRef = useRef<HTMLDivElement>(null);
  const alertsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setCurrentTimeUtc(now.toUTCString().slice(17, 25) + ' UTC');
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchRef.current && !searchRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
      if (alertsRef.current && !alertsRef.current.contains(e.target as Node)) {
        setAlertsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSelectTicker = (symbol: string) => {
    setSelectedSymbol(symbol.trim().toUpperCase());
    setSearchQuery('');
    setSearchFocused(false);
    setActiveTab('asset-details');
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      handleSelectTicker(searchQuery);
    }
  };

  const filteredTickers = QUICK_TICKERS.filter(
    (t) =>
      !searchQuery.trim() ||
      t.symbol.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const renderStatusIcon = (status?: string) => {
    if (status === 'connected' || status === 'ok') {
      return <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />;
    }
    if (status === 'fallback_active' || status === 'degraded') {
      return <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />;
    }
    return <XCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />;
  };

  const getStatusLabel = (status?: string) => {
    if (status === 'connected' || status === 'ok') return 'Online';
    if (status === 'fallback_active' || status === 'degraded') return 'Fallback';
    return 'Offline';
  };

  return (
    <header className="h-16 border-b border-[var(--qm-border)] bg-[var(--qm-surface)] flex items-center justify-between px-4 sm:px-6 gap-3 z-30 shrink-0">
      {/* Left: Mobile Menu + Smart Ticker Search */}
      <div className="flex items-center gap-3 flex-1 min-w-0">
        <button
          onClick={() => setMobileNavOpen(true)}
          className="lg:hidden p-2 rounded-xl qm-elevated qm-text-secondary hover:qm-text transition-colors"
          aria-label="Open navigation menu"
        >
          <Menu className="w-5 h-5" />
        </button>

        <div ref={searchRef} className="relative w-full max-w-sm">
          <form onSubmit={handleSearchSubmit}>
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 qm-text-muted pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Jump to ticker (NVDA, AAPL, BTC-USD)..."
              aria-label="Search market symbol"
              className="w-full pl-9 pr-16 py-2 rounded-xl qm-input text-sm focus:outline-none focus:border-emerald-500 transition-colors"
            />
            <span className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 px-1.5 py-0.5 rounded text-[10px] font-mono qm-text-muted border border-[var(--qm-border)]">
              Enter
            </span>
          </form>

          {searchFocused && (
            <div className="absolute left-0 right-0 mt-2 rounded-xl qm-surface border border-[var(--qm-border-strong)] shadow-2xl py-1.5 z-50 max-h-72 overflow-y-auto">
              <div className="px-3 py-1 text-[11px] font-semibold uppercase tracking-wider qm-text-muted">
                Quick Ticker Switcher
              </div>
              {filteredTickers.map((t) => (
                <button
                  key={t.symbol}
                  type="button"
                  onClick={() => handleSelectTicker(t.symbol)}
                  className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[var(--qm-surface-hover)] transition-colors"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="font-mono font-bold text-xs qm-text px-2 py-0.5 rounded bg-emerald-500/12 text-emerald-400">
                      {t.symbol}
                    </span>
                    <span className="text-xs qm-text-secondary">{t.name}</span>
                  </div>
                  <span className="text-[11px] qm-text-muted">Open Chart →</span>
                </button>
              ))}
              {searchQuery.trim() && filteredTickers.length === 0 && (
                <button
                  type="button"
                  onClick={() => handleSelectTicker(searchQuery)}
                  className="w-full px-3 py-2.5 text-left text-xs text-emerald-400 hover:bg-[var(--qm-surface-hover)] font-medium"
                >
                  Load ticker <strong className="font-mono">{searchQuery.toUpperCase()}</strong> in Live Charts →
                </button>
              )}
            </div>
          )}
        </div>

        {/* Active Symbol Pill */}
        <button
          onClick={() => setActiveTab('asset-details')}
          className="hidden xl:flex items-center gap-2 px-3 py-1.5 rounded-xl qm-elevated hover:border-emerald-500/40 transition-colors shrink-0"
          title="Active Workspace Ticker — Click to view Live Chart"
        >
          <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
          <span className="text-xs qm-text-muted">Active:</span>
          <span className="text-xs font-mono font-bold qm-text">{selectedSymbol}</span>
        </button>
      </div>

      {/* Right: System Telemetry & Controls */}
      <div className="flex items-center gap-2.5 sm:gap-4 shrink-0">
        {/* Live UTC Clock & Market Pill */}
        <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full qm-elevated text-xs">
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <span className="font-semibold qm-text-secondary">LIVE</span>
          <span className="font-mono tabular-nums qm-text-muted">{currentTimeUtc}</span>
        </div>

        {/* Compact System Status Strip */}
        <div className="hidden xl:flex items-center gap-3 px-3 py-1.5 rounded-xl qm-elevated text-xs">
          <div className="flex items-center gap-1.5" title={`API: ${health?.status || 'Connecting'}`}>
            <Server className="w-3.5 h-3.5 qm-text-muted" />
            <span className="qm-text-muted">API</span>
            {renderStatusIcon(health?.status)}
          </div>
          <div className="w-px h-3.5 bg-[var(--qm-border)]" />
          <div
            className="flex items-center gap-1.5"
            title={`Database (${health?.database.latency_ms ?? '--'} ms)`}
          >
            <Database className="w-3.5 h-3.5 qm-text-muted" />
            <span className="qm-text-muted">DB</span>
            {renderStatusIcon(health?.database.status)}
          </div>
          <div className="w-px h-3.5 bg-[var(--qm-border)]" />
          <div
            className="flex items-center gap-1.5"
            title={`Cache: ${health?.redis.backend || 'Memory'}`}
          >
            <Zap className="w-3.5 h-3.5 qm-text-muted" />
            <span className="qm-text-muted">Cache</span>
            {renderStatusIcon(health?.redis.status)}
          </div>
        </div>

        {/* Theme Switcher */}
        <button
          onClick={toggleTheme}
          className="p-2.5 rounded-xl qm-elevated qm-text-secondary hover:qm-text transition-colors"
          title={isDarkTheme ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
          aria-label={isDarkTheme ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
        >
          {isDarkTheme ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
        </button>

        {/* System Diagnostics Popover */}
        <div ref={alertsRef} className="relative">
          <button
            onClick={() => setAlertsOpen(!alertsOpen)}
            className="relative p-2.5 rounded-xl qm-elevated qm-text-secondary hover:qm-text transition-colors"
            title="System Diagnostics & Feeds"
            aria-label="Toggle system diagnostics panel"
            aria-expanded={alertsOpen}
          >
            <Bell className="w-4 h-4" />
            <span
              className={`absolute top-2 right-2 w-2 h-2 rounded-full ${
                health?.status === 'ok' ? 'bg-emerald-500' : 'bg-amber-400'
              }`}
            />
          </button>

          {alertsOpen && (
            <div className="absolute right-0 mt-2 w-72 rounded-2xl qm-surface border border-[var(--qm-border-strong)] shadow-2xl p-4 space-y-3 z-50">
              <div className="flex items-center justify-between border-b border-[var(--qm-border)] pb-2">
                <span className="text-xs font-bold uppercase tracking-wider qm-text">
                  System Diagnostics
                </span>
                <span className="text-[11px] font-mono text-emerald-400">
                  {health?.environment || 'development'}
                </span>
              </div>

              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="qm-text-muted">FastAPI Engine</span>
                  <span className="flex items-center gap-1.5 font-medium qm-text">
                    {renderStatusIcon(health?.status)}
                    {getStatusLabel(health?.status)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="qm-text-muted">SQLite / Postgres</span>
                  <span className="flex items-center gap-1.5 font-medium qm-text font-mono">
                    {renderStatusIcon(health?.database.status)}
                    {health?.database.latency_ms !== undefined
                      ? `${health.database.latency_ms}ms`
                      : getStatusLabel(health?.database.status)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="qm-text-muted">Cache Layer</span>
                  <span className="flex items-center gap-1.5 font-medium qm-text">
                    {renderStatusIcon(health?.redis.status)}
                    {getStatusLabel(health?.redis.status)}
                  </span>
                </div>
              </div>

              <button
                onClick={() => {
                  setAlertsOpen(false);
                  setActiveTab('settings');
                }}
                className="w-full py-2 rounded-xl qm-elevated hover:border-emerald-500/40 text-xs font-semibold text-emerald-400 transition-colors"
              >
                Open Full Diagnostics →
              </button>
            </div>
          )}
        </div>

        {/* User Profile Pill */}
        <button
          onClick={() => setActiveTab('settings')}
          className="flex items-center gap-2.5 pl-2.5 border-l border-[var(--qm-border)] hover:opacity-90 transition-opacity text-left"
          title="Account & Security Settings"
        >
          <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-emerald-500 to-cyan-600 flex items-center justify-center text-xs font-bold text-white shadow-sm font-mono shrink-0">
            {currentUser?.full_name ? currentUser.full_name.slice(0, 2).toUpperCase() : 'QM'}
          </div>
          <div className="hidden xl:flex flex-col">
            <span className="text-xs font-semibold qm-text leading-tight">
              {currentUser?.full_name || 'Quant Desk'}
            </span>
            <span className="text-[11px] text-emerald-400 font-mono">
              {currentUser ? 'Authenticated' : 'Local Session'}
            </span>
          </div>
        </button>
      </div>
    </header>
  );
};

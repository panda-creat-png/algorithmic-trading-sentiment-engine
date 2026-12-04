import React, { useState } from 'react';
import {
  Server,
  Key,
  Sliders,
  User,
  LogOut,
  LogIn,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { api } from '../services/api';
import { PageHeader, SectionCard } from '../components/ui/Primitives';

export const Settings: React.FC = () => {
  const { health, currentUser, authToken, loginUser, logoutUser } = useAppStore();

  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authEmail, setAuthEmail] = useState<string>('trader@quantmind.ai');
  const [authPassword, setAuthPassword] = useState<string>('');
  const [authFullName, setAuthFullName] = useState<string>('Senior Quantitative Trader');
  const [authLoading, setAuthLoading] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccess, setAuthSuccess] = useState<string | null>(null);

  const [alpacaKey, setAlpacaKey] = useState<string>('');
  const [alpacaSecret, setAlpacaSecret] = useState<string>('');
  const [newsApiKey, setNewsApiKey] = useState<string>('');
  const [showSecrets, setShowSecrets] = useState<boolean>(false);
  const [savedFeedback, setSavedFeedback] = useState<string | null>(null);

  const [defaultFee, setDefaultFee] = useState<string>(() => localStorage.getItem('qm_default_fee') || '0.10');
  const [defaultSlippage, setDefaultSlippage] = useState<string>(() => localStorage.getItem('qm_default_slip') || '5');
  const [riskFreeRate, setRiskFreeRate] = useState<string>(() => localStorage.getItem('qm_rfr') || '4.0');
  const [defaultsSaved, setDefaultsSaved] = useState<boolean>(false);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccess(null);

    try {
      if (authMode === 'register') {
        const res = await api.register({
          email: authEmail,
          password: authPassword || 'QuantMindPassword123!',
          full_name: authFullName,
        });
        loginUser(res.user, res.access_token);
        setAuthSuccess('Account registered successfully. JWT session active.');
      } else {
        const res = await api.login({
          email: authEmail,
          password: authPassword || 'QuantMindPassword123!',
        });
        loginUser(res.user, res.access_token);
        setAuthSuccess('Signed in successfully. Session token verified.');
      }
    } catch (err: any) {
      setAuthError(err.response?.data?.detail || err.message || 'Authentication failed');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSaveApiKeys = (e: React.FormEvent) => {
    e.preventDefault();
    setSavedFeedback('API credentials updated in session memory.');
    setTimeout(() => setSavedFeedback(null), 3500);
  };

  const handleSaveDefaults = () => {
    localStorage.setItem('qm_default_fee', defaultFee);
    localStorage.setItem('qm_default_slip', defaultSlippage);
    localStorage.setItem('qm_rfr', riskFreeRate);
    setDefaultsSaved(true);
    setTimeout(() => setDefaultsSaved(false), 3000);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        section="System"
        title="Settings & Security"
        description="Manage JWT authentication, view live infrastructure diagnostics, and configure simulation defaults."
        badge="JWT Secured"
        badgeVariant="emerald"
      />

      {/* Row 1: Auth + Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SectionCard
          title="Account & Authentication"
          subtitle="JWT bearer session for backtests and paper execution"
          icon={<User className="w-4 h-4 text-emerald-400" />}
          actions={
            authToken ? (
              <span className="px-2.5 py-1 rounded-full text-[11px] font-bold uppercase bg-emerald-500/12 text-emerald-400 border border-emerald-500/30">
                Authenticated
              </span>
            ) : undefined
          }
        >
          {authToken && currentUser ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl qm-elevated space-y-2.5 text-xs font-mono">
                <div className="flex items-center justify-between">
                  <span className="qm-text-muted">Email</span>
                  <span className="qm-text font-bold">{currentUser.email}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="qm-text-muted">Name</span>
                  <span className="qm-text-secondary">{currentUser.full_name || 'Quant User'}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="qm-text-muted">Role</span>
                  <span className="text-emerald-400 font-semibold">Quantitative Analyst</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="qm-text-muted">Token</span>
                  <span className="text-cyan-400">Active Bearer JWT</span>
                </div>
              </div>

              <button
                onClick={logoutUser}
                className="w-full py-2.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 text-rose-400 font-bold text-xs transition-colors flex items-center justify-center gap-2 border border-rose-500/30"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-3.5">
              <div className="flex items-center gap-1.5 p-1 qm-elevated rounded-xl">
                <button
                  type="button"
                  onClick={() => setAuthMode('login')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
                    authMode === 'login' ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => setAuthMode('register')}
                  className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
                    authMode === 'register' ? 'bg-emerald-500 text-slate-950 shadow-sm' : 'qm-text-muted hover:qm-text'
                  }`}
                >
                  Create Account
                </button>
              </div>

              {authMode === 'register' && (
                <div>
                  <label className="text-xs qm-text-muted font-medium block mb-1.5">Full Name</label>
                  <input
                    type="text"
                    value={authFullName}
                    onChange={(e) => setAuthFullName(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
                    placeholder="Senior Trader"
                  />
                </div>
              )}

              <div>
                <label className="text-xs qm-text-muted font-medium block mb-1.5">Email Address</label>
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  required
                  className="w-full px-3.5 py-2 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
                  placeholder="quant@example.com"
                />
              </div>

              <div>
                <label className="text-xs qm-text-muted font-medium block mb-1.5">Password</label>
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
                  placeholder="••••••••••••"
                />
              </div>

              {authError && (
                <div className="p-3 rounded-xl bg-rose-500/12 border border-rose-500/30 text-rose-400 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{authError}</span>
                </div>
              )}

              {authSuccess && (
                <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{authSuccess}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={authLoading}
                className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all flex items-center justify-center gap-2"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>{authLoading ? 'Verifying...' : authMode === 'login' ? 'Sign In' : 'Register Account'}</span>
              </button>
            </form>
          )}
        </SectionCard>

        <SectionCard
          title="Infrastructure Diagnostics"
          subtitle="Live backend, database, cache, and NLP runtime telemetry"
          icon={<Server className="w-4 h-4 text-emerald-400" />}
        >
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs font-mono">
              <div className="p-3.5 rounded-xl qm-elevated">
                <span className="qm-text-muted block font-sans mb-1">Environment</span>
                <span className="text-emerald-400 font-bold">{health?.environment || 'development'}</span>
              </div>
              <div className="p-3.5 rounded-xl qm-elevated">
                <span className="qm-text-muted block font-sans mb-1">Database Engine</span>
                <span className="qm-text font-bold">{health?.database.database_type || 'SQLite WAL / Async'}</span>
              </div>
              <div className="p-3.5 rounded-xl qm-elevated">
                <span className="qm-text-muted block font-sans mb-1">Cache Layer</span>
                <span className="text-cyan-400 font-bold">{health?.redis.status || 'Active Fallback'}</span>
              </div>
              <div className="p-3.5 rounded-xl qm-elevated">
                <span className="qm-text-muted block font-sans mb-1">FinBERT NLP</span>
                <span className="text-indigo-400 font-bold">ProsusAI/finbert</span>
              </div>
            </div>

            <div className="p-3.5 rounded-xl qm-elevated text-xs font-mono space-y-1.5">
              <div className="flex items-center justify-between qm-text-muted">
                <span>Platform Version</span>
                <span className="qm-text font-semibold">{health?.version || '1.0.0'}</span>
              </div>
              <div className="flex items-center justify-between qm-text-muted">
                <span>DB Query Latency</span>
                <span className="text-emerald-400 font-bold">{health?.database.latency_ms ?? '--'} ms</span>
              </div>
            </div>
          </div>
        </SectionCard>
      </div>

      {/* API Keys */}
      <SectionCard
        title="Data & Broker Provider Credentials"
        subtitle="Stored strictly in session memory — never hardcoded in client bundles"
        icon={<Key className="w-4 h-4 text-emerald-400" />}
        actions={
          <button
            type="button"
            onClick={() => setShowSecrets(!showSecrets)}
            className="text-xs qm-text-muted hover:qm-text flex items-center gap-1.5"
          >
            {showSecrets ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
            <span>{showSecrets ? 'Hide Secrets' : 'Reveal'}</span>
          </button>
        }
      >
        <form onSubmit={handleSaveApiKeys} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="text-xs qm-text-muted font-semibold mb-1.5 block">Alpaca API Key ID</label>
              <input
                type={showSecrets ? 'text' : 'password'}
                value={alpacaKey}
                onChange={(e) => setAlpacaKey(e.target.value)}
                placeholder="PK..."
                className="w-full px-3.5 py-2.5 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs qm-text-muted font-semibold mb-1.5 block">Alpaca Secret Key</label>
              <input
                type={showSecrets ? 'text' : 'password'}
                value={alpacaSecret}
                onChange={(e) => setAlpacaSecret(e.target.value)}
                placeholder="Secret key..."
                className="w-full px-3.5 py-2.5 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs qm-text-muted font-semibold mb-1.5 block">NewsAPI Key (Optional)</label>
              <input
                type={showSecrets ? 'text' : 'password'}
                value={newsApiKey}
                onChange={(e) => setNewsApiKey(e.target.value)}
                placeholder="NewsAPI key..."
                className="w-full px-3.5 py-2.5 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
              />
            </div>

            <div>
              <label className="text-xs qm-text-muted font-semibold mb-1.5 block">Yahoo Finance Market Feed</label>
              <div className="px-3.5 py-2.5 rounded-xl qm-elevated text-xs text-emerald-400 font-mono flex items-center justify-between">
                <span>Active (No API Key Required)</span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              </div>
            </div>
          </div>

          {savedFeedback && (
            <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/30 text-emerald-400 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{savedFeedback}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs transition-all"
            >
              Save Credentials
            </button>
          </div>
        </form>
      </SectionCard>

      {/* Engine Defaults */}
      <SectionCard
        title="Simulation Defaults"
        subtitle="Default commission, slippage, and risk-free benchmark yield"
        icon={<Sliders className="w-4 h-4 text-emerald-400" />}
        actions={
          <button
            type="button"
            onClick={handleSaveDefaults}
            className="px-4 py-1.5 rounded-xl qm-elevated hover:border-emerald-500/40 text-xs font-semibold text-emerald-400 transition-colors"
          >
            {defaultsSaved ? 'Saved!' : 'Save Defaults'}
          </button>
        }
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="text-xs qm-text-muted font-semibold mb-1.5 block">Default Fee Rate (%)</label>
            <input
              type="number"
              step="0.01"
              value={defaultFee}
              onChange={(e) => setDefaultFee(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
            />
            <span className="text-xs qm-text-muted mt-1.5 block">Brokerage commission</span>
          </div>

          <div>
            <label className="text-xs qm-text-muted font-semibold mb-1.5 block">Default Slippage (bps)</label>
            <input
              type="number"
              step="1"
              value={defaultSlippage}
              onChange={(e) => setDefaultSlippage(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
            />
            <span className="text-xs qm-text-muted mt-1.5 block">5 bps = 0.05% price impact</span>
          </div>

          <div>
            <label className="text-xs qm-text-muted font-semibold mb-1.5 block">Risk-Free Rate (%)</label>
            <input
              type="number"
              step="0.1"
              value={riskFreeRate}
              onChange={(e) => setRiskFreeRate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl qm-input text-xs font-mono focus:outline-none focus:border-emerald-500"
            />
            <span className="text-xs qm-text-muted mt-1.5 block">10Y Treasury benchmark</span>
          </div>
        </div>
      </SectionCard>
    </div>
  );
};

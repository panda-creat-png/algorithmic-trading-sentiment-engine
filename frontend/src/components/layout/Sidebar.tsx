import React from 'react';
import {
  LayoutDashboard,
  Globe,
  CandlestickChart,
  Newspaper,
  BrainCircuit,
  Sliders,
  PlaySquare,
  Briefcase,
  BarChart3,
  Settings,
  ChevronLeft,
  ChevronRight,
  Activity,
  ShieldCheck,
  X,
  Bot,
} from 'lucide-react';
import { useAppStore } from '../../store/useAppStore';
import type { NavTab } from '../../types';

interface NavItem {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string;
}

interface NavGroup {
  title: string;
  items: NavItem[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    title: 'Markets',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'market-explorer', label: 'Market Explorer', icon: Globe },
      { id: 'asset-details', label: 'Live Charts', icon: CandlestickChart, badge: 'WS' },
    ],
  },
  {
    title: 'AI & Sentiment',
    items: [
      { id: 'news-sentiment', label: 'News & Sentiment', icon: Newspaper },
      { id: 'ai-insights', label: 'AI Correlations', icon: BrainCircuit, badge: 'FinBERT' },
    ],
  },
  {
    title: 'Quant Lab',
    items: [
      { id: 'strategy-builder', label: 'Strategy Library', icon: Sliders },
      { id: 'backtesting', label: 'Backtester', icon: PlaySquare },
    ],
  },
  {
    title: 'Execution & Risk',
    items: [
      { id: 'autopilot', label: 'Autopilot', icon: Bot, badge: 'AUTO' },
      { id: 'portfolio-simulator', label: 'Paper Portfolio', icon: Briefcase },
      { id: 'performance-analytics', label: 'Risk Analytics', icon: BarChart3 },
      { id: 'settings', label: 'Settings', icon: Settings },
    ],
  },
];

export const Sidebar: React.FC = () => {
  const {
    activeTab,
    setActiveTab,
    sidebarCollapsed,
    toggleSidebar,
    mobileNavOpen,
    setMobileNavOpen,
  } = useAppStore();

  const handleSelectTab = (tab: NavTab) => {
    setActiveTab(tab);
    setMobileNavOpen(false);
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const collapsed = isMobileDrawer ? false : sidebarCollapsed;

    return (
      <div className="flex flex-col h-full bg-[var(--qm-surface)] border-r border-[var(--qm-border)] select-none">
        {/* Brand Header */}
        <div
          className={`flex items-center h-16 border-b border-[var(--qm-border)] shrink-0 ${
            collapsed ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {collapsed ? (
            <button
              onClick={toggleSidebar}
              className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md hover:brightness-110 transition-all"
              title="Expand sidebar"
              aria-label="Expand navigation sidebar"
            >
              <Activity className="w-5 h-5" />
            </button>
          ) : (
            <>
              <button
                onClick={() => handleSelectTab('overview')}
                className="flex items-center gap-3 overflow-hidden text-left group"
              >
                <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-md shrink-0 group-hover:scale-105 transition-transform">
                  <Activity className="w-5 h-5" />
                </div>
                <div className="flex flex-col min-w-0">
                  <span className="font-extrabold tracking-tight qm-text text-[15px] leading-tight">
                    Quant<span className="text-emerald-400">Mind</span> AI
                  </span>
                  <span className="text-[11px] font-medium qm-text-muted tracking-wide">
                    Quant Terminal
                  </span>
                </div>
              </button>

              {isMobileDrawer ? (
                <button
                  onClick={() => setMobileNavOpen(false)}
                  className="p-2 rounded-lg qm-text-muted hover:qm-text hover:bg-[var(--qm-surface-hover)] transition-colors"
                  aria-label="Close navigation menu"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <button
                  onClick={toggleSidebar}
                  className="p-1.5 rounded-lg qm-text-muted hover:qm-text hover:bg-[var(--qm-surface-hover)] transition-colors"
                  title="Collapse sidebar"
                  aria-label="Collapse navigation sidebar"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>

        {/* Navigation Groups */}
        <nav className="flex-1 py-4 px-3 space-y-5 overflow-y-auto" aria-label="Main navigation">
          {NAV_GROUPS.map((group) => (
            <div key={group.title} className="space-y-1">
              {!collapsed && (
                <div className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider qm-text-muted">
                  {group.title}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleSelectTab(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    title={collapsed ? item.label : undefined}
                    className={`relative w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-all duration-150 ${
                      isActive
                        ? 'bg-[var(--qm-accent-soft)] text-emerald-400 font-semibold border border-emerald-500/25'
                        : 'qm-text-secondary hover:qm-text hover:bg-[var(--qm-surface-hover)] border border-transparent'
                    } ${collapsed ? 'justify-center px-2' : ''}`}
                  >
                    {isActive && !collapsed && (
                      <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-emerald-400" />
                    )}
                    <Icon
                      className={`w-[18px] h-[18px] shrink-0 ${
                        isActive ? 'text-emerald-400' : 'qm-text-muted'
                      }`}
                    />
                    {!collapsed && (
                      <div className="flex items-center justify-between flex-1 min-w-0">
                        <span className="truncate">{item.label}</span>
                        {item.badge && (
                          <span className="text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-md bg-emerald-500/15 text-emerald-400 border border-emerald-500/25">
                            {item.badge}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Status Card */}
        <div className="p-3 border-t border-[var(--qm-border)] shrink-0">
          {collapsed ? (
            <div className="flex flex-col items-center gap-2">
              <button
                onClick={toggleSidebar}
                className="p-2 rounded-lg qm-text-muted hover:qm-text hover:bg-[var(--qm-surface-hover)] transition-colors"
                title="Expand sidebar"
                aria-label="Expand sidebar"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div title="Paper Trading Sandbox Active" className="text-emerald-400 p-1">
                <ShieldCheck className="w-5 h-5" />
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-xl qm-elevated space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>Paper Trading Sandbox</span>
              </div>
              <p className="text-[11px] qm-text-muted leading-relaxed">
                Simulated execution environment. Zero real-money risk.
              </p>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 h-screen transition-all duration-200 z-30 ${
          sidebarCollapsed ? 'w-[74px]' : 'w-64'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Slide-Over Navigation Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
};

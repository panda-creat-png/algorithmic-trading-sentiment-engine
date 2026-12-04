import { create } from 'zustand';
import type { NavTab, HealthResponse } from '../types';

interface AppUser {
  id: number;
  email: string;
  full_name?: string;
  is_superuser?: boolean;
}

interface AppState {
  activeTab: NavTab;
  setActiveTab: (tab: NavTab) => void;
  
  selectedSymbol: string;
  setSelectedSymbol: (symbol: string) => void;

  selectedStrategyType: string;
  setSelectedStrategyType: (strategyType: string) => void;
  
  searchQuery: string;
  setSearchQuery: (query: string) => void;

  health: HealthResponse | null;
  setHealth: (health: HealthResponse | null) => void;
  
  isDarkTheme: boolean;
  toggleTheme: () => void;

  sidebarCollapsed: boolean;
  toggleSidebar: () => void;

  mobileNavOpen: boolean;
  setMobileNavOpen: (open: boolean) => void;

  currentUser: AppUser | null;
  authToken: string | null;
  loginUser: (user: AppUser, token: string) => void;
  logoutUser: () => void;
}

export const useAppStore = create<AppState>((set) => ({
  activeTab: 'overview',
  setActiveTab: (tab) => set({ activeTab: tab }),

  selectedSymbol: 'NVDA',
  setSelectedSymbol: (symbol) => set({ selectedSymbol: symbol.toUpperCase() }),

  selectedStrategyType: 'vwap_reclaim',
  setSelectedStrategyType: (selectedStrategyType) => set({ selectedStrategyType }),

  searchQuery: '',
  setSearchQuery: (query) => set({ searchQuery: query }),

  health: null,
  setHealth: (health) => set({ health }),

  isDarkTheme: typeof window !== 'undefined' ? localStorage.getItem('quantmind_theme') !== 'light' : true,
  toggleTheme: () =>
    set((state) => {
      const next = !state.isDarkTheme;
      if (typeof window !== 'undefined') {
        localStorage.setItem('quantmind_theme', next ? 'dark' : 'light');
      }
      return { isDarkTheme: next };
    }),

  sidebarCollapsed: false,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),

  mobileNavOpen: false,
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),

  currentUser: (() => {
    try {
      const u = localStorage.getItem('quantmind_user');
      return u ? JSON.parse(u) : null;
    } catch {
      return null;
    }
  })(),
  authToken: localStorage.getItem('quantmind_token') || null,
  loginUser: (user, token) => {
    localStorage.setItem('quantmind_token', token);
    localStorage.setItem('quantmind_user', JSON.stringify(user));
    set({ currentUser: user, authToken: token });
  },
  logoutUser: () => {
    localStorage.removeItem('quantmind_token');
    localStorage.removeItem('quantmind_user');
    set({ currentUser: null, authToken: null });
  },
}));


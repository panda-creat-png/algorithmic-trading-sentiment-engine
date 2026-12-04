import React, { useEffect } from 'react';
import { Sidebar } from '../components/layout/Sidebar';
import { TopNavbar } from '../components/layout/TopNavbar';
import { useAppStore } from '../store/useAppStore';

interface MainLayoutProps {
  children: React.ReactNode;
}

export const MainLayout: React.FC<MainLayoutProps> = ({ children }) => {
  const isDarkTheme = useAppStore((s) => s.isDarkTheme);

  useEffect(() => {
    const root = document.documentElement;
    if (isDarkTheme) {
      root.classList.remove('theme-light');
    } else {
      root.classList.add('theme-light');
    }
  }, [isDarkTheme]);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--qm-canvas)] text-[var(--qm-text)] transition-colors duration-200">
      <Sidebar />
      <div className="flex flex-col flex-1 min-w-0 h-screen overflow-hidden">
        <TopNavbar />
        <main className="flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6 lg:px-8 lg:py-7 bg-[var(--qm-canvas)]">
          <div className="max-w-[1440px] mx-auto w-full">{children}</div>
        </main>
      </div>
    </div>
  );
};

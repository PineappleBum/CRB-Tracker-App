import { Award, CalendarDays, ChevronDown, Lock, LogOut, Moon, Plus, Shield, Sun, Target, Trophy } from 'lucide-react';
import { User } from 'firebase/auth';
import { SeasonId } from '../data/seasonsData';
import { ComputedSeason } from '../utils/calculations';
import type { ThemeMode } from '../App';
import { OfflineIndicator, PWAInstallButton } from './PWAInstallButton';

export type MainTab = 'standings' | 'gameweeks' | 'cups' | 'predictions' | 'records';

interface NavigationShellProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  selectedSeason: SeasonId;
  allSeasonOrder: SeasonId[];
  seasonsById: Record<string, ComputedSeason>;
  onSeasonSelect: (season: SeasonId) => void;
  onOpenSeasonPicker: () => void;
  onOpenNewSeason: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  user: User | null;
  isAdmin: boolean;
  authBusy: boolean;
  authError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: MainTab; label: string; mobileLabel: string; icon: typeof Trophy }[] = [
  { id: 'standings', label: 'Standings', mobileLabel: 'Standings', icon: Trophy },
  { id: 'gameweeks', label: 'Gameweeks', mobileLabel: 'GWs', icon: CalendarDays },
  { id: 'cups', label: 'Cups', mobileLabel: 'Cups', icon: Shield },
  { id: 'predictions', label: 'Predictions', mobileLabel: 'Predict', icon: Target },
  { id: 'records', label: 'Records', mobileLabel: 'Records', icon: Award },
];

export function NavigationShell({
  activeTab,
  onTabChange,
  selectedSeason,
  allSeasonOrder,
  seasonsById,
  onSeasonSelect,
  onOpenSeasonPicker,
  onOpenNewSeason,
  theme,
  onToggleTheme,
  user,
  isAdmin,
  authBusy,
  authError,
  onSignIn,
  onSignOut,
  children,
}: NavigationShellProps) {
  const activeConfig = seasonsById[selectedSeason]?.config;
  const seasonLabel = activeConfig?.shortLabel ?? selectedSeason;
  const latestLabel = seasonsById[allSeasonOrder[0]]?.config.shortLabel ?? '26/27';
  const isDark = theme === 'dark';

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50 dark:bg-[#0B111E] text-slate-900 dark:text-slate-100 transition-colors">
      {/* Desktop Header */}
      <header className="hidden md:block sticky top-0 z-30 bg-white/95 dark:bg-[#0B111E]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => onTabChange('standings')}
            className="font-display text-2xl font-bold tracking-wide text-slate-900 dark:text-white whitespace-nowrap shrink-0 hover:text-emerald-600 dark:hover:text-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded"
          >
            CRB Draft Tracker
          </button>

          {/* Zone 2: 4 clean single-line navigation links */}
          <nav className="flex items-center gap-7" aria-label="Primary">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onTabChange(item.id)}
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded ${
                    active
                      ? 'text-slate-900 dark:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[15px] h-0.5 bg-emerald-600 dark:bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: Install App + Theme toggle + Season selector */}
          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              title={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-[#131C2E] text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/80 dark:hover:bg-slate-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onOpenSeasonPicker}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 font-semibold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-emerald-500 dark:hover:bg-emerald-400 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
            >
              <span className="font-mono-num">{seasonLabel}</span>
              <span>Season</span>
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Top Bar (48px height, sticky cap safe) */}
      <header className="md:hidden sticky top-0 z-30 bg-white/95 dark:bg-[#0B111E]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800/80 pt-safe">
        <div className="px-4 h-12 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onTabChange('standings')}
            className="font-display text-xl font-bold tracking-wide text-slate-900 dark:text-white whitespace-nowrap shrink-0 focus-visible:outline-none"
          >
            CRB Draft
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light theme' : 'Switch to dark theme'}
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white active:opacity-80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
            </button>
            <button
              type="button"
              onClick={onOpenSeasonPicker}
              aria-label={`Current season ${seasonLabel}, tap to switch season`}
              className="min-h-[44px] px-2.5 -mr-1 flex items-center gap-1 text-sm font-semibold text-emerald-700 dark:text-emerald-400 hover:text-emerald-600 dark:hover:text-emerald-300 active:opacity-80 transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 rounded-lg"
            >
              <span className="font-mono-num">{seasonLabel}</span>
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Desktop Quick Season Switcher Strip (Non-sticky workspace toolbar, hidden on Records) */}
      {activeTab !== 'records' && (
        <div className="hidden md:block border-b border-slate-200 dark:border-slate-800/60 bg-slate-100/80 dark:bg-[#0E1627]">
          <div className="max-w-7xl mx-auto px-6 py-2 flex items-center justify-between gap-4">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {allSeasonOrder.map((id) => {
                const active = id === selectedSeason;
                const label = seasonsById[id]?.config.shortLabel ?? id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSeasonSelect(id)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-md font-mono-num text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 ${
                      active
                        ? 'bg-white dark:bg-slate-800 text-emerald-700 dark:text-emerald-400 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white/60 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
              {isAdmin && (
                <button
                  type="button"
                  onClick={onOpenNewSeason}
                  className="min-h-[36px] px-3 py-1.5 ml-1 rounded-md border border-dashed border-emerald-500/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/10 text-xs font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Season</span>
                </button>
              )}
            </div>
            <span className="text-xs text-slate-600 dark:text-slate-400 whitespace-nowrap shrink-0">
              {activeConfig?.title ?? ''}
            </span>
          </div>
        </div>
      )}

      {/* Main Scrollable Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-4 md:pt-7 pb-24 md:pb-12 flex flex-col">
        <div className="flex-1">{children}</div>

        {/* Quiet Footer with Discreet Admin Sign-In */}
        <footer className="mt-10 pt-5 border-t border-slate-200 dark:border-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-500">
          <span>CRB Draft League · 18/19 – {latestLabel}</span>

          <div className="flex items-center flex-wrap gap-3">
            {authError && <span className="text-rose-600 dark:text-rose-400">{authError}</span>}
            {user ? (
              <div className="flex items-center gap-3">
                <span
                  className={
                    isAdmin
                      ? 'text-emerald-700 dark:text-emerald-400 font-medium'
                      : 'text-slate-600 dark:text-slate-400'
                  }
                >
                  {isAdmin ? `Admin (${user.email})` : `${user.email} · View only`}
                </span>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignOut}
                  className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors rounded-lg"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignIn}
                className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 transition-colors rounded-lg"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{authBusy ? 'Signing in...' : 'Admin Sign In'}</span>
              </button>
            )}
          </div>
        </footer>
      </main>

      {/* Mobile Fixed Bottom Tab Bar (56px height + safe area) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white/95 dark:bg-[#0B111E]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800/90 pb-safe"
      >
        <div className="grid grid-cols-5 h-14 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:bg-slate-100 dark:focus-visible:bg-slate-800/40 ${
                  active
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[10px] font-medium leading-none tracking-tight whitespace-nowrap">
                  {item.mobileLabel}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
      <OfflineIndicator />
    </div>
  );
}

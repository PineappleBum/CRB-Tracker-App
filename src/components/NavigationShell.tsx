import { Award, CalendarDays, ChevronDown, Lock, LogOut, Shield, Trophy } from 'lucide-react';
import { User } from 'firebase/auth';
import { SEASON_CONFIGS, SEASON_ORDER, SeasonId } from '../data/seasonsData';

export type MainTab = 'standings' | 'gameweeks' | 'cups' | 'records';

interface NavigationShellProps {
  activeTab: MainTab;
  onTabChange: (tab: MainTab) => void;
  selectedSeason: SeasonId;
  onSeasonSelect: (season: SeasonId) => void;
  onOpenSeasonPicker: () => void;
  user: User | null;
  isAdmin: boolean;
  authBusy: boolean;
  authError: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: MainTab; label: string; icon: typeof Trophy }[] = [
  { id: 'standings', label: 'Standings', icon: Trophy },
  { id: 'gameweeks', label: 'Gameweeks', icon: CalendarDays },
  { id: 'cups', label: 'Cups', icon: Shield },
  { id: 'records', label: 'Records', icon: Award },
];

export function NavigationShell({
  activeTab,
  onTabChange,
  selectedSeason,
  onSeasonSelect,
  onOpenSeasonPicker,
  user,
  isAdmin,
  authBusy,
  authError,
  onSignIn,
  onSignOut,
  children,
}: NavigationShellProps) {
  const seasonLabel = SEASON_CONFIGS[selectedSeason].shortLabel;

  return (
    <div className="min-h-dvh flex flex-col bg-[#0B111E] text-slate-100">
      {/* Desktop Header: strict 3-zone Top Bar Contract */}
      <header className="hidden md:block sticky top-0 z-30 bg-[#0B111E]/95 backdrop-blur-md border-b border-slate-800/80">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <button
            type="button"
            onClick={() => onTabChange('standings')}
            className="font-display text-2xl font-bold tracking-wide text-white whitespace-nowrap shrink-0 hover:text-emerald-400 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded"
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
                  className={`relative py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded ${
                    active ? 'text-white' : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span className="absolute left-0 right-0 -bottom-[15px] h-0.5 bg-emerald-400" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action (Season selector) */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={onOpenSeasonPicker}
              className="min-h-[40px] px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 hover:bg-emerald-400 active:scale-[0.98] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300"
            >
              <span className="font-mono-num">{seasonLabel}</span>
              <span>Season</span>
              <ChevronDown className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Top Bar (48px height, sticky cap safe) */}
      <header className="md:hidden sticky top-0 z-30 bg-[#0B111E]/95 backdrop-blur-md border-b border-slate-800/80 pt-safe">
        <div className="px-4 h-12 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => onTabChange('standings')}
            className="font-display text-xl font-bold tracking-wide text-white whitespace-nowrap shrink-0 focus-visible:outline-none"
          >
            CRB Draft
          </button>

          <button
            type="button"
            onClick={onOpenSeasonPicker}
            aria-label={`Current season ${seasonLabel}, tap to switch season`}
            className="min-h-[44px] px-3 -mr-1 flex items-center gap-1.5 text-sm font-semibold text-emerald-400 hover:text-emerald-300 active:opacity-80 transition-opacity whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-lg"
          >
            <span className="font-mono-num">{seasonLabel}</span>
            <ChevronDown className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Desktop Quick Season Switcher Strip (Non-sticky workspace toolbar, hidden on Records) */}
      {activeTab !== 'records' && (
        <div className="hidden md:block border-b border-slate-800/60 bg-[#0E1627]">
          <div className="max-w-7xl mx-auto px-6 py-2 flex items-center justify-between gap-4">
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
              {SEASON_ORDER.map((id) => {
                const active = id === selectedSeason;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSeasonSelect(id)}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-md font-mono-num text-xs font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                      active
                        ? 'bg-slate-800 text-emerald-400'
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/40'
                    }`}
                  >
                    {SEASON_CONFIGS[id].shortLabel}
                  </button>
                );
              })}
            </div>
            <span className="text-xs text-slate-400 whitespace-nowrap shrink-0">
              {SEASON_CONFIGS[selectedSeason].title}
            </span>
          </div>
        </div>
      )}

      {/* Main Scrollable Content Area */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 md:px-6 pt-4 md:pt-7 pb-24 md:pb-12 flex flex-col">
        <div className="flex-1">{children}</div>

        {/* Quiet Footer with Discreet Admin Sign-In */}
        <footer className="mt-10 pt-5 border-t border-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500">
          <span>CRB Draft League · 18/19 – 26/27</span>

          <div className="flex items-center flex-wrap gap-3">
            {authError && <span className="text-rose-400">{authError}</span>}
            {user ? (
              <div className="flex items-center gap-3">
                <span className={isAdmin ? 'text-emerald-400 font-medium' : 'text-slate-400'}>
                  {isAdmin ? `Admin (${user.email})` : `${user.email} · View only`}
                </span>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={onSignOut}
                  className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 text-slate-400 hover:text-white transition-colors rounded-lg"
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
                className="min-h-[36px] px-2.5 inline-flex items-center gap-1.5 text-slate-400 hover:text-slate-200 transition-colors rounded-lg"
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
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0B111E]/95 backdrop-blur-md border-t border-slate-800/90 pb-safe"
      >
        <div className="grid grid-cols-4 h-14 items-center">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onTabChange(item.id)}
                className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 transition-colors focus-visible:outline-none focus-visible:bg-slate-800/40 ${
                  active ? 'text-emerald-400' : 'text-slate-400 hover:text-slate-200'
                }`}
                aria-current={active ? 'page' : undefined}
              >
                <Icon className="w-5 h-5" strokeWidth={active ? 2.4 : 1.9} />
                <span className="text-[11px] font-medium leading-none tracking-tight whitespace-nowrap">
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

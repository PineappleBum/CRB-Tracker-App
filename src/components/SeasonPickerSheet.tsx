import { useEffect } from 'react';
import { Check, Lock, LogOut, X } from 'lucide-react';
import { User } from 'firebase/auth';
import { CUP_SEASONS, SEASON_ORDER, SeasonId } from '../data/seasonsData';
import { COMPUTED_SEASONS, ComputedSeason } from '../utils/calculations';

interface SeasonPickerSheetProps {
  open: boolean;
  selectedSeason: SeasonId;
  liveSeason2627: ComputedSeason;
  user: User | null;
  isAdmin: boolean;
  authBusy: boolean;
  onSelect: (season: SeasonId) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onClose: () => void;
}

export function SeasonPickerSheet({
  open,
  selectedSeason,
  liveSeason2627,
  user,
  isAdmin,
  authBusy,
  onSelect,
  onSignIn,
  onSignOut,
  onClose,
}: SeasonPickerSheetProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end md:items-center justify-center bg-black/60 dark:bg-black/70 backdrop-blur-sm animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Select Season"
    >
      <div
        className="w-full md:max-w-md max-h-[85dvh] flex flex-col bg-white dark:bg-[#11192B] border-t md:border border-slate-200 dark:border-slate-800 rounded-t-3xl md:rounded-2xl shadow-2xl animate-sheet-up overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile drag handle */}
        <div className="md:hidden pt-3 pb-1 flex justify-center">
          <div className="w-10 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700" />
        </div>

        {/* Sheet Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-200 dark:border-slate-800/80">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-wide text-slate-900 dark:text-white leading-none">
              Select Season
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              9 seasons · 2018/19 to 2026/27
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close season picker"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Season List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80 dark:divide-slate-800/60">
          {SEASON_ORDER.map((id) => {
            const season = id === '2627' ? liveSeason2627 : COMPUTED_SEASONS[id];
            const isSelected = id === selectedSeason;
            const leader = [...season.managers].sort((a, b) => a.rank - b.rank)[0];
            const hasCups = Boolean(CUP_SEASONS[id]);
            const isLive = id === '2627';

            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  onSelect(id);
                  onClose();
                }}
                className={`w-full min-h-[64px] px-5 py-3.5 flex items-center justify-between gap-4 text-left transition-colors focus-visible:outline-none focus-visible:bg-slate-100 dark:focus-visible:bg-slate-800/70 ${
                  isSelected
                    ? 'bg-emerald-500/10 text-slate-900 dark:text-white'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40 text-slate-800 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span
                    className={`font-mono-num text-base font-bold shrink-0 w-12 ${
                      isSelected
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {season.config.shortLabel}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {season.config.title}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                      <span>
                        {isLive ? 'Leader' : 'Winner'}:{' '}
                        <span className="text-slate-800 dark:text-slate-200 font-medium">
                          {leader?.name}
                        </span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{season.config.managers.length} mgrs</span>
                      {isLive && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                            Live (GW {season.playedGws})
                          </span>
                        </>
                      )}
                      {season.config.type === 'monthly' && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Monthly</span>
                        </>
                      )}
                      {hasCups && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-amber-700 dark:text-amber-300">Cups</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 w-6 flex items-center justify-center">
                  {isSelected && <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />}
                </div>
              </button>
            );
          })}
        </div>

        {/* Quiet Admin Access Footer */}
        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800/80 bg-slate-50 dark:bg-[#0E1627] pb-safe flex items-center justify-between gap-3">
          {user ? (
            <>
              <div className="min-w-0">
                <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                  {isAdmin ? 'Admin mode enabled' : 'View-only mode'}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                  {user.email}
                </div>
              </div>
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignOut}
                className="min-h-[40px] px-3 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sign Out</span>
              </button>
            </>
          ) : (
            <>
              <span className="text-xs text-slate-500 dark:text-slate-400">League owner access</span>
              <button
                type="button"
                disabled={authBusy}
                onClick={onSignIn}
                className="min-h-[40px] px-3.5 rounded-lg bg-white dark:bg-[#152036] border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              >
                <Lock className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                <span>{authBusy ? 'Signing in...' : 'Admin Sign In'}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

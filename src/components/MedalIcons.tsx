export type MedalTier = 'gold' | 'silver' | 'bronze';

interface MedalIconProps {
  tier: MedalTier;
  size?: number;
  className?: string;
}

const MEDAL_PALETTE: Record<
  MedalTier,
  {
    label: string;
    ribbon: string;
    outer: string;
    inner: string;
    rim: string;
    text: string;
    rankNum: string;
  }
> = {
  gold: {
    label: 'Gold MoTM',
    ribbon: '#2563EB',
    outer: '#FACC15',
    inner: '#EAB308',
    rim: '#FEF08A',
    text: '#713F12',
    rankNum: '1',
  },
  silver: {
    label: 'Silver MoTM',
    ribbon: '#475569',
    outer: '#E2E8F0',
    inner: '#CBD5E1',
    rim: '#F8FAFC',
    text: '#1E293B',
    rankNum: '2',
  },
  bronze: {
    label: 'Bronze MoTM',
    ribbon: '#9A3412',
    outer: '#FB923C',
    inner: '#EA580C',
    rim: '#FDBA74',
    text: '#431407',
    rankNum: '3',
  },
};

export function MedalIcon({ tier, size = 16, className = '' }: MedalIconProps) {
  const p = MEDAL_PALETTE[tier];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      className={`inline-block shrink-0 ${className}`}
      role="img"
      aria-label={p.label}
    >
      {/* Ribbon */}
      <path d="M6 1.5H10L8.5 7.5H5.5L6 1.5Z" fill={p.ribbon} />
      <path d="M14 1.5H10L11.5 7.5H14.5L14 1.5Z" fill={p.ribbon} opacity="0.82" />
      {/* Medal disc */}
      <circle cx="10" cy="12.5" r="6" fill={p.outer} stroke={p.rim} strokeWidth="1" />
      <circle cx="10" cy="12.5" r="4.3" fill={p.inner} />
      {/* Engraved place number for color-blind clarity */}
      <text
        x="10"
        y="15"
        textAnchor="middle"
        fontSize="7.2"
        fontWeight="700"
        fill={p.text}
        fontFamily="JetBrains Mono, ui-monospace, monospace"
      >
        {p.rankNum}
      </text>
    </svg>
  );
}

interface MotmCountsProps {
  golds: number;
  silvers: number;
  bronzes: number;
  size?: number;
  compact?: boolean;
}

export function MotmCounts({
  golds,
  silvers,
  bronzes,
  size = 15,
  compact = false,
}: MotmCountsProps) {
  return (
    <span
      className={`inline-flex items-center font-mono-num ${
        compact ? 'gap-1.5 text-[11px]' : 'gap-2.5 text-xs sm:text-sm'
      }`}
      aria-label={`${golds} gold, ${silvers} silver, ${bronzes} bronze MoTM`}
    >
      <span className="inline-flex items-center gap-0.5 text-amber-700 dark:text-amber-300 font-semibold">
        <MedalIcon tier="gold" size={size} />
        <span>{golds}</span>
      </span>
      <span className="inline-flex items-center gap-0.5 text-slate-600 dark:text-slate-200 font-semibold">
        <MedalIcon tier="silver" size={size} />
        <span>{silvers}</span>
      </span>
      <span className="inline-flex items-center gap-0.5 text-orange-700 dark:text-orange-300 font-semibold">
        <MedalIcon tier="bronze" size={size} />
        <span>{bronzes}</span>
      </span>
    </span>
  );
}

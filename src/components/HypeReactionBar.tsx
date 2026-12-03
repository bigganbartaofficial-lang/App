import React, { useState } from 'react';
import { Flame } from 'lucide-react';
import { HypeBreakdown, HypeReactionKey, Reaction } from '../types/esports';

interface HypeReactionBarProps {
  currentReaction?: Reaction;
  breakdown?: HypeBreakdown;
  totalCount: number;
  onReact: (key: HypeReactionKey) => Promise<void> | void;
  compact?: boolean;
}

export const HypeReactionBar: React.FC<HypeReactionBarProps> = ({
  currentReaction,
  totalCount,
  onReact,
  compact = false,
}) => {
  const [busy, setBusy] = useState(false);
  const isHyped = Boolean(currentReaction);

  const handleToggle = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onReact('hype');
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handleToggle}
      disabled={busy}
      aria-pressed={isHyped}
      title={isHyped ? 'Remove Hype' : 'Give Fire Hype'}
      className={`group min-h-[40px] ${
        compact ? 'px-3' : 'px-3.5'
      } py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-all duration-150 whitespace-nowrap shrink-0 active:scale-[0.97] disabled:opacity-60 ${
        isHyped
          ? 'bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-rose-500/15 border-amber-400/50 text-amber-200 shadow-[0_0_20px_-6px_rgba(245,158,11,0.5)]'
          : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-amber-500/10 hover:border-amber-500/35 hover:text-amber-100'
      }`}
    >
      {isHyped ? (
        <span className="text-sm leading-none transition-transform duration-150 group-hover:scale-110">
          🔥
        </span>
      ) : (
        <Flame className="w-4 h-4 text-amber-400 transition-transform duration-150 group-hover:scale-110" />
      )}
      <span>Hype</span>
      <span
        className={`font-mono tabular-nums ${
          isHyped ? 'text-amber-200' : 'text-slate-400 group-hover:text-amber-200'
        }`}
      >
        {totalCount}
      </span>
    </button>
  );
};

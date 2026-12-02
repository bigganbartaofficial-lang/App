import React, { useState } from 'react';
import { Flame } from 'lucide-react';
import { HYPE_REACTIONS, HypeBreakdown, HypeReactionKey, Reaction } from '../types/esports';

interface HypeReactionBarProps {
  currentReaction?: Reaction;
  breakdown?: HypeBreakdown;
  totalCount: number;
  onReact: (key: HypeReactionKey) => Promise<void> | void;
  compact?: boolean;
}

export const HypeReactionBar: React.FC<HypeReactionBarProps> = ({
  currentReaction,
  breakdown,
  totalCount,
  onReact,
  compact = false,
}) => {
  const [openPicker, setOpenPicker] = useState(false);
  const [busy, setBusy] = useState(false);

  const activeMeta = currentReaction
    ? HYPE_REACTIONS.find((r) => r.key === currentReaction.reactionType)
    : undefined;

  const handleSelect = async (key: HypeReactionKey) => {
    if (busy) return;
    setBusy(true);
    setOpenPicker(false);
    try {
      await onReact(key);
    } finally {
      setBusy(false);
    }
  };

  const activeBreakdown = breakdown
    ? HYPE_REACTIONS.filter((r) => (breakdown[r.key] || 0) > 0)
    : [];

  return (
    <div className="relative flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setOpenPicker((v) => !v)}
        disabled={busy}
        className={`min-h-[40px] px-3 py-1.5 rounded-xl border text-xs font-medium flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
          activeMeta
            ? 'bg-violet-500/15 border-violet-500/40 text-white'
            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.07]'
        }`}
      >
        {activeMeta ? (
          <span className="text-sm leading-none">{activeMeta.emoji}</span>
        ) : (
          <Flame className="w-4 h-4 text-violet-400" />
        )}
        <span>{activeMeta ? activeMeta.label : 'Hype'}</span>
        <span className="font-mono tabular-nums text-slate-400">{totalCount}</span>
      </button>

      {!compact && activeBreakdown.length > 0 && (
        <div className="flex items-center gap-2 text-xs text-slate-400 tabular-nums">
          {activeBreakdown.slice(0, 4).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => handleSelect(item.key)}
              title={`React with ${item.label}`}
              className={`inline-flex items-center gap-1 hover:text-white transition-colors px-1.5 py-1 rounded-lg ${
                currentReaction?.reactionType === item.key ? 'text-white bg-white/10' : ''
              }`}
            >
              <span>{item.emoji}</span>
              <span className="font-mono">{breakdown?.[item.key] || 0}</span>
            </button>
          ))}
        </div>
      )}

      {openPicker && (
        <div className="absolute bottom-full left-0 mb-2 z-30 flex items-center gap-1 p-1.5 rounded-2xl bg-[#111625]/95 backdrop-blur-md border border-white/15 shadow-2xl">
          {HYPE_REACTIONS.map((item) => {
            const isSelected = currentReaction?.reactionType === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleSelect(item.key)}
                className={`min-h-[40px] px-2.5 py-1.5 rounded-xl flex items-center gap-1.5 text-xs font-medium transition-transform hover:scale-105 whitespace-nowrap ${
                  isSelected ? 'bg-violet-600/30 text-white border border-violet-400/40' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <span className="text-base leading-none">{item.emoji}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

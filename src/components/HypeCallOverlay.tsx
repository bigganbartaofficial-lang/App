import React, { useState } from 'react';
import { ArrowLeft, Flame, Send, X, Zap } from 'lucide-react';
import { HypeCall } from '../types/esports';
import { MediaAvatar } from './MediaAvatar';

interface HypeCallToastProps {
  call: HypeCall | null;
  onDismiss: (callId: string) => void;
}

export const HypeCallToast: React.FC<HypeCallToastProps> = ({ call, onDismiss }) => {
  if (!call) return null;

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md pointer-events-auto animate-hype-pop">
      <div className="rounded-2xl glass-panel border-rose-500/40 shadow-[0_0_40px_rgba(239,68,68,0.28)] p-4 flex items-start gap-3">
        <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center shrink-0">
          <Zap className="w-5 h-5 text-rose-400" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-rose-400 tracking-wide">Hype Call Incoming</span>
            <button
              type="button"
              onClick={() => onDismiss(call.callId)}
              aria-label="Dismiss Hype Call"
              className="p-1 text-slate-400 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-2 mt-1">
            <MediaAvatar src={call.senderAvatar} alt={call.senderName} size="xs" />
            <p className="text-sm font-semibold text-white truncate">
              {call.senderName} hyped {call.targetName}
            </p>
          </div>
          {call.message && (
            <p className="text-xs text-slate-300 mt-1.5 line-clamp-2">{call.message}</p>
          )}
        </div>
      </div>
    </div>
  );
};

interface HypeCallModalProps {
  target: {
    targetType: 'player' | 'team';
    targetId: string;
    targetOwnerUid: string;
    targetName: string;
  } | null;
  remainingToday: number;
  onClose: () => void;
  onSend: (message: string) => Promise<void>;
}

export const HypeCallModal: React.FC<HypeCallModalProps> = ({
  target,
  remainingToday,
  onClose,
  onSend,
}) => {
  const [message, setMessage] = useState('Let’s squad up — sending massive Hype!');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  if (!target) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sending) return;
    setError('');
    setSending(true);
    try {
      await onSend(message);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send Hype Call.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl glass-modal p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onClose}
              aria-label="Go back"
              className="glass-control min-h-[36px] px-2.5 rounded-xl text-xs font-semibold text-slate-100 inline-flex items-center gap-1 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-rose-300" />
              <span>Back</span>
            </button>
            <div className="w-10 h-10 rounded-xl bg-rose-500/15 border border-rose-500/30 flex items-center justify-center shrink-0">
              <Flame className="w-5 h-5 text-rose-400" />
            </div>
            <div className="min-w-0">
              <h3 className="font-display text-base font-bold text-white truncate">Send Hype Call</h3>
              <p className="text-xs text-slate-400 truncate">
                Target: {target.targetName} · {remainingToday} / 5 daily calls left
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="glass-control min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-2">
              Callout Message
            </label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              maxLength={200}
              rows={3}
              placeholder="Write a hype message or scrim callout..."
              className="w-full rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-rose-500"
            />
            <div className="flex justify-between mt-1.5 text-xs text-slate-500">
              <span>Anti-spam cooldown: 30s per target</span>
              <span className="font-mono tabular-nums">{message.length}/200</span>
            </div>
          </div>

          {error && (
            <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 rounded-xl border border-white/10 text-sm font-medium text-slate-300 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={sending || remainingToday <= 0}
              className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2 transition-colors"
            >
              <Send className="w-4 h-4" />
              {sending ? 'Sending...' : 'Send Hype Call'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

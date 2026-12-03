import React, { useState } from 'react';
import { ArrowLeft, Bell, Check, CheckCheck, Settings, UserPlus, X } from 'lucide-react';
import { Friendship, NotificationItem, UserAccount } from '../types/esports';
import {
  formatRelativeTime,
  markNotificationRead,
  respondToFriendRequest,
  updateNotificationSettings,
} from '../lib/esportsService';
import { MediaAvatar } from './MediaAvatar';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  friendships: Friendship[];
  currentUid: string;
  actorName: string;
  actorAvatar?: string;
  userAccount: UserAccount | null;
  onNavigateTarget: (notif: NotificationItem) => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  notifications,
  friendships,
  currentUid,
  actorName,
  actorAvatar,
  userAccount,
  onNavigateTarget,
}) => {
  const [showSettings, setShowSettings] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  if (!open) return null;

  const unread = notifications.filter((n) => !n.read);

  const handleMarkAllRead = async () => {
    await Promise.all(unread.map((n) => markNotificationRead(n.notifId)));
  };

  const togglePref = async (
    key: 'notifyFollowers' | 'notifyHype' | 'notifyMessages' | 'notifyRecruitment'
  ) => {
    if (!userAccount) return;
    await updateNotificationSettings(userAccount.uid, {
      notifyFollowers: key === 'notifyFollowers' ? !(userAccount.notifyFollowers ?? true) : (userAccount.notifyFollowers ?? true),
      notifyHype: key === 'notifyHype' ? !(userAccount.notifyHype ?? true) : (userAccount.notifyHype ?? true),
      notifyMessages: key === 'notifyMessages' ? !(userAccount.notifyMessages ?? true) : (userAccount.notifyMessages ?? true),
      notifyRecruitment: key === 'notifyRecruitment' ? !(userAccount.notifyRecruitment ?? true) : (userAccount.notifyRecruitment ?? true),
    });
  };

  const handleFriendDecision = async (
    e: React.MouseEvent,
    notif: NotificationItem,
    friendship: Friendship,
    decision: 'accepted' | 'declined'
  ) => {
    e.stopPropagation();
    if (busyId) return;
    setBusyId(friendship.friendshipId);
    try {
      await respondToFriendRequest({
        friendship,
        decision,
        responderName: actorName,
        responderAvatar: actorAvatar,
      });
      if (!notif.read) {
        await markNotificationRead(notif.notifId);
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-md flex justify-end" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md glass-modal border-l border-white/15 h-full flex flex-col"
      >
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-3 bg-white/[0.02]">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => (showSettings ? setShowSettings(false) : onClose())}
              aria-label={showSettings ? 'Back to notifications' : 'Back'}
              className="glass-control min-h-[36px] px-2.5 rounded-xl text-xs font-semibold text-slate-100 inline-flex items-center gap-1 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-violet-300" />
              <span>Back</span>
            </button>
            <Bell className="w-4 h-4 text-violet-400 shrink-0" />
            <h2 className="font-display text-base font-bold text-white truncate">Notifications</h2>
            {unread.length > 0 && (
              <span className="font-mono text-xs text-violet-400 font-semibold tabular-nums shrink-0">
                {unread.length}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              aria-label="Notification settings"
              className="glass-control min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-300"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="glass-control min-h-[38px] min-w-[38px] rounded-xl flex items-center justify-center text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showSettings && userAccount ? (
          <div className="p-4 space-y-3 border-b border-white/10 glass-surface">
            <p className="text-xs font-semibold text-white uppercase tracking-wider">Notification Preferences</p>
            {(
              [
                { key: 'notifyFollowers', label: 'New Followers & Friends' },
                { key: 'notifyHype', label: 'Hype Reactions & Hype Calls' },
                { key: 'notifyMessages', label: 'Direct Messages' },
                { key: 'notifyRecruitment', label: 'Recruitment & Team Invites' },
              ] as const
            ).map((pref) => (
              <label
                key={pref.key}
                className="flex items-center justify-between min-h-[40px] text-sm text-slate-200 cursor-pointer"
              >
                <span>{pref.label}</span>
                <input
                  type="checkbox"
                  checked={userAccount[pref.key] ?? true}
                  onChange={() => togglePref(pref.key)}
                  className="accent-violet-500 w-4 h-4"
                />
              </label>
            ))}
          </div>
        ) : null}

        {unread.length > 0 && (
          <div className="px-4 py-2 border-b border-white/10 flex justify-end">
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="text-xs font-medium text-violet-400 hover:text-violet-300 flex items-center gap-1"
            >
              <CheckCheck className="w-3.5 h-3.5" /> Mark all read
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto divide-y divide-white/[0.06]">
          {notifications.length === 0 ? (
            <div className="p-8 text-center space-y-2">
              <p className="font-display text-base font-semibold text-white">All caught up</p>
              <p className="text-xs text-slate-400">
                Friend requests, followers, Hype Calls, comments, messages, and recruitment alerts appear here.
              </p>
            </div>
          ) : (
            notifications.map((n) => {
              const friendship =
                n.type === 'friend_request' && n.targetId
                  ? friendships.find((f) => f.friendshipId === n.targetId)
                  : undefined;
              const canRespondFriend =
                Boolean(friendship) &&
                friendship?.status === 'pending' &&
                friendship?.recipientUid === currentUid;
              const isBusy = Boolean(friendship && busyId === friendship.friendshipId);

              return (
                <div
                  key={n.notifId}
                  onClick={async () => {
                    if (!n.read) await markNotificationRead(n.notifId);
                    onNavigateTarget(n);
                    onClose();
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={async (e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      if (!n.read) await markNotificationRead(n.notifId);
                      onNavigateTarget(n);
                      onClose();
                    }
                  }}
                  className={`w-full p-4 flex items-start gap-3 text-left transition-colors cursor-pointer ${
                    n.read ? 'hover:bg-white/[0.03]' : 'bg-violet-600/10 hover:bg-violet-600/15'
                  }`}
                >
                  <MediaAvatar src={n.actorAvatar} alt={n.actorName} size="sm" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-violet-300 flex items-center gap-1.5">
                          {n.type === 'friend_request' && <UserPlus className="w-3.5 h-3.5 text-emerald-400" />}
                          {n.title}
                        </span>
                        <span className="text-[11px] text-slate-500">{formatRelativeTime(n.createdAt)}</span>
                      </div>
                      <p className="text-sm text-slate-200 mt-0.5 line-clamp-2">{n.body}</p>
                    </div>

                    {n.type === 'friend_request' && friendship && (
                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        {canRespondFriend ? (
                          <>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) => handleFriendDecision(e, n, friendship, 'accepted')}
                              className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-xs font-semibold text-white inline-flex items-center gap-1"
                            >
                              <Check className="w-3.5 h-3.5" /> Accept Friend
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={(e) => handleFriendDecision(e, n, friendship, 'declined')}
                              className="min-h-[34px] px-3 rounded-lg bg-white/[0.06] hover:bg-white/10 border border-white/10 disabled:opacity-50 text-xs font-medium text-slate-300"
                            >
                              Decline (Keep Follower)
                            </button>
                          </>
                        ) : friendship.status === 'accepted' ? (
                          <span className="text-xs font-semibold text-emerald-400">
                            ✓ Friends
                          </span>
                        ) : friendship.status === 'declined' ? (
                          <span className="text-xs text-slate-400">
                            Declined · Kept as follower
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

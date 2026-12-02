import React, { useState } from 'react';
import { Bell, CheckCheck, Settings, X } from 'lucide-react';
import { NotificationItem, UserAccount } from '../types/esports';
import {
  formatRelativeTime,
  markNotificationRead,
  updateNotificationSettings,
} from '../lib/esportsService';
import { MediaAvatar } from './MediaAvatar';

interface NotificationsDrawerProps {
  open: boolean;
  onClose: () => void;
  notifications: NotificationItem[];
  userAccount: UserAccount | null;
  onNavigateTarget: (notif: NotificationItem) => void;
}

export const NotificationsDrawer: React.FC<NotificationsDrawerProps> = ({
  open,
  onClose,
  notifications,
  userAccount,
  onNavigateTarget,
}) => {
  const [showSettings, setShowSettings] = useState(false);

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

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex justify-end">
      <div className="w-full max-w-md bg-[#111625] border-l border-white/10 h-full flex flex-col">
        <div className="p-4 border-b border-white/10 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-violet-400" />
            <h2 className="font-display text-lg font-bold text-white">Notifications</h2>
            {unread.length > 0 && (
              <span className="font-mono text-xs text-violet-400 font-semibold">
                {unread.length} unread
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowSettings((v) => !v)}
              aria-label="Notification settings"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300"
            >
              <Settings className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close notifications"
              className="min-h-[38px] min-w-[38px] rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-slate-300"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {showSettings && userAccount ? (
          <div className="p-4 space-y-3 border-b border-white/10 bg-[#0B0F1A]">
            <p className="text-xs font-semibold text-white uppercase tracking-wider">Notification Preferences</p>
            {(
              [
                { key: 'notifyFollowers', label: 'New Followers' },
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
                Followers, Hype Calls, comments, messages, and recruitment alerts appear here.
              </p>
            </div>
          ) : (
            notifications.map((n) => (
              <button
                key={n.notifId}
                type="button"
                onClick={async () => {
                  if (!n.read) await markNotificationRead(n.notifId);
                  onNavigateTarget(n);
                  onClose();
                }}
                className={`w-full p-4 flex items-start gap-3 text-left transition-colors ${
                  n.read ? 'hover:bg-white/[0.03]' : 'bg-violet-600/10 hover:bg-violet-600/15'
                }`}
              >
                <MediaAvatar src={n.actorAvatar} alt={n.actorName} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-violet-300">{n.title}</span>
                    <span className="text-[11px] text-slate-500">{formatRelativeTime(n.createdAt)}</span>
                  </div>
                  <p className="text-sm text-slate-200 mt-0.5 line-clamp-2">{n.body}</p>
                </div>
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};

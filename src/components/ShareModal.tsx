import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  ExternalLink,
  Search,
  Send,
  Share2,
  X,
} from 'lucide-react';
import {
  Conversation,
  PlayerProfile,
  Post,
  TeamProfile,
} from '../types/esports';
import {
  getConvId,
  openOrCreateConversation,
  sendChatMessage,
  sharePost,
} from '../lib/esportsService';
import { MediaAvatar } from './MediaAvatar';

interface ShareModalProps {
  post: Post | null;
  currentUid: string;
  actorName: string;
  actorAvatar?: string;
  actorRole: string;
  conversations: Conversation[];
  playersByUid: Record<string, PlayerProfile>;
  teams: TeamProfile[];
  onClose: () => void;
  onShareCompleted?: (message: string) => void;
}

interface ShareTarget {
  uid: string;
  name: string;
  avatar?: string;
  subtitle: string;
}

export const ShareModal: React.FC<ShareModalProps> = ({
  post,
  currentUid,
  actorName,
  actorAvatar,
  actorRole,
  conversations,
  playersByUid,
  teams,
  onClose,
  onShareCompleted,
}) => {
  const [copied, setCopied] = useState(false);
  const [search, setSearch] = useState('');
  const [sentUids, setSentUids] = useState<Set<string>>(new Set());
  const [sendingUid, setSendingUid] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const countedShareRef = useRef(false);

  useEffect(() => {
    countedShareRef.current = false;
    setCopied(false);
    setSearch('');
    setSentUids(new Set());
    setSendingUid(null);
    setStatusMsg(null);
    setErrorMsg(null);
  }, [post?.postId]);

  const shareUrl = useMemo(() => {
    if (!post || typeof window === 'undefined') return '';
    return `${window.location.origin}/?post=${post.postId}`;
  }, [post]);

  const contacts = useMemo<ShareTarget[]>(() => {
    const map = new Map<string, ShareTarget>();

    conversations.forEach((c) => {
      const isMeA = c.participantA === currentUid;
      const otherUid = isMeA ? c.participantB : c.participantA;
      if (!otherUid || otherUid === currentUid) return;
      const meta = isMeA ? c.participantBMeta : c.participantAMeta;
      const livePlayer = playersByUid[otherUid];
      map.set(otherUid, {
        uid: otherUid,
        name: livePlayer?.ign || meta?.name || 'Esports Contact',
        avatar: livePlayer?.avatarUrl || meta?.avatar,
        subtitle: livePlayer?.preferredRole || meta?.role || 'Recent Chat',
      });
    });

    Object.values(playersByUid).forEach((p) => {
      if (p.uid === currentUid || map.has(p.uid)) return;
      map.set(p.uid, {
        uid: p.uid,
        name: p.ign,
        avatar: p.avatarUrl,
        subtitle: `${p.primaryGame} · ${p.preferredRole}`,
      });
    });

    teams.forEach((t) => {
      if (t.managerUid === currentUid || map.has(t.managerUid)) return;
      map.set(t.managerUid, {
        uid: t.managerUid,
        name: t.teamName,
        avatar: t.logoUrl,
        subtitle: `${t.gameCategory} Manager`,
      });
    });

    const list = Array.from(map.values());
    const q = search.trim().toLowerCase();
    if (!q) return list.slice(0, 12);
    return list
      .filter((item) => `${item.name} ${item.subtitle}`.toLowerCase().includes(q))
      .slice(0, 12);
  }, [conversations, playersByUid, teams, currentUid, search]);

  if (!post) return null;

  const recordShareOnce = async () => {
    if (countedShareRef.current) return;
    countedShareRef.current = true;
    await sharePost(post.postId);
  };

  const handleCopyLink = async () => {
    setErrorMsg(null);
    let success = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        success = true;
      }
    } catch {
      success = false;
    }

    if (!success) {
      try {
        const el = document.createElement('textarea');
        el.value = shareUrl;
        el.setAttribute('readonly', '');
        el.style.position = 'fixed';
        el.style.opacity = '0';
        document.body.appendChild(el);
        el.select();
        success = document.execCommand('copy');
        document.body.removeChild(el);
      } catch {
        success = false;
      }
    }

    if (success) {
      setCopied(true);
      setStatusMsg('Post link copied to clipboard.');
      await recordShareOnce();
      onShareCompleted?.('Post link copied!');
      setTimeout(() => setCopied(false), 2200);
    } else {
      setErrorMsg('Clipboard access blocked. Please select and copy the link manually.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return;
    setErrorMsg(null);
    try {
      await navigator.share({
        title: post.title || `${post.authorName} on STRIKR`,
        text: post.content.slice(0, 160),
        url: shareUrl,
      });
      await recordShareOnce();
      setStatusMsg('Shared via your device.');
      onShareCompleted?.(`Shared "${post.title || post.authorName}"`);
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      setErrorMsg('Native sharing is unavailable here. Copy the link or send via chat below.');
    }
  };

  const handleSendInChat = async (target: ShareTarget) => {
    if (sendingUid || sentUids.has(target.uid)) return;
    setErrorMsg(null);
    setSendingUid(target.uid);
    try {
      const convId = getConvId(currentUid, target.uid);
      const existing = conversations.find((c) => c.convId === convId);
      await openOrCreateConversation({
        myUid: currentUid,
        myMeta: { name: actorName, avatar: actorAvatar, role: actorRole },
        otherUid: target.uid,
        otherMeta: { name: target.name, avatar: target.avatar, role: target.subtitle },
        existingConv: existing,
      });

      const isMeA = currentUid < target.uid;
      const convPayload: Conversation = existing || {
        convId,
        participantA: isMeA ? currentUid : target.uid,
        participantB: isMeA ? target.uid : currentUid,
        unreadForA: 0,
        unreadForB: 0,
        blockedBy: [],
        lastMessageAt: null,
      };

      await sendChatMessage({
        conv: convPayload,
        senderUid: currentUid,
        senderName: actorName,
        senderAvatar: actorAvatar,
        mediaType: 'shared_post',
        sharedPost: {
          postId: post.postId,
          postKind: post.postKind,
          authorName: post.authorName,
          authorAvatar: post.authorAvatar,
          game: post.game,
          title: post.title,
          content: post.content.trim().slice(0, 300),
          mediaUrl: post.mediaUrl,
          mediaType: post.mediaType,
        },
      });

      await recordShareOnce();
      setSentUids((prev) => new Set(prev).add(target.uid));
      setStatusMsg(`Sent to ${target.name}'s inbox.`);
      onShareCompleted?.(`Sent to ${target.name}'s inbox`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not send message.');
    } finally {
      setSendingUid(null);
    }
  };

  const hasNativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Share Post"
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl glass-modal shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
      >
        <div className="px-5 py-4 border-b border-white/[0.08] bg-white/[0.02] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Go back"
              className="glass-control min-h-[36px] px-2.5 rounded-xl text-xs font-semibold text-slate-100 inline-flex items-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-violet-300" />
              <span>Back</span>
            </button>
            <span className="w-8 h-8 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-300">
              <Share2 className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-display text-base font-bold text-white">Share Post</h3>
              <p className="text-[11px] text-slate-400">Copy link or forward to teammates</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close share dialog"
            className="glass-control min-h-[38px] min-w-[38px] rounded-xl text-slate-300 flex items-center justify-center"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Post Preview */}
          <div className="rounded-xl glass-surface p-3.5 flex items-start gap-3">
            <MediaAvatar
              src={post.authorAvatar}
              alt={post.authorName}
              size="sm"
              variant={post.authorType}
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-white truncate">
                {post.authorName}{' '}
                <span className="text-slate-400 font-normal">· {post.game}</span>
              </p>
              {post.title && (
                <p className="text-xs font-medium text-violet-300 truncate mt-0.5">{post.title}</p>
              )}
              <p className="text-xs text-slate-400 line-clamp-2 mt-0.5">{post.content}</p>
            </div>
          </div>

          {/* Copy Link & Device Share */}
          <div className="space-y-2">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Direct Link
            </label>
            <div className="flex items-center gap-2">
              <input
                readOnly
                value={shareUrl}
                onFocus={(e) => e.target.select()}
                className="flex-1 min-h-[44px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-xs font-mono text-slate-300 focus:outline-none focus:border-violet-500"
              />
              <button
                type="button"
                onClick={handleCopyLink}
                className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  copied
                    ? 'bg-emerald-600 text-white'
                    : 'bg-violet-600 hover:bg-violet-500 text-white'
                }`}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copied ? 'Copied' : 'Copy Link'}
              </button>
            </div>

            {hasNativeShare && (
              <button
                type="button"
                onClick={handleNativeShare}
                className="w-full min-h-[42px] rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-semibold text-slate-200 flex items-center justify-center gap-2 transition-colors"
              >
                <ExternalLink className="w-4 h-4 text-sky-400" />
                Share via System Sheet
              </button>
            )}
          </div>

          {statusMsg && (
            <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2 text-xs font-medium text-emerald-300">
              {statusMsg}
            </div>
          )}

          {errorMsg && (
            <div className="rounded-xl bg-rose-500/15 border border-rose-500/30 px-3.5 py-2 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Share to Direct Message */}
          <div className="space-y-2.5 pt-1 border-t border-white/[0.08]">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 block">
              Send in Direct Message
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search players or teams..."
                className="w-full min-h-[40px] rounded-xl bg-[#080C16] border border-white/10 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
              />
            </div>

            {contacts.length === 0 ? (
              <p className="text-xs text-slate-500 py-2">No matching contacts found.</p>
            ) : (
              <div className="space-y-1.5 max-h-52 overflow-y-auto pr-1">
                {contacts.map((c) => {
                  const isSent = sentUids.has(c.uid);
                  const isSending = sendingUid === c.uid;
                  return (
                    <div
                      key={c.uid}
                      className="rounded-xl glass-surface px-3 py-2 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <MediaAvatar src={c.avatar} alt={c.name} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-white truncate">{c.name}</p>
                          <p className="text-[11px] text-slate-400 truncate">{c.subtitle}</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isSent || isSending}
                        onClick={() => handleSendInChat(c)}
                        className={`min-h-[36px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                          isSent
                            ? 'bg-emerald-500/20 border border-emerald-500/40 text-emerald-300'
                            : 'bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white'
                        }`}
                      >
                        {isSent ? (
                          <>
                            <Check className="w-3.5 h-3.5" /> Sent
                          </>
                        ) : (
                          <>
                            <Send className="w-3.5 h-3.5" /> {isSending ? 'Sending...' : 'Send'}
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

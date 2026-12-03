import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Bookmark,
  ChevronDown,
  ChevronUp,
  Film,
  Flame,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Share2,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  Conversation,
  PlayerProfile,
  Post,
  Reaction,
  TeamProfile,
} from '../types/esports';
import {
  formatRelativeTime,
  toggleFollow,
  toggleHypeReaction,
  toggleSavePost,
} from '../lib/esportsService';
import { MediaAvatar } from './MediaAvatar';
import { PostCommentsPanel } from './PostCard';
import { ShareModal } from './ShareModal';
import { SmartVideo } from './SmartVideo';

interface ReelsViewProps {
  posts: Post[];
  currentUid: string;
  actorName: string;
  actorHandle: string;
  actorAvatar?: string;
  actorRole: string;
  userReactions: Record<string, Reaction>;
  followingKeys: Set<string>;
  savedPostIds: Set<string>;
  conversations: Conversation[];
  playersByUid: Record<string, PlayerProfile>;
  teams: TeamProfile[];
  focusedReelId?: string | null;
  extraFocusedReel?: Post | null;
  onClearFocusedReel?: () => void;
  onBack?: () => void;
  onOpenAuthor: (authorType: 'player' | 'team', authorUid: string, teamId?: string) => void;
  onOpenCreate: () => void;
}

export const ReelsView: React.FC<ReelsViewProps> = ({
  posts,
  currentUid,
  actorName,
  actorHandle,
  actorAvatar,
  actorRole,
  userReactions,
  followingKeys,
  savedPostIds,
  conversations,
  playersByUid,
  teams,
  focusedReelId,
  extraFocusedReel,
  onClearFocusedReel,
  onBack,
  onOpenAuthor,
  onOpenCreate,
}) => {
  const reels = useMemo(() => {
    const base = posts.filter(
      (p) => p.postKind === 'reel' || p.postKind === 'video' || p.mediaType === 'video'
    );
    if (extraFocusedReel && !base.some((r) => r.postId === extraFocusedReel.postId)) {
      return [extraFocusedReel, ...base];
    }
    return base;
  }, [posts, extraFocusedReel]);

  const [activeIndex, setActiveIndex] = useState(0);
  const [muted, setMuted] = useState(false);
  const [pausedMap, setPausedMap] = useState<Record<string, boolean>>({});
  const [commentsPost, setCommentsPost] = useState<Post | null>(null);
  const [sharingPost, setSharingPost] = useState<Post | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const videoRefs = useRef<Record<string, HTMLVideoElement | null>>({});
  const pausedByUserRef = useRef<Record<string, boolean>>({});

  const showToast = (msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => setToastMsg(null), 2400);
  };

  // Pause all videos cleanly if ReelsView unmounts
  useEffect(() => {
    const refsSnapshot = videoRefs.current;
    return () => {
      Object.values(refsSnapshot).forEach((v) => {
        if (v && !v.paused) v.pause();
      });
    };
  }, []);

  // Scroll to focused reel when opened from shared chat message or notification
  useEffect(() => {
    if (!focusedReelId || reels.length === 0) return;
    const idx = reels.findIndex((r) => r.postId === focusedReelId);
    if (idx === -1) return;

    setActiveIndex(idx);
    pausedByUserRef.current[focusedReelId] = false;
    setPausedMap((prev) => ({ ...prev, [focusedReelId]: false }));

    const timer = window.setTimeout(() => {
      const container = scrollerRef.current;
      const targetEl = container?.querySelector(`[data-reel-id="${focusedReelId}"]`) as HTMLElement | null;
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
      const vid = videoRefs.current[focusedReelId];
      if (vid) {
        vid.currentTime = 0;
        vid.play().catch(() => {
          setMuted(true);
          vid.muted = true;
          vid.play().catch(() => {});
        });
      }
    }, 80);

    return () => window.clearTimeout(timer);
  }, [focusedReelId, reels]);

  // Track currently visible snapped reel with IntersectionObserver and auto-play/pause
  useEffect(() => {
    const container = scrollerRef.current;
    if (!container || reels.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const postId = (entry.target as HTMLElement).dataset.reelId;
          if (!postId) return;
          const vid = videoRefs.current[postId];
          if (entry.isIntersecting && entry.intersectionRatio >= 0.65) {
            const idx = Number((entry.target as HTMLElement).dataset.reelIndex || '0');
            setActiveIndex(idx);
            Object.entries(videoRefs.current).forEach(([otherId, otherVid]) => {
              if (otherId !== postId && otherVid && !otherVid.paused) {
                otherVid.pause();
              }
            });
            if (vid && !pausedByUserRef.current[postId]) {
              vid.play().catch(() => {
                setMuted(true);
                vid.muted = true;
                vid.play().catch(() => {});
              });
            }
          } else {
            pausedByUserRef.current[postId] = false;
            if (vid && !vid.paused) {
              vid.pause();
            }
          }
        });
      },
      { root: container, threshold: [0.25, 0.65] }
    );

    const cards = container.querySelectorAll('[data-reel-id]');
    cards.forEach((c) => observer.observe(c));

    return () => observer.disconnect();
  }, [reels]);

  const scrollToIndex = (nextIdx: number) => {
    if (nextIdx < 0 || nextIdx >= reels.length) return;
    onClearFocusedReel?.();
    const targetPost = reels[nextIdx];
    const targetEl = scrollerRef.current?.querySelector(
      `[data-reel-id="${targetPost.postId}"]`
    ) as HTMLElement | null;
    targetEl?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const togglePlayPause = (postId: string) => {
    const vid = videoRefs.current[postId];
    if (!vid) return;
    if (vid.paused) {
      pausedByUserRef.current[postId] = false;
      setPausedMap((prev) => ({ ...prev, [postId]: false }));
      vid.play().catch(() => {
        setMuted(true);
        vid.muted = true;
        vid.play().catch(() => {});
      });
    } else {
      pausedByUserRef.current[postId] = true;
      vid.pause();
      setPausedMap((prev) => ({ ...prev, [postId]: true }));
    }
  };

  const handleReelHype = async (post: Post) => {
    const targetType = post.postKind === 'reel' ? 'reel' : 'post';
    await toggleHypeReaction({
      targetType,
      targetId: post.postId,
      targetOwnerUid: post.authorUid,
      userId: currentUid,
      actorName,
      actorAvatar,
      reactionType: 'hype',
      currentReaction: userReactions[`${targetType}_${post.postId}`],
      currentBreakdown: post.hypeBreakdown,
    });
  };

  if (reels.length === 0) {
    return (
      <div className="rounded-2xl glass-panel p-6 sm:p-8 text-center space-y-4">
        {onBack && (
          <div className="flex justify-start">
            <button
              type="button"
              onClick={onBack}
              className="glass-control min-h-[38px] px-3 rounded-xl text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-violet-300" />
              Back
            </button>
          </div>
        )}
        <span className="w-12 h-12 rounded-2xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center text-violet-300 mx-auto">
          <Film className="w-6 h-6" />
        </span>
        <div className="space-y-1">
          <h2 className="font-display text-lg font-bold text-white">No Reels Published Yet</h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Upload a short highlight clip or esports reel to kick off the vertical feed.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenCreate}
          className="min-h-[44px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white inline-flex items-center gap-2 transition-colors"
        >
          <Plus className="w-4 h-4" />
          Upload First Reel
        </button>
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center">
      {toastMsg && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-50 rounded-xl glass-panel border-emerald-500/40 px-4 py-2.5 text-xs font-medium text-emerald-300 shadow-2xl">
          {toastMsg}
        </div>
      )}

      {/* Top Subtle Header Bar for Reels */}
      <div className="w-full max-w-[460px] flex items-center justify-between gap-2 mb-2.5 px-1">
        <div className="flex items-center gap-2 min-w-0">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="glass-control min-h-[36px] px-2.5 rounded-xl text-xs font-semibold text-slate-100 inline-flex items-center gap-1 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-violet-300" />
              <span className="hidden sm:inline">Back</span>
            </button>
          )}
          <Film className="w-4 h-4 text-violet-400 shrink-0" />
          <h2 className="font-display text-sm font-bold text-white truncate">Esports Reels</h2>
          <span className="text-xs text-slate-400 font-mono tabular-nums shrink-0">
            · {activeIndex + 1}/{reels.length}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute reels' : 'Mute reels'}
            className="glass-control min-h-[36px] px-2.5 rounded-xl text-xs text-slate-200 flex items-center gap-1.5"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5 text-rose-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
            <span>{muted ? 'Muted' : 'Sound'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCreate}
            className="min-h-[36px] px-3 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1 shadow-[0_6px_18px_-6px_rgba(124,58,237,0.6)]"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Post Reel</span>
          </button>
        </div>
      </div>

      {/* Main Vertical Reel Frame + Desktop Scroll Controls */}
      <div className="relative w-full flex items-center justify-center gap-3">
        <div
          ref={scrollerRef}
          className="w-full max-w-[460px] h-[calc(100dvh-11.5rem)] min-h-[500px] max-h-[780px] overflow-y-scroll snap-y snap-mandatory rounded-2xl border border-white/10 bg-[#05070D] shadow-2xl no-scrollbar"
        >
          {reels.map((post, index) => {
            const targetType = post.postKind === 'reel' ? 'reel' : 'post';
            const userReaction = userReactions[`${targetType}_${post.postId}`];
            const isHyped = Boolean(userReaction);
            const followTargetId = post.authorType === 'team' && post.teamId ? post.teamId : post.authorUid;
            const isFollowing = followingKeys.has(`${post.authorType}_${followTargetId}`);
            const isSaved = savedPostIds.has(post.postId);
            const isSelf = post.authorUid === currentUid;
            const isPaused = Boolean(pausedMap[post.postId]);
            const isVideo = post.mediaType === 'video' && Boolean(post.mediaUrl);

            return (
              <article
                key={post.postId}
                data-reel-id={post.postId}
                data-reel-index={index}
                className="relative w-full h-full snap-start snap-always shrink-0 overflow-hidden bg-[#06080F] select-none"
              >
                {/* Media Layer */}
                {isVideo ? (
                  <div
                    onClick={() => togglePlayPause(post.postId)}
                    className="absolute inset-0 cursor-pointer bg-black flex items-center justify-center"
                  >
                    <SmartVideo
                      ref={(el) => {
                        videoRefs.current[post.postId] = el;
                      }}
                      pauseThreshold={0.6}
                      src={post.mediaUrl}
                      playsInline
                      loop
                      muted={muted}
                      preload="metadata"
                      onPlay={() =>
                        setPausedMap((prev) => (prev[post.postId] ? { ...prev, [post.postId]: false } : prev))
                      }
                      onPause={() =>
                        setPausedMap((prev) => (!prev[post.postId] ? { ...prev, [post.postId]: true } : prev))
                      }
                      className="w-full h-full object-cover"
                    />
                    {isPaused && (
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25 pointer-events-none">
                        <span className="w-16 h-16 rounded-full bg-black/70 border border-white/20 flex items-center justify-center text-white backdrop-blur-sm">
                          <Play className="w-7 h-7 fill-white ml-0.5" />
                        </span>
                      </div>
                    )}
                  </div>
                ) : post.mediaUrl ? (
                  <img
                    src={post.mediaUrl}
                    alt={post.title || post.authorName}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#12192E] via-[#070B14] to-[#211238] flex flex-col items-center justify-center gap-3 p-6 text-center">
                    <Film className="w-14 h-14 text-violet-400/50" />
                    <p className="font-display text-base font-semibold text-white/80">
                      {post.title || 'Esports Highlight'}
                    </p>
                  </div>
                )}

                {/* Lightweight Contrast Scrims (keep video clearly visible underneath) */}
                <div className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-black/35 to-transparent" />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/70 via-black/25 to-transparent" />

                {/* Top Left Game & Play Indicator */}
                <div className="absolute top-3.5 left-3.5 right-3.5 z-20 flex items-center justify-between gap-2 pointer-events-none">
                  <div className="flex items-center gap-2 text-xs font-medium text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] bg-black/20 border border-white/15 px-2.5 py-1 rounded-lg">
                    <span className="font-semibold text-violet-300">{post.game}</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.postKind === 'reel' ? 'Reel' : 'Video Clip'}</span>
                  </div>

                  {isVideo && (
                    <button
                      type="button"
                      onClick={() => togglePlayPause(post.postId)}
                      aria-label={isPaused ? 'Play reel' : 'Pause reel'}
                      className="pointer-events-auto min-h-[38px] min-w-[38px] rounded-full bg-black/20 hover:bg-black/35 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.95)] flex items-center justify-center transition-colors"
                    >
                      {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                    </button>
                  )}
                </div>

                {/* RIGHT-SIDE TRANSPARENT ACTION RAIL: Hype, Comment, Share, Save */}
                <div className="absolute right-2.5 bottom-6 z-20 flex flex-col items-center gap-3.5">
                  <button
                    type="button"
                    onClick={() => handleReelHype(post)}
                    aria-label={isHyped ? 'Remove Hype' : 'Send Hype'}
                    className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center gap-0.5 bg-transparent group active:scale-95 transition-transform"
                  >
                    <Flame
                      className={`w-7 h-7 transition-transform group-hover:scale-110 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] ${
                        isHyped ? 'fill-amber-400 text-amber-400' : 'text-white'
                      }`}
                    />
                    <span className="text-xs font-mono font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] tabular-nums">
                      {post.likesCount}
                    </span>
                    <span className="text-[10px] font-semibold text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] leading-none">
                      {isHyped ? 'Hyped' : 'Hype'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setCommentsPost(post)}
                    aria-label="Comments"
                    className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center gap-0.5 bg-transparent group active:scale-95 transition-transform"
                  >
                    <MessageCircle className="w-7 h-7 text-white group-hover:text-violet-300 group-hover:scale-110 transition-all drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]" />
                    <span className="text-xs font-mono font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] tabular-nums">
                      {post.commentsCount}
                    </span>
                    <span className="text-[10px] font-semibold text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] leading-none">
                      Comment
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSharingPost(post)}
                    aria-label="Share reel"
                    className="min-w-[48px] min-h-[48px] flex flex-col items-center justify-center gap-0.5 bg-transparent group active:scale-95 transition-transform"
                  >
                    <Share2 className="w-7 h-7 text-white group-hover:text-sky-300 group-hover:scale-110 transition-all drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)]" />
                    <span className="text-xs font-mono font-bold text-white drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] tabular-nums">
                      {post.sharesCount}
                    </span>
                    <span className="text-[10px] font-semibold text-white/95 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] leading-none">
                      Share
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleSavePost(currentUid, post.postId, isSaved)}
                    aria-label={isSaved ? 'Unsave reel' : 'Save reel'}
                    className="min-w-[44px] min-h-[44px] flex flex-col items-center justify-center bg-transparent group active:scale-95 transition-transform"
                  >
                    <Bookmark
                      className={`w-6 h-6 transition-all group-hover:scale-110 drop-shadow-[0_2px_8px_rgba(0,0,0,0.95)] ${
                        isSaved ? 'fill-sky-400 text-sky-400' : 'text-white'
                      }`}
                    />
                  </button>
                </div>

                {/* Bottom-Left Author & Caption */}
                <div className="absolute left-4 right-20 bottom-5 z-20 space-y-2 drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => onOpenAuthor(post.authorType, post.authorUid, post.teamId)}
                      className="flex items-center gap-2.5 text-left min-w-0"
                    >
                      <MediaAvatar
                        src={post.authorAvatar}
                        alt={post.authorName}
                        size="md"
                        variant={post.authorType}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1">
                          <span className="font-display text-sm font-bold text-white truncate">
                            {post.authorName}
                          </span>
                          {post.authorVerified && (
                            <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-200 truncate">
                          @{post.authorHandle} · {formatRelativeTime(post.createdAt)}
                        </p>
                      </div>
                    </button>

                    {!isSelf && (
                      <button
                        type="button"
                        onClick={() =>
                          toggleFollow({
                            followerUid: currentUid,
                            followerName: actorName,
                            followerAvatar: actorAvatar,
                            targetType: post.authorType,
                            targetId: followTargetId,
                            targetOwnerUid: post.authorUid,
                            currentlyFollowing: isFollowing,
                          })
                        }
                        className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1 transition-colors shrink-0 ${
                          isFollowing
                            ? 'bg-white/15 border border-white/20 text-white'
                            : 'bg-violet-600 hover:bg-violet-500 text-white'
                        }`}
                      >
                        {isFollowing ? (
                          <>
                            <UserCheck className="w-3.5 h-3.5" /> Following
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" /> Follow
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {post.title && (
                    <h3 className="font-display text-base font-bold text-white leading-snug text-balance">
                      {post.title}
                    </h3>
                  )}
                  <p className="text-xs sm:text-sm text-slate-200 leading-relaxed line-clamp-3">
                    {post.content}
                  </p>
                </div>
              </article>
            );
          })}
        </div>

        {/* Desktop Up / Down Reel Navigation Buttons */}
        <div className="hidden sm:flex flex-col gap-2">
          <button
            type="button"
            disabled={activeIndex <= 0}
            onClick={() => scrollToIndex(activeIndex - 1)}
            aria-label="Previous reel"
            className="glass-control min-h-[44px] min-w-[44px] rounded-xl disabled:opacity-30 text-white flex items-center justify-center transition-colors"
          >
            <ChevronUp className="w-5 h-5" />
          </button>
          <button
            type="button"
            disabled={activeIndex >= reels.length - 1}
            onClick={() => scrollToIndex(activeIndex + 1)}
            aria-label="Next reel"
            className="glass-control min-h-[44px] min-w-[44px] rounded-xl disabled:opacity-30 text-white flex items-center justify-center transition-colors"
          >
            <ChevronDown className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Comments Drawer Modal */}
      {commentsPost && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setCommentsPost(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl glass-modal p-5 max-h-[80vh] overflow-y-auto shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <button
                  type="button"
                  onClick={() => setCommentsPost(null)}
                  className="glass-control min-h-[36px] px-2.5 rounded-xl text-xs font-semibold text-slate-200 inline-flex items-center gap-1 shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Back
                </button>
                <div className="min-w-0">
                  <h3 className="font-display text-base font-bold text-white truncate">
                    Comments · {commentsPost.authorName}
                  </h3>
                  <p className="text-xs text-slate-400 truncate">
                    {commentsPost.title || commentsPost.content}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setCommentsPost(null)}
                aria-label="Close comments"
                className="glass-control min-h-[40px] min-w-[40px] rounded-xl text-slate-300 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <PostCommentsPanel
              post={commentsPost}
              currentUid={currentUid}
              actorName={actorName}
              actorHandle={actorHandle}
              actorAvatar={actorAvatar}
            />
          </div>
        </div>
      )}

      {/* Share Modal */}
      <ShareModal
        post={sharingPost}
        currentUid={currentUid}
        actorName={actorName}
        actorAvatar={actorAvatar}
        actorRole={actorRole}
        conversations={conversations}
        playersByUid={playersByUid}
        teams={teams}
        onClose={() => setSharingPost(null)}
        onShareCompleted={(msg) => showToast(msg)}
      />
    </div>
  );
};

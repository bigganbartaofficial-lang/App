import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  MessageCircle,
  Play,
  Plus,
  Share2,
} from 'lucide-react';
import {
  Conversation,
  Friendship,
  HypeReactionKey,
  PlayerProfile,
  Post,
  Reaction,
  TeamProfile,
} from '../types/esports';
import {
  formatRelativeTime,
  submitReport,
  toggleFollow,
  toggleHypeReaction,
} from '../lib/esportsService';
import { MediaAvatar } from './MediaAvatar';
import { HypeReactionBar } from './HypeReactionBar';
import { PostCard, PostCommentsPanel } from './PostCard';
import { ShareModal } from './ShareModal';
import { SmartVideo } from './SmartVideo';
import { NearbySuggestions } from './NearbySuggestions';

interface FeedViewProps {
  posts: Post[];
  currentUid: string;
  actorName: string;
  actorHandle: string;
  actorAvatar?: string;
  actorRole: string;
  isAdmin: boolean;
  userReactions: Record<string, Reaction>;
  followingKeys: Set<string>;
  savedPostIds: Set<string>;
  onOpenAuthor: (authorType: 'player' | 'team', authorUid: string, teamId?: string) => void;
  onOpenCreate: () => void;
  playersByUid: Record<string, PlayerProfile>;
  teamsById: Record<string, TeamProfile>;
  conversations: Conversation[];
  players: PlayerProfile[];
  teams: TeamProfile[];
  myPlayerProfile: PlayerProfile | null;
  myTeam: TeamProfile | null;
  friendships: Friendship[];
  focusedPostId?: string | null;
  onClearFocusedPost?: () => void;
  onOpenReelsTab?: () => void;
  onOpenDiscoverNearby?: () => void;
}

export const FeedView: React.FC<FeedViewProps> = ({
  posts,
  currentUid,
  actorName,
  actorHandle,
  actorAvatar,
  actorRole,
  isAdmin,
  userReactions,
  followingKeys,
  savedPostIds,
  onOpenAuthor,
  onOpenCreate,
  playersByUid,
  conversations,
  players,
  teams,
  myPlayerProfile,
  myTeam,
  friendships,
  focusedPostId,
  onClearFocusedPost,
  onOpenReelsTab,
  onOpenDiscoverNearby,
}) => {
  const [tab, setTab] = useState<'all' | 'reels' | 'highlights' | 'recruitment' | 'saved'>('all');
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [sharingPost, setSharingPost] = useState<Post | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [reportingPost, setReportingPost] = useState<Post | null>(null);
  const [reportReason, setReportReason] = useState('Spam or misleading content');
  const [reportSending, setReportSending] = useState(false);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 2600);
  };

  useEffect(() => {
    if (!focusedPostId) return;
    setTab('all');
    const timer = window.setTimeout(() => {
      const el = document.getElementById(`post-${focusedPostId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 120);
    return () => window.clearTimeout(timer);
  }, [focusedPostId]);

  const filteredPosts = posts.filter((p) => {
    if (tab === 'reels') return p.postKind === 'reel' || p.postKind === 'video';
    if (tab === 'highlights') {
      return p.postKind === 'highlight' || p.postKind === 'match_result' || p.postKind === 'achievement';
    }
    if (tab === 'recruitment') return p.postKind === 'recruitment';
    if (tab === 'saved') return savedPostIds.has(p.postId);
    return true;
  });

  const handleReelReact = async (post: Post, reactionType: HypeReactionKey) => {
    const targetType = post.postKind === 'reel' ? 'reel' : 'post';
    await toggleHypeReaction({
      targetType,
      targetId: post.postId,
      targetOwnerUid: post.authorUid,
      userId: currentUid,
      actorName,
      actorAvatar,
      reactionType,
      currentReaction: userReactions[`${targetType}_${post.postId}`],
      currentBreakdown: post.hypeBreakdown,
    });
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingPost || reportSending) return;
    setReportSending(true);
    try {
      await submitReport({
        reporterUid: currentUid,
        targetType: 'post',
        targetId: reportingPost.postId,
        reason: reportReason,
      });
      setReportingPost(null);
      showToast('Report submitted to moderation team.');
    } finally {
      setReportSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {(
            [
              { id: 'all', label: 'All Feed' },
              { id: 'reels', label: 'Reels' },
              { id: 'highlights', label: 'Highlights' },
              { id: 'recruitment', label: 'Recruitment' },
              { id: 'saved', label: 'Saved' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                if (t.id === 'reels' && onOpenReelsTab) {
                  onClearFocusedPost?.();
                  onOpenReelsTab();
                  return;
                }
                setTab(t.id);
                onClearFocusedPost?.();
              }}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white shadow-[0_6px_20px_-6px_rgba(124,58,237,0.65)]'
                  : 'glass-control text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenCreate}
          className="hidden sm:inline-flex items-center gap-1.5 min-h-[40px] px-4 rounded-xl bg-white text-slate-950 hover:bg-slate-200 text-xs font-bold whitespace-nowrap shrink-0 transition-colors shadow-[0_8px_24px_-8px_rgba(255,255,255,0.45)]"
        >
          <Plus className="w-4 h-4" />
          Publish Post
        </button>
      </div>

      {(tab !== 'all' || focusedPostId) && (
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setTab('all');
              onClearFocusedPost?.();
            }}
            className="glass-control min-h-[38px] px-3.5 rounded-xl text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-violet-300" />
            Back to All Feed
          </button>
          <span className="text-xs text-slate-400">
            {focusedPostId
              ? 'Viewing selected post'
              : tab === 'highlights'
              ? 'Highlights & Match Results'
              : tab === 'recruitment'
              ? 'Open Recruitment Calls'
              : tab === 'saved'
              ? 'Saved Bookmarks'
              : 'Reels'}
          </span>
        </div>
      )}

      {toastMsg && (
        <div className="fixed bottom-20 lg:bottom-6 right-4 sm:right-6 z-40 rounded-xl glass-panel border-emerald-500/40 px-4 py-2.5 text-xs font-medium text-emerald-300 shadow-2xl">
          {toastMsg}
        </div>
      )}

      {tab === 'all' && !focusedPostId && (
        <NearbySuggestions
          currentUid={currentUid}
          actorName={actorName}
          actorAvatar={actorAvatar}
          myPlayerProfile={myPlayerProfile}
          myTeam={myTeam}
          players={players}
          teams={teams}
          friendships={friendships}
          followingKeys={followingKeys}
          onOpenAuthor={onOpenAuthor}
          onSeeAllNearby={onOpenDiscoverNearby}
        />
      )}

      {filteredPosts.length === 0 ? (
        <div className="rounded-2xl glass-panel p-8 text-center space-y-3">
          <p className="font-display text-lg font-semibold text-white">
            {tab === 'saved' ? 'No saved posts yet' : 'No posts in this feed yet'}
          </p>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {tab === 'saved'
              ? 'Bookmark highlights or recruitment calls to keep them handy.'
              : 'Share your latest clutch highlight, match result, or team tryout call.'}
          </p>
          <button
            type="button"
            onClick={onOpenCreate}
            className="min-h-[44px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold transition-colors"
          >
            Create First Post
          </button>
        </div>
      ) : tab === 'reels' ? (
        <div className="h-[74vh] max-h-[760px] overflow-y-scroll snap-y snap-mandatory space-y-4 pr-1 rounded-2xl">
          {filteredPosts.map((post) => {
            const targetType = post.postKind === 'reel' ? 'reel' : 'post';
            const followTargetId = post.authorType === 'team' && post.teamId ? post.teamId : post.authorUid;
            const followKey = `${post.authorType}_${followTargetId}`;
            const isFollowing = followingKeys.has(followKey);
            const isSelf = post.authorUid === currentUid;

            return (
              <article
                key={post.postId}
                className="snap-start relative h-[72vh] max-h-[740px] rounded-2xl overflow-hidden bg-[#080C16] border border-white/10 flex flex-col justify-end"
              >
                {post.mediaUrl && post.mediaType === 'video' ? (
                  <SmartVideo
                    pauseThreshold={0.55}
                    src={post.mediaUrl}
                    controls
                    playsInline
                    loop
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : post.mediaUrl ? (
                  <img
                    src={post.mediaUrl}
                    alt={post.title || post.authorName}
                    referrerPolicy="no-referrer"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-[#0F1524] via-[#080C16] to-[#1A1230] flex items-center justify-center">
                    <Play className="w-16 h-16 text-violet-400/40" />
                  </div>
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/35 to-transparent pointer-events-none" />

                <div className="relative z-10 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenAuthor(post.authorType, post.authorUid, post.teamId)}
                      className="flex items-center gap-3 text-left min-w-0"
                    >
                      <MediaAvatar
                        src={post.authorAvatar}
                        alt={post.authorName}
                        size="md"
                        variant={post.authorType}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display font-bold text-white truncate">{post.authorName}</span>
                          {post.authorVerified && <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />}
                        </div>
                        <p className="text-xs text-slate-300 truncate">
                          @{post.authorHandle} · {post.game} · {formatRelativeTime(post.createdAt)}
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
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                          isFollowing
                            ? 'bg-white/15 text-white'
                            : 'bg-violet-600 hover:bg-violet-500 text-white'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>

                  {post.title && <h3 className="font-display text-lg font-bold text-white text-balance">{post.title}</h3>}
                  <p className="text-sm text-slate-200 line-clamp-3">{post.content}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <HypeReactionBar
                      compact
                      currentReaction={userReactions[`${targetType}_${post.postId}`]}
                      breakdown={post.hypeBreakdown}
                      totalCount={post.likesCount}
                      onReact={(key) => handleReelReact(post, key)}
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsId(openCommentsId === post.postId ? null : post.postId)
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-black/55 hover:bg-black/75 border border-white/15 text-xs text-white flex items-center gap-1.5 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span className="font-mono tabular-nums">{post.commentsCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setSharingPost(post)}
                        className="min-h-[40px] px-3 rounded-xl bg-black/55 hover:bg-black/75 border border-white/15 text-xs text-white flex items-center gap-1.5 transition-colors"
                      >
                        <Share2 className="w-4 h-4" />
                        <span className="font-mono tabular-nums">{post.sharesCount}</span>
                      </button>
                    </div>
                  </div>

                  {openCommentsId === post.postId && (
                    <div className="bg-[#0F1524]/95 backdrop-blur-md rounded-xl p-3 border border-white/10">
                      <PostCommentsPanel
                        post={post}
                        currentUid={currentUid}
                        actorName={actorName}
                        actorHandle={actorHandle}
                        actorAvatar={actorAvatar}
                      />
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPosts.map((post) => (
            <PostCard
              key={post.postId}
              post={post}
              currentUid={currentUid}
              actorName={actorName}
              actorHandle={actorHandle}
              actorAvatar={actorAvatar}
              isAdmin={isAdmin}
              userReactions={userReactions}
              followingKeys={followingKeys}
              savedPostIds={savedPostIds}
              commentsOpen={openCommentsId === post.postId}
              highlighted={focusedPostId === post.postId}
              onToggleComments={() =>
                setOpenCommentsId(openCommentsId === post.postId ? null : post.postId)
              }
              onOpenAuthor={onOpenAuthor}
              onShare={(p) => setSharingPost(p)}
              onReport={(p) => setReportingPost(p)}
            />
          ))}
        </div>
      )}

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

      {reportingPost && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl glass-modal p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setReportingPost(null)}
                className="glass-control min-h-[36px] px-3 rounded-xl text-xs font-medium text-slate-200 inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Back
              </button>
              <h3 className="font-display text-base font-bold text-white">Report Post</h3>
            </div>
            <p className="text-xs text-slate-400">
              Reporting content by {reportingPost.authorName}. Moderators review all flags.
            </p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#080C16]/80 border border-white/10 px-3 text-sm text-white"
            >
              <option>Spam or misleading content</option>
              <option>Harassment or hate speech</option>
              <option>Fake recruitment scam</option>
              <option>Inappropriate media</option>
            </select>
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setReportingPost(null)}
                className="glass-control min-h-[44px] px-4 rounded-xl text-sm text-slate-300"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={reportSending}
                className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold"
              >
                {reportSending ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

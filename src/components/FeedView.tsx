import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Flag,
  MessageCircle,
  Play,
  Reply,
  Send,
  Share2,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  HypeReactionKey,
  PlayerProfile,
  Post,
  PostComment,
  Reaction,
  TeamProfile,
} from '../types/esports';
import {
  addComment,
  deletePost,
  formatRelativeTime,
  sharePost,
  subscribeComments,
  submitReport,
  toggleFollow,
  toggleHypeReaction,
  toggleSavePost,
} from '../lib/esportsService';
import { MediaAvatar } from './MediaAvatar';
import { HypeReactionBar } from './HypeReactionBar';

interface FeedViewProps {
  posts: Post[];
  currentUid: string;
  actorName: string;
  actorHandle: string;
  actorAvatar?: string;
  isAdmin: boolean;
  userReactions: Record<string, Reaction>;
  followingKeys: Set<string>;
  savedPostIds: Set<string>;
  onOpenAuthor: (authorType: 'player' | 'team', authorUid: string, teamId?: string) => void;
  onOpenCreate: () => void;
  playersByUid: Record<string, PlayerProfile>;
  teamsById: Record<string, TeamProfile>;
}

const POST_KIND_LABELS: Record<string, string> = {
  text: 'Update',
  image: 'Photo',
  video: 'Video',
  reel: 'Reel',
  highlight: 'Highlight',
  recruitment: 'Recruitment',
  match_result: 'Match Result',
  achievement: 'Achievement',
};

const PostCommentsPanel: React.FC<{
  post: Post;
  currentUid: string;
  actorName: string;
  actorHandle: string;
  actorAvatar?: string;
}> = ({ post, currentUid, actorName, actorHandle, actorAvatar }) => {
  const [comments, setComments] = useState<PostComment[]>([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<PostComment | null>(null);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    return subscribeComments(post.postId, setComments);
  }, [post.postId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true);
    try {
      await addComment({
        post,
        authorUid: currentUid,
        authorName: actorName,
        authorHandle: actorHandle,
        authorAvatar: actorAvatar,
        text,
        parentCommentId: replyTo?.commentId,
        replyToName: replyTo?.authorName,
        parentAuthorUid: replyTo?.authorUid,
      });
      setText('');
      setReplyTo(null);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="pt-4 border-t border-white/10 space-y-3">
      {comments.length === 0 ? (
        <p className="text-xs text-slate-500">No comments yet. Start the discussion.</p>
      ) : (
        <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
          {comments.map((c) => (
            <div
              key={c.commentId}
              className={`flex items-start gap-2.5 ${c.parentCommentId ? 'pl-6' : ''}`}
            >
              <MediaAvatar src={c.authorAvatar} alt={c.authorName} size="xs" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 text-xs">
                  <span className="font-semibold text-white">{c.authorName}</span>
                  <span className="text-slate-500">@{c.authorHandle}</span>
                  <span className="text-slate-600">·</span>
                  <span className="text-slate-500">{formatRelativeTime(c.createdAt)}</span>
                </div>
                <p className="text-sm text-slate-200 mt-0.5 break-words">
                  {c.replyToName && (
                    <span className="text-violet-400 font-medium mr-1">@{c.replyToName}</span>
                  )}
                  {c.text}
                </p>
                <button
                  type="button"
                  onClick={() => setReplyTo(c)}
                  className="mt-1 text-[11px] text-slate-400 hover:text-violet-400 inline-flex items-center gap-1"
                >
                  <Reply className="w-3 h-3" /> Reply
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-2">
        {replyTo && (
          <div className="flex items-center justify-between text-xs text-violet-300 bg-violet-500/10 px-3 py-1.5 rounded-lg">
            <span>Replying to {replyTo.authorName}</span>
            <button type="button" onClick={() => setReplyTo(null)} className="text-slate-400 hover:text-white">
              Cancel
            </button>
          </div>
        )}
        <div className="flex items-center gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={800}
            placeholder={replyTo ? `Reply to ${replyTo.authorName}...` : 'Write a comment...'}
            className="flex-1 min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            aria-label="Send comment"
            className="min-h-[42px] min-w-[44px] px-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white flex items-center justify-center"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};

export const FeedView: React.FC<FeedViewProps> = ({
  posts,
  currentUid,
  actorName,
  actorHandle,
  actorAvatar,
  isAdmin,
  userReactions,
  followingKeys,
  savedPostIds,
  onOpenAuthor,
  onOpenCreate,
}) => {
  const [tab, setTab] = useState<'all' | 'reels' | 'highlights' | 'recruitment' | 'saved'>('all');
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [shareToast, setShareToast] = useState<string | null>(null);
  const [reportingPost, setReportingPost] = useState<Post | null>(null);
  const [reportReason, setReportReason] = useState('Spam or misleading content');
  const [reportSending, setReportSending] = useState(false);

  const filteredPosts = posts.filter((p) => {
    if (tab === 'reels') return p.postKind === 'reel' || p.postKind === 'video';
    if (tab === 'highlights') return p.postKind === 'highlight' || p.postKind === 'match_result' || p.postKind === 'achievement';
    if (tab === 'recruitment') return p.postKind === 'recruitment';
    if (tab === 'saved') return savedPostIds.has(p.postId);
    return true;
  });

  const handleReact = async (post: Post, reactionType: HypeReactionKey) => {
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

  const handleShare = async (post: Post) => {
    await sharePost(post.postId);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(`${window.location.origin}/?post=${post.postId}`).catch(() => {});
    }
    setShareToast(`Shared "${post.title || post.authorName}"`);
    setTimeout(() => setShareToast(null), 2500);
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
      setShareToast('Report submitted to moderation team.');
      setTimeout(() => setShareToast(null), 2500);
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
              onClick={() => setTab(t.id)}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                tab === t.id
                  ? 'bg-violet-600 text-white'
                  : 'bg-[#111625] text-slate-300 border border-white/10 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={onOpenCreate}
          className="hidden sm:inline-flex min-h-[40px] px-4 rounded-xl bg-white text-slate-950 hover:bg-slate-200 text-xs font-bold whitespace-nowrap shrink-0 transition-colors"
        >
          + Publish Post
        </button>
      </div>

      {shareToast && (
        <div className="rounded-xl bg-violet-600/20 border border-violet-500/40 px-4 py-2.5 text-xs font-medium text-violet-200">
          {shareToast}
        </div>
      )}

      {filteredPosts.length === 0 ? (
        <div className="rounded-2xl bg-[#111625] border border-white/10 p-8 text-center space-y-3">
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
            className="min-h-[44px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold"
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
                className="snap-start relative h-[72vh] max-h-[740px] rounded-2xl overflow-hidden bg-[#0B0F1A] border border-white/10 flex flex-col justify-end"
              >
                {post.mediaUrl && post.mediaType === 'video' ? (
                  <video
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
                  <div className="absolute inset-0 bg-gradient-to-br from-[#111625] via-[#0B0F1A] to-[#1a1030] flex items-center justify-center">
                    <Play className="w-16 h-16 text-violet-400/40" />
                  </div>
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent pointer-events-none" />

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
                        className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold shrink-0 ${
                          isFollowing
                            ? 'bg-white/15 text-white'
                            : 'bg-violet-600 hover:bg-violet-500 text-white'
                        }`}
                      >
                        {isFollowing ? 'Following' : 'Follow'}
                      </button>
                    )}
                  </div>

                  {post.title && <h3 className="font-display text-lg font-bold text-white">{post.title}</h3>}
                  <p className="text-sm text-slate-200 line-clamp-3">{post.content}</p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <HypeReactionBar
                      compact
                      currentReaction={userReactions[`${targetType}_${post.postId}`]}
                      breakdown={post.hypeBreakdown}
                      totalCount={post.likesCount}
                      onReact={(key) => handleReact(post, key)}
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setOpenCommentsId(openCommentsId === post.postId ? null : post.postId)
                        }
                        className="min-h-[40px] px-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span className="font-mono tabular-nums">{post.commentsCount}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleShare(post)}
                        className="min-h-[40px] px-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white flex items-center gap-1.5"
                      >
                        <Share2 className="w-4 h-4" />
                        <span className="font-mono tabular-nums">{post.sharesCount}</span>
                      </button>
                    </div>
                  </div>

                  {openCommentsId === post.postId && (
                    <div className="bg-[#111625]/95 backdrop-blur-md rounded-xl p-3 border border-white/10">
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
          {filteredPosts.map((post) => {
            const targetType = post.postKind === 'reel' ? 'reel' : 'post';
            const followTargetId = post.authorType === 'team' && post.teamId ? post.teamId : post.authorUid;
            const followKey = `${post.authorType}_${followTargetId}`;
            const isFollowing = followingKeys.has(followKey);
            const isSaved = savedPostIds.has(post.postId);
            const isSelf = post.authorUid === currentUid;

            return (
              <article
                key={post.postId}
                className="rounded-2xl bg-[#111625] border border-white/[0.08] p-4 sm:p-5 space-y-4"
              >
                <div className="flex items-start justify-between gap-3">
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
                        <span className="font-display font-bold text-white truncate hover:text-violet-300 transition-colors">
                          {post.authorName}
                        </span>
                        {post.authorVerified && <BadgeCheck className="w-4 h-4 text-sky-400 shrink-0" />}
                      </div>
                      <p className="text-xs text-slate-400 truncate">
                        @{post.authorHandle} · {post.game} · {POST_KIND_LABELS[post.postKind] || post.postKind} ·{' '}
                        {formatRelativeTime(post.createdAt)}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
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
                        className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                          isFollowing
                            ? 'bg-white/5 text-slate-300 border border-white/10'
                            : 'bg-violet-600/20 text-violet-300 border border-violet-500/30 hover:bg-violet-600/30'
                        }`}
                      >
                        {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
                        <span className="hidden sm:inline">{isFollowing ? 'Following' : 'Follow'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setReportingPost(post)}
                      aria-label="Report post"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-400 hover:bg-white/5"
                    >
                      <Flag className="w-4 h-4" />
                    </button>

                    {(isSelf || isAdmin) && (
                      <button
                        type="button"
                        onClick={() => deletePost(post.postId)}
                        aria-label="Delete post"
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-400 hover:bg-white/5"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {post.postKind === 'recruitment' && (post.recruitmentRole || post.recruitmentRegion) && (
                  <p className="text-xs font-medium text-sky-400">
                    Open Role: {post.recruitmentRole || 'Any'} · Region: {post.recruitmentRegion || 'Global'}
                  </p>
                )}

                {post.title && <h3 className="font-display text-lg font-bold text-white leading-snug">{post.title}</h3>}
                <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">{post.content}</p>

                {post.mediaUrl && (
                  <div className="rounded-xl overflow-hidden border border-white/10 bg-black">
                    {post.mediaType === 'video' ? (
                      <video src={post.mediaUrl} controls playsInline className="w-full max-h-[440px] object-contain" />
                    ) : (
                      <img
                        src={post.mediaUrl}
                        alt={post.title || post.authorName}
                        referrerPolicy="no-referrer"
                        className="w-full max-h-[440px] object-cover"
                      />
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <HypeReactionBar
                    currentReaction={userReactions[`${targetType}_${post.postId}`]}
                    breakdown={post.hypeBreakdown}
                    totalCount={post.likesCount}
                    onReact={(key) => handleReact(post, key)}
                  />

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setOpenCommentsId(openCommentsId === post.postId ? null : post.postId)
                      }
                      className="min-h-[40px] px-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-xs text-slate-300 flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span className="font-mono tabular-nums">{post.commentsCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleShare(post)}
                      className="min-h-[40px] px-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-xs text-slate-300 flex items-center gap-1.5"
                    >
                      <Share2 className="w-4 h-4" />
                      <span className="font-mono tabular-nums">{post.sharesCount}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleSavePost(currentUid, post.postId, isSaved)}
                      aria-label={isSaved ? 'Unsave post' : 'Save post'}
                      className={`min-h-[40px] min-w-[40px] rounded-xl border flex items-center justify-center transition-colors ${
                        isSaved
                          ? 'bg-sky-500/15 border-sky-500/40 text-sky-400'
                          : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {openCommentsId === post.postId && (
                  <PostCommentsPanel
                    post={post}
                    currentUid={currentUid}
                    actorName={actorName}
                    actorHandle={actorHandle}
                    actorAvatar={actorAvatar}
                  />
                )}
              </article>
            );
          })}
        </div>
      )}

      {reportingPost && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleReportSubmit}
            className="w-full max-w-md rounded-2xl bg-[#111625] border border-white/10 p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-bold text-white">Report Post</h3>
            <p className="text-xs text-slate-400">
              Reporting content by {reportingPost.authorName}. Moderators review all flags.
            </p>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full min-h-[44px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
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
                className="min-h-[44px] px-4 rounded-xl border border-white/10 text-sm text-slate-300"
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

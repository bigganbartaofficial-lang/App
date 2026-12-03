import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Bookmark,
  Flag,
  MessageCircle,
  Reply,
  Send,
  Share2,
  Trash2,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import {
  HypeReactionKey,
  Post,
  PostComment,
  Reaction,
} from '../types/esports';
import {
  addComment,
  deletePost,
  formatRelativeTime,
  subscribeComments,
  toggleFollow,
  toggleHypeReaction,
  toggleSavePost,
} from '../lib/esportsService';
import { MediaAvatar } from './MediaAvatar';
import { HypeReactionBar } from './HypeReactionBar';
import { SmartVideo } from './SmartVideo';

export const POST_KIND_LABELS: Record<string, string> = {
  text: 'Update',
  image: 'Photo',
  video: 'Video',
  reel: 'Reel',
  highlight: 'Highlight',
  recruitment: 'Recruitment',
  match_result: 'Match Result',
  achievement: 'Achievement',
};

export const PostCommentsPanel: React.FC<{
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
    <div className="pt-4 border-t border-white/[0.08] space-y-3">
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
            className="flex-1 min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
          />
          <button
            type="submit"
            disabled={sending || !text.trim()}
            aria-label="Send comment"
            className="min-h-[42px] min-w-[44px] px-3.5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-40 text-white flex items-center justify-center transition-colors"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </form>
    </div>
  );
};

interface PostCardProps {
  post: Post;
  currentUid: string;
  actorName: string;
  actorHandle: string;
  actorAvatar?: string;
  isAdmin: boolean;
  userReactions: Record<string, Reaction>;
  followingKeys: Set<string>;
  savedPostIds: Set<string>;
  commentsOpen: boolean;
  highlighted?: boolean;
  hideFollow?: boolean;
  onToggleComments: () => void;
  onOpenAuthor: (authorType: 'player' | 'team', authorUid: string, teamId?: string) => void;
  onShare: (post: Post) => void;
  onReport?: (post: Post) => void;
}

export const PostCard: React.FC<PostCardProps> = ({
  post,
  currentUid,
  actorName,
  actorHandle,
  actorAvatar,
  isAdmin,
  userReactions,
  followingKeys,
  savedPostIds,
  commentsOpen,
  highlighted = false,
  hideFollow = false,
  onToggleComments,
  onOpenAuthor,
  onShare,
  onReport,
}) => {
  const targetType = post.postKind === 'reel' ? 'reel' : 'post';
  const followTargetId = post.authorType === 'team' && post.teamId ? post.teamId : post.authorUid;
  const followKey = `${post.authorType}_${followTargetId}`;
  const isFollowing = followingKeys.has(followKey);
  const isSaved = savedPostIds.has(post.postId);
  const isSelf = post.authorUid === currentUid;

  const handleReact = async (reactionType: HypeReactionKey) => {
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

  return (
    <article
      id={`post-${post.postId}`}
      className={`rounded-2xl glass-panel p-4 sm:p-5 space-y-4 transition-all ${
        highlighted
          ? 'border-violet-500/60 shadow-[0_0_28px_-10px_rgba(139,92,246,0.5)]'
          : 'hover:border-white/[0.16]'
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          type="button"
          onClick={() => onOpenAuthor(post.authorType, post.authorUid, post.teamId)}
          className="flex items-center gap-3 text-left min-w-0 group"
        >
          <MediaAvatar
            src={post.authorAvatar}
            alt={post.authorName}
            size="md"
            variant={post.authorType}
          />
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display font-bold text-white truncate group-hover:text-violet-300 transition-colors">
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
          {!isSelf && !hideFollow && (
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
              className={`min-h-[38px] px-3 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                isFollowing
                  ? 'bg-white/[0.05] text-slate-300 border border-white/10'
                  : 'bg-violet-600/20 text-violet-300 border border-violet-500/35 hover:bg-violet-600/30'
              }`}
            >
              {isFollowing ? <UserCheck className="w-3.5 h-3.5" /> : <UserPlus className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isFollowing ? 'Following' : 'Follow'}</span>
            </button>
          )}

          {onReport && (
            <button
              type="button"
              onClick={() => onReport(post)}
              aria-label="Report post"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-400 hover:bg-white/5 transition-colors"
            >
              <Flag className="w-4 h-4" />
            </button>
          )}

          {(isSelf || isAdmin) && (
            <button
              type="button"
              onClick={() => deletePost(post.postId)}
              aria-label="Delete post"
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:text-rose-400 hover:bg-white/5 transition-colors"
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

      {post.title && (
        <h3 className="font-display text-lg font-bold text-white leading-snug text-balance">
          {post.title}
        </h3>
      )}
      <p className="text-sm text-slate-200 leading-relaxed whitespace-pre-line">{post.content}</p>

      {post.mediaUrl && (
        <div className="rounded-xl overflow-hidden border border-white/10 bg-black">
          {post.mediaType === 'video' || post.postKind === 'reel' ? (
            post.mediaType === 'video' ? (
              <SmartVideo
                src={post.mediaUrl}
                controls
                playsInline
                preload="metadata"
                className="w-full max-h-[460px] object-contain bg-black"
              />
            ) : (
              <img
                src={post.mediaUrl}
                alt={post.title || post.authorName}
                referrerPolicy="no-referrer"
                className="w-full max-h-[460px] object-cover"
              />
            )
          ) : (
            <img
              src={post.mediaUrl}
              alt={post.title || post.authorName}
              referrerPolicy="no-referrer"
              className="w-full max-h-[460px] object-cover"
            />
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <HypeReactionBar
          currentReaction={userReactions[`${targetType}_${post.postId}`]}
          breakdown={post.hypeBreakdown}
          totalCount={post.likesCount}
          onReact={handleReact}
        />

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleComments}
            className={`min-h-[40px] px-3 rounded-xl border text-xs flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
              commentsOpen
                ? 'bg-violet-500/15 border-violet-500/40 text-violet-200'
                : 'bg-white/[0.03] hover:bg-white/[0.08] border-white/10 text-slate-300'
            }`}
          >
            <MessageCircle className="w-4 h-4" />
            <span className="font-mono tabular-nums">{post.commentsCount}</span>
          </button>

          <button
            type="button"
            onClick={() => onShare(post)}
            className="min-h-[40px] px-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-xs text-slate-300 hover:text-white flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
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

      {commentsOpen && (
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
};

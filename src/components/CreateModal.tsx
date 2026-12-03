import React, { useState } from 'react';
import { ArrowLeft, Film, Image as ImageIcon, Megaphone, Send, Trophy, Upload, X } from 'lucide-react';
import {
  DEFAULT_GAMES,
  ESPORTS_REGIONS,
  PLAYER_ROLES,
  PlayerProfile,
  PostKind,
  TeamProfile,
} from '../types/esports';
import { createPost } from '../lib/esportsService';
import { uploadMediaFile } from '../lib/upload';
import { SmartVideo } from './SmartVideo';

interface CreateModalProps {
  open: boolean;
  onClose: () => void;
  authorUid: string;
  playerProfile: PlayerProfile | null;
  myTeam: TeamProfile | null;
  gameOptions: string[];
  onCreated?: () => void;
}

const POST_KINDS: { key: PostKind; label: string }[] = [
  { key: 'text', label: 'Update' },
  { key: 'image', label: 'Photo' },
  { key: 'video', label: 'Video' },
  { key: 'reel', label: 'Reel' },
  { key: 'highlight', label: 'Highlight' },
  { key: 'recruitment', label: 'Recruiting' },
  { key: 'match_result', label: 'Match Result' },
  { key: 'achievement', label: 'Achievement' },
];

export const CreateModal: React.FC<CreateModalProps> = ({
  open,
  onClose,
  authorUid,
  playerProfile,
  myTeam,
  gameOptions,
  onCreated,
}) => {
  const games = gameOptions.length > 0 ? gameOptions : DEFAULT_GAMES;

  const [publishAs, setPublishAs] = useState<'player' | 'team'>(myTeam && !playerProfile ? 'team' : 'player');
  const [postKind, setPostKind] = useState<PostKind>('text');
  const [game, setGame] = useState(playerProfile?.primaryGame || myTeam?.gameCategory || games[0]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [recruitmentRole, setRecruitmentRole] = useState(PLAYER_ROLES[0]);
  const [recruitmentRegion, setRecruitmentRegion] = useState(ESPORTS_REGIONS[0]);
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'none' | 'image' | 'video'>('none');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleFileChange = async (file: File | undefined) => {
    if (!file) return;
    setError('');
    setUploading(true);
    try {
      const res = await uploadMediaFile(file, file.name);
      setMediaUrl(res.url);
      if (res.mimeType.startsWith('video/')) {
        setMediaType('video');
        if (postKind === 'text' || postKind === 'image') setPostKind('reel');
      } else {
        setMediaType('image');
        if (postKind === 'text') setPostKind('image');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim() || submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const asTeam = publishAs === 'team' && myTeam;
      await createPost({
        authorUid,
        authorType: asTeam ? 'team' : 'player',
        authorName: asTeam ? myTeam.teamName : playerProfile?.ign || playerProfile?.displayName || 'Player',
        authorHandle: asTeam ? myTeam.teamUsername : playerProfile?.username || 'player',
        authorAvatar: asTeam ? myTeam.logoUrl : playerProfile?.avatarUrl,
        authorVerified: asTeam ? myTeam.isVerified : Boolean(playerProfile?.isVerified),
        teamId: asTeam ? myTeam.teamId : undefined,
        postKind,
        game,
        title: title.trim() || undefined,
        content: content.trim(),
        mediaUrl: mediaUrl || undefined,
        mediaType,
        recruitmentRole: postKind === 'recruitment' ? recruitmentRole : undefined,
        recruitmentRegion: postKind === 'recruitment' ? recruitmentRegion : undefined,
      });
      setTitle('');
      setContent('');
      setMediaUrl('');
      setMediaType('none');
      onCreated?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish post.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4">
      <div className="w-full max-w-xl rounded-t-3xl sm:rounded-2xl glass-modal p-5 sm:p-6 space-y-5 max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between gap-2">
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
            {postKind === 'reel' || postKind === 'video' ? (
              <Film className="w-5 h-5 text-violet-400" />
            ) : postKind === 'recruitment' ? (
              <Megaphone className="w-5 h-5 text-sky-400" />
            ) : postKind === 'achievement' || postKind === 'match_result' ? (
              <Trophy className="w-5 h-5 text-amber-400" />
            ) : (
              <ImageIcon className="w-5 h-5 text-violet-400" />
            )}
            <h2 className="font-display text-lg font-bold text-white">Create Post</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="glass-control min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-300 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {myTeam && playerProfile && (
            <div className="flex items-center gap-2 p-1 rounded-xl glass-surface">
              <button
                type="button"
                onClick={() => setPublishAs('player')}
                className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                  publishAs === 'player' ? 'bg-violet-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Post as {playerProfile.ign}
              </button>
              <button
                type="button"
                onClick={() => setPublishAs('team')}
                className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold transition-colors ${
                  publishAs === 'team' ? 'bg-sky-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                Post as {myTeam.teamName}
              </button>
            </div>
          )}

          <div className="flex flex-wrap gap-1.5">
            {POST_KINDS.map((k) => (
              <button
                key={k.key}
                type="button"
                onClick={() => setPostKind(k.key)}
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium transition-colors whitespace-nowrap ${
                  postKind === k.key
                    ? 'bg-violet-600 text-white shadow-[0_6px_18px_-6px_rgba(124,58,237,0.65)]'
                    : 'glass-control text-slate-300 hover:text-white'
                }`}
              >
                {k.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs text-slate-400">Game Title</span>
              <select
                value={game}
                onChange={(e) => setGame(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
              >
                {games.map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs text-slate-400">Headline (Optional)</span>
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={140}
                placeholder="Match win, clutch reel, tryouts..."
                className="w-full min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
              />
            </label>
          </div>

          {postKind === 'recruitment' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Required Role</span>
                <select
                  value={recruitmentRole}
                  onChange={(e) => setRecruitmentRole(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                >
                  {PLAYER_ROLES.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs text-slate-400">Region</span>
                <select
                  value={recruitmentRegion}
                  onChange={(e) => setRecruitmentRegion(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                >
                  {ESPORTS_REGIONS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </label>
            </div>
          )}

          <label className="block space-y-1">
            <span className="text-xs text-slate-400">Content *</span>
            <textarea
              required
              rows={4}
              maxLength={2000}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Share match results, recruitment openings, highlight breakdowns, or scrim updates..."
              className="w-full rounded-xl bg-[#0B0F1A] border border-white/10 p-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-violet-500"
            />
          </label>

          <div className="space-y-2">
            <label className="min-h-[48px] rounded-xl bg-[#0B0F1A] border border-dashed border-white/15 hover:border-violet-500/50 px-4 py-3 flex items-center justify-between cursor-pointer">
              <span className="text-xs text-slate-300 flex items-center gap-2">
                <Upload className="w-4 h-4 text-violet-400" />
                {uploading ? 'Uploading media...' : 'Attach Image or Video / Reel (up to 20 MB)'}
              </span>
              <span className="text-xs text-slate-500">{mediaUrl ? 'Attached' : 'Browse'}</span>
              <input
                type="file"
                accept="image/*,video/*"
                className="hidden"
                onChange={(e) => handleFileChange(e.target.files?.[0])}
              />
            </label>

            {mediaUrl && (
              <div className="relative rounded-xl overflow-hidden border border-white/10 bg-black">
                {mediaType === 'video' ? (
                  <SmartVideo src={mediaUrl} controls className="w-full max-h-60 object-contain" />
                ) : (
                  <img src={mediaUrl} alt="Preview" referrerPolicy="no-referrer" className="w-full max-h-60 object-cover" />
                )}
                <button
                  type="button"
                  onClick={() => {
                    setMediaUrl('');
                    setMediaType('none');
                  }}
                  className="absolute top-2 right-2 p-1.5 rounded-lg bg-black/75 text-white hover:bg-black"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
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
              className="min-h-[44px] px-4 rounded-xl border border-white/10 text-sm text-slate-300 hover:bg-white/5"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting || uploading}
              className="min-h-[44px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold flex items-center gap-2"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Publishing...' : 'Publish'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  Edit3,
  Film,
  LogOut,
  MessageSquare,
  Plus,
  Shield,
  Trash2,
  Trophy,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  COMPETITIVE_LEVELS,
  CompetitiveLevel,
  Conversation,
  DEFAULT_GAMES,
  ESPORTS_REGIONS,
  Friendship,
  PLAYER_AVAILABILITIES,
  PLAYER_ROLES,
  PlayerAvailability,
  PlayerProfile,
  Post,
  Reaction,
  RecruitmentItem,
  RosterRole,
  TeamMember,
  TeamProfile,
} from '../types/esports';
import {
  addTeamMember,
  cancelOrUnfriend,
  getFriendshipId,
  makeId,
  removeTeamMember,
  respondToFriendRequest,
  savePlayerProfile,
  saveTeamProfile,
  sendFriendRequest,
  subscribeTeamMembers,
  submitReport,
  toggleFollow,
  updateRecruitmentStatus,
} from '../lib/esportsService';
import { uploadMediaFile } from '../lib/upload';
import { logoutUser } from '../lib/firebase';
import { MediaAvatar, SafeCover } from './MediaAvatar';
import { PostCard } from './PostCard';
import { ShareModal } from './ShareModal';

interface ProfileViewProps {
  mode: 'player' | 'team';
  player: PlayerProfile | null;
  team: TeamProfile | null;
  currentUid: string;
  actorName: string;
  actorHandle: string;
  actorAvatar?: string;
  actorRole: string;
  isAdmin: boolean;
  myPlayerProfile: PlayerProfile | null;
  myTeam: TeamProfile | null;
  followingKeys: Set<string>;
  friendships: Friendship[];
  userReactions: Record<string, Reaction>;
  savedPostIds: Set<string>;
  posts: Post[];
  conversations: Conversation[];
  playersByUid: Record<string, PlayerProfile>;
  teams: TeamProfile[];
  recruitmentItems: RecruitmentItem[];
  gameOptions: string[];
  isOwnProfile: boolean;
  onOpenAuthor: (authorType: 'player' | 'team', authorUid: string, teamId?: string) => void;
  onMessageUser: (uid: string, name: string, avatar?: string, role?: string) => void;
  onOpenCreate: () => void;
  onCloseModal?: () => void;
  onBack?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  mode,
  player,
  team,
  currentUid,
  actorName,
  actorHandle,
  actorAvatar,
  actorRole,
  isAdmin,
  myPlayerProfile,
  myTeam,
  followingKeys,
  friendships,
  userReactions,
  savedPostIds,
  posts,
  conversations,
  playersByUid,
  teams,
  recruitmentItems,
  gameOptions,
  isOwnProfile,
  onOpenAuthor,
  onMessageUser,
  onOpenCreate,
  onCloseModal,
  onBack,
}) => {
  const games = gameOptions.length > 0 ? gameOptions : DEFAULT_GAMES;
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [editing, setEditing] = useState(false);
  const [addingMember, setAddingMember] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Add Roster Member state
  const [mName, setMName] = useState('');
  const [mIgn, setMIgn] = useState('');
  const [mRosterRole, setMRosterRole] = useState<RosterRole>('main');
  const [mGameRole, setMGameRole] = useState(PLAYER_ROLES[0]);

  // Edit Player Form state
  const [pForm, setPForm] = useState({
    displayName: player?.displayName || '',
    ign: player?.ign || '',
    username: player?.username || '',
    primaryGame: player?.primaryGame || games[0],
    uidInGame: player?.uidInGame || '',
    currentTeamName: player?.currentTeamName || '',
    previousTeams: (player?.previousTeams || []).join(', '),
    preferredRole: player?.preferredRole || PLAYER_ROLES[0],
    competitiveLevel: player?.competitiveLevel || 'Semi-Pro',
    experienceYears: player?.experienceYears || '',
    availability: player?.availability || 'Looking for Team',
    city: player?.city || '',
    country: player?.country || '',
    region: player?.region || ESPORTS_REGIONS[0],
    bio: player?.bio || '',
    achievements: (player?.achievements || []).join('\n'),
    tournamentHistory: (player?.tournamentHistory || []).join('\n'),
    discord: player?.socialLinks?.discord || '',
    twitch: player?.socialLinks?.twitch || '',
    youtube: player?.socialLinks?.youtube || '',
    avatarUrl: player?.avatarUrl || '',
    coverUrl: player?.coverUrl || '',
  });

  // Edit Team Form state
  const [tForm, setTForm] = useState({
    managerName: team?.managerName || '',
    teamName: team?.teamName || '',
    teamUsername: team?.teamUsername || '',
    orgName: team?.orgName || '',
    gameCategory: team?.gameCategory || games[0],
    city: team?.city || '',
    country: team?.country || '',
    region: team?.region || ESPORTS_REGIONS[0],
    establishedDate: team?.establishedDate || '2026',
    competitiveLevel: team?.competitiveLevel || 'Pro',
    isRecruiting: team?.isRecruiting ?? true,
    requiredRoles: (team?.requiredRoles || []).join(', '),
    description: team?.description || '',
    achievements: (team?.achievements || []).join('\n'),
    tournamentResults: (team?.tournamentResults || []).join('\n'),
    discord: team?.socialLinks?.discord || '',
    x: team?.socialLinks?.x || '',
    logoUrl: team?.logoUrl || '',
    coverUrl: team?.coverUrl || '',
  });

  useEffect(() => {
    if (mode === 'team' && team?.teamId) {
      return subscribeTeamMembers(team.teamId, setMembers);
    }
  }, [mode, team?.teamId]);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2800);
  };

  const handleUpload = async (file: File | undefined, target: 'avatar' | 'cover') => {
    if (!file) return;
    setUploading(true);
    try {
      const res = await uploadMediaFile(file, file.name);
      if (mode === 'player') {
        setPForm((prev) => ({
          ...prev,
          [target === 'avatar' ? 'avatarUrl' : 'coverUrl']: res.url,
        }));
      } else {
        setTForm((prev) => ({
          ...prev,
          [target === 'avatar' ? 'logoUrl' : 'coverUrl']: res.url,
        }));
      }
    } finally {
      setUploading(false);
    }
  };

  const handleSavePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!player) return;
    setSaving(true);
    try {
      await savePlayerProfile(
        player.uid,
        {
          displayName: pForm.displayName,
          ign: pForm.ign,
          username: pForm.username,
          avatarUrl: pForm.avatarUrl,
          coverUrl: pForm.coverUrl,
          primaryGame: pForm.primaryGame,
          games: [pForm.primaryGame],
          uidInGame: pForm.uidInGame,
          currentTeamId: player.currentTeamId,
          currentTeamName: pForm.currentTeamName,
          previousTeams: pForm.previousTeams.split(',').map((s) => s.trim()).filter(Boolean),
          preferredRole: pForm.preferredRole,
          competitiveLevel: pForm.competitiveLevel as CompetitiveLevel,
          experienceYears: pForm.experienceYears,
          availability: pForm.availability as PlayerAvailability,
          city: pForm.city,
          country: pForm.country,
          region: pForm.region,
          bio: pForm.bio,
          achievements: pForm.achievements.split('\n').map((s) => s.trim()).filter(Boolean),
          tournamentHistory: pForm.tournamentHistory.split('\n').map((s) => s.trim()).filter(Boolean),
          socialLinks: {
            discord: pForm.discord,
            twitch: pForm.twitch,
            youtube: pForm.youtube,
          },
        },
        false
      );
      setEditing(false);
      showToast('Player profile updated.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const targetTeamId = team?.teamId || makeId('team');
      await saveTeamProfile(
        targetTeamId,
        currentUid,
        {
          managerName: tForm.managerName || actorName,
          teamName: tForm.teamName,
          teamUsername: tForm.teamUsername,
          orgName: tForm.orgName,
          logoUrl: tForm.logoUrl,
          coverUrl: tForm.coverUrl,
          gameCategory: tForm.gameCategory,
          description: tForm.description,
          city: tForm.city,
          country: tForm.country,
          region: tForm.region,
          establishedDate: tForm.establishedDate,
          isRecruiting: tForm.isRecruiting,
          requiredRoles: tForm.requiredRoles.split(',').map((s) => s.trim()).filter(Boolean),
          competitiveLevel: tForm.competitiveLevel as CompetitiveLevel,
          achievements: tForm.achievements.split('\n').map((s) => s.trim()).filter(Boolean),
          tournamentResults: tForm.tournamentResults.split('\n').map((s) => s.trim()).filter(Boolean),
          socialLinks: { discord: tForm.discord, x: tForm.x },
        },
        !team
      );
      setEditing(false);
      showToast('Team profile saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!team || !mName.trim() || !mIgn.trim()) return;
    await addTeamMember(team.teamId, currentUid, {
      displayName: mName,
      ign: mIgn,
      rosterRole: mRosterRole,
      inGameRole: mGameRole,
    });
    setMName('');
    setMIgn('');
    setAddingMember(false);
    showToast('Player added to roster.');
  };

  const playerPosts = useMemo(() => {
    if (mode !== 'player' || !player) return [];
    return posts.filter(
      (p) =>
        !p.isRemoved &&
        p.authorUid === player.uid &&
        (p.authorType === 'player' || !p.teamId)
    );
  }, [mode, player, posts]);

  const teamPosts = useMemo(() => {
    if (mode !== 'team' || !team) return [];
    return posts.filter(
      (p) =>
        !p.isRemoved &&
        (p.teamId === team.teamId ||
          (p.authorUid === team.managerUid &&
            (p.authorType === 'team' || !playersByUid[team.managerUid])))
    );
  }, [mode, team, posts, playersByUid]);

  // Render PLAYER Profile
  if (mode === 'player' && player) {
    const isOwner = player.uid === currentUid;
    const isFollowing = followingKeys.has(`player_${player.uid}`);
    const displayedPostCount = Math.max(player.postsCount, playerPosts.length);
    const friendship = friendships.find(
      (f) => f.friendshipId === getFriendshipId(currentUid, player.uid)
    );
    const isFriend = friendship?.status === 'accepted';
    const isOutgoingReq = friendship?.status === 'pending' && friendship.requesterUid === currentUid;
    const isIncomingReq = friendship?.status === 'pending' && friendship.recipientUid === currentUid;

    return (
      <div className="space-y-5">
        <div className="rounded-2xl glass-panel overflow-hidden shadow-xl">
          <div className="relative h-44 sm:h-56">
            <SafeCover src={player.coverUrl} alt={`${player.ign} Cover`} className="w-full h-full" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D1322] via-[#0D1322]/30 to-black/30" />
            {(onCloseModal || onBack) && (
              <button
                type="button"
                onClick={() => (onCloseModal ? onCloseModal() : onBack?.())}
                aria-label="Go back"
                className="glass-control absolute top-3 left-3 min-h-[38px] px-3 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4 text-violet-300" />
                Back
              </button>
            )}
            {onCloseModal && (
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Close profile"
                className="glass-control absolute top-3 right-3 min-h-[38px] min-w-[38px] rounded-xl text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="px-5 sm:px-6 pb-6 -mt-14 relative space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                <MediaAvatar src={player.avatarUrl} alt={player.ign} size="xl" className="ring-4 ring-[#0F1524]" />
                <div className="pb-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-2xl font-bold text-white text-balance">{player.ign}</h2>
                    {player.isVerified && <BadgeCheck className="w-5 h-5 text-sky-400 shrink-0" />}
                  </div>
                  <p className="text-sm text-slate-300">
                    {player.displayName} · @{player.username}
                  </p>
                  <p className="text-xs text-violet-300 mt-0.5 font-medium">
                    {player.primaryGame} · {player.preferredRole} · {player.competitiveLevel}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isOwner ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditing((v) => !v)}
                      className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {editing ? 'Close Editor' : 'Edit Profile'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenCreate}
                      className="min-h-[40px] px-4 rounded-xl bg-white text-slate-950 hover:bg-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> New Post
                    </button>
                    <button
                      type="button"
                      onClick={() => logoutUser()}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-slate-300 flex items-center gap-1.5 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </>
                ) : (
                  <>
                    {isIncomingReq && friendship ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await respondToFriendRequest({
                              friendship,
                              decision: 'accepted',
                              responderName: actorName,
                              responderAvatar: actorAvatar,
                            });
                            showToast(`You and ${player.ign} are now friends!`);
                          }}
                          className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                        >
                          <Check className="w-4 h-4" /> Accept Friend
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await respondToFriendRequest({
                              friendship,
                              decision: 'declined',
                              responderName: actorName,
                              responderAvatar: actorAvatar,
                            });
                            showToast(`Request declined. ${player.ign} remains your follower.`);
                          }}
                          className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-slate-300 transition-colors"
                        >
                          Decline
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          if (isFriend && friendship) {
                            await cancelOrUnfriend(friendship);
                            showToast(`Unfriended ${player.ign}.`);
                          } else if (isOutgoingReq && friendship) {
                            await cancelOrUnfriend(friendship);
                            showToast('Friend request cancelled. Still following.');
                          } else {
                            await sendFriendRequest({
                              requesterUid: currentUid,
                              requesterName: actorName,
                              requesterAvatar: actorAvatar,
                              recipientUid: player.uid,
                              recipientName: player.ign,
                              recipientAvatar: player.avatarUrl,
                              targetType: 'player',
                              targetId: player.uid,
                              existing: friendship,
                            });
                            showToast(`Friend request sent to ${player.ign}! Following until accepted.`);
                          }
                        }}
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                          isFriend
                            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                            : isOutgoingReq
                            ? 'bg-white/10 border border-white/15 text-slate-200'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        {isFriend ? <Check className="w-4 h-4" /> : <Users className="w-4 h-4" />}
                        {isFriend ? 'Friends' : isOutgoingReq ? 'Request Sent' : 'Add Friend'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        toggleFollow({
                          followerUid: currentUid,
                          followerName: actorName,
                          followerAvatar: actorAvatar,
                          targetType: 'player',
                          targetId: player.uid,
                          targetOwnerUid: player.uid,
                          currentlyFollowing: isFollowing,
                        })
                      }
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                        isFollowing ? 'bg-white/10 text-white' : 'bg-violet-600 hover:bg-violet-500 text-white'
                      }`}
                    >
                      {isFollowing ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                      {isFollowing ? 'Following' : 'Follow'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onMessageUser(player.uid, player.ign, player.avatarUrl, player.preferredRole)
                      }
                      className="min-h-[40px] px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                    >
                      <MessageSquare className="w-4 h-4 text-sky-400" /> Message
                    </button>
                  </>
                )}
              </div>
            </div>

            {toast && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300">
                {toast}
              </div>
            )}

            {/* Stats Row: Visitor sees only Followers & Posts; Owner also sees own metrics */}
            <div
              className={`grid gap-3 pt-4 border-t border-white/[0.08] ${
                isOwner ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2 max-w-md'
              }`}
            >
              <div className="rounded-xl glass-surface px-3.5 py-2.5">
                <p className="font-mono text-xl font-bold text-white tabular-nums">{player.followersCount}</p>
                <p className="text-[11px] text-slate-400">Followers</p>
              </div>
              <div className="rounded-xl glass-surface px-3.5 py-2.5">
                <p className="font-mono text-xl font-bold text-white tabular-nums">{displayedPostCount}</p>
                <p className="text-[11px] text-slate-400">Posts & Reels</p>
              </div>
              {isOwner && (
                <>
                  <div className="rounded-xl glass-surface px-3.5 py-2.5">
                    <p className="font-mono text-xl font-bold text-amber-400 tabular-nums">{player.hypeScore}</p>
                    <p className="text-[11px] text-slate-400">Hype Score</p>
                  </div>
                  <div className="rounded-xl glass-surface px-3.5 py-2.5">
                    <p className="font-mono text-xl font-bold text-sky-400 tabular-nums">{player.profileViews}</p>
                    <p className="text-[11px] text-slate-400">Profile Views</p>
                  </div>
                  <div className="rounded-xl glass-surface px-3.5 py-2.5">
                    <p className="font-mono text-xl font-bold text-rose-400 tabular-nums">{player.hypeCallsReceived}</p>
                    <p className="text-[11px] text-slate-400">Hype Calls</p>
                  </div>
                </>
              )}
            </div>

            {editing ? (
              <form onSubmit={handleSavePlayer} className="space-y-4 pt-4 border-t border-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="glass-control min-h-[36px] px-3 rounded-xl text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-violet-300" />
                    Back to Profile
                  </button>
                  <span className="text-xs font-semibold text-slate-400">Edit Player Details</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={pForm.displayName}
                    onChange={(e) => setPForm({ ...pForm, displayName: e.target.value })}
                    placeholder="Full Name"
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  />
                  <input
                    value={pForm.ign}
                    onChange={(e) => setPForm({ ...pForm, ign: e.target.value })}
                    placeholder="IGN"
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  />
                  <input
                    value={pForm.uidInGame}
                    onChange={(e) => setPForm({ ...pForm, uidInGame: e.target.value })}
                    placeholder="Game UID / ID"
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm font-mono text-white"
                  />
                  <input
                    value={pForm.currentTeamName}
                    onChange={(e) => setPForm({ ...pForm, currentTeamName: e.target.value })}
                    placeholder="Current Team"
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  />
                  <select
                    value={pForm.primaryGame}
                    onChange={(e) => setPForm({ ...pForm, primaryGame: e.target.value })}
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  >
                    {games.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <select
                    value={pForm.preferredRole}
                    onChange={(e) => setPForm({ ...pForm, preferredRole: e.target.value })}
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  >
                    {PLAYER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <select
                    value={pForm.availability}
                    onChange={(e) => setPForm({ ...pForm, availability: e.target.value as PlayerAvailability })}
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  >
                    {PLAYER_AVAILABILITIES.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                  <select
                    value={pForm.competitiveLevel}
                    onChange={(e) => setPForm({ ...pForm, competitiveLevel: e.target.value as CompetitiveLevel })}
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  >
                    {COMPETITIVE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                  <input
                    value={pForm.city}
                    onChange={(e) => setPForm({ ...pForm, city: e.target.value })}
                    placeholder="Area / City (e.g. Mirpur, Dhaka)"
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  />
                  <input
                    value={pForm.country}
                    onChange={(e) => setPForm({ ...pForm, country: e.target.value })}
                    placeholder="Country (e.g. Bangladesh)"
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  />
                </div>

                <textarea
                  rows={2}
                  value={pForm.bio}
                  onChange={(e) => setPForm({ ...pForm, bio: e.target.value })}
                  placeholder="Bio..."
                  className="w-full rounded-xl bg-[#080C16] border border-white/10 p-3 text-sm text-white"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <textarea
                    rows={3}
                    value={pForm.achievements}
                    onChange={(e) => setPForm({ ...pForm, achievements: e.target.value })}
                    placeholder="Achievements (one per line)"
                    className="w-full rounded-xl bg-[#080C16] border border-white/10 p-3 text-xs text-white"
                  />
                  <textarea
                    rows={3}
                    value={pForm.tournamentHistory}
                    onChange={(e) => setPForm({ ...pForm, tournamentHistory: e.target.value })}
                    placeholder="Tournament History (one per line)"
                    className="w-full rounded-xl bg-[#080C16] border border-white/10 p-3 text-xs text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="min-h-[42px] rounded-xl bg-[#080C16] border border-dashed border-white/15 px-3 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                    <span className="flex items-center gap-2"><Upload className="w-4 h-4" /> Update Avatar</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'avatar')} />
                  </label>
                  <label className="min-h-[42px] rounded-xl bg-[#080C16] border border-dashed border-white/15 px-3 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                    <span className="flex items-center gap-2"><Upload className="w-4 h-4" /> Update Cover</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'cover')} />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="min-h-[44px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white"
                >
                  {saving ? 'Saving...' : 'Save Player Profile'}
                </button>
              </form>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-white/[0.08]">
                <div className="space-y-3">
                  <h3 className="font-display text-xs font-bold text-slate-300 uppercase tracking-wider">Details</h3>
                  {player.bio && <p className="text-sm text-slate-200 leading-relaxed">{player.bio}</p>}
                  <div className="space-y-1.5 text-xs text-slate-400">
                    <p>In-Game Name (IGN): <span className="text-white font-medium">{player.ign}</span></p>
                    <p>Game UID: <span className="font-mono text-white">{player.uidInGame || 'Not listed'}</span></p>
                    <p>Game: <span className="text-white">{player.primaryGame}</span></p>
                    <p>
                      Location:{' '}
                      <span className="text-white">
                        {player.city ? `${player.city}, ` : ''}
                        {player.country}
                      </span>
                    </p>
                    {player.currentTeamName && (
                      <p>Current Team: <span className="text-white">{player.currentTeamName}</span></p>
                    )}
                    {player.previousTeams && player.previousTeams.length > 0 && (
                      <p>Previous Teams: <span className="text-slate-200">{player.previousTeams.join(', ')}</span></p>
                    )}
                  </div>
                </div>

                {((player.achievements && player.achievements.length > 0) ||
                  (player.tournamentHistory && player.tournamentHistory.length > 0) ||
                  isOwner) && (
                  <div className="space-y-3">
                    <h3 className="font-display text-xs font-bold text-slate-300 uppercase tracking-wider">Achievements & Tournaments</h3>
                    {player.achievements && player.achievements.length > 0 ? (
                      <ul className="space-y-1.5 text-xs text-slate-300">
                        {player.achievements.map((a, i) => (
                          <li key={i} className="flex items-start gap-2">
                            <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                            <span>{a}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      isOwner && <p className="text-xs text-slate-500">No achievements added yet.</p>
                    )}

                    {player.tournamentHistory && player.tournamentHistory.length > 0 && (
                      <div className="pt-2 space-y-1 text-xs text-slate-400">
                        {player.tournamentHistory.map((t, i) => (
                          <p key={i}>· {t}</p>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* All Posts, Reels & Videos by this Player */}
        <ProfilePostsSection
          profilePosts={playerPosts}
          ownerName={player.ign}
          isOwnProfile={isOwner}
          currentUid={currentUid}
          actorName={actorName}
          actorHandle={actorHandle}
          actorAvatar={actorAvatar}
          actorRole={actorRole}
          isAdmin={isAdmin}
          userReactions={userReactions}
          followingKeys={followingKeys}
          savedPostIds={savedPostIds}
          conversations={conversations}
          playersByUid={playersByUid}
          teams={teams}
          onOpenAuthor={onOpenAuthor}
          onOpenCreate={onOpenCreate}
          onNotify={showToast}
        />

        {isOwnProfile && (
          <FriendsPanel
            friendships={friendships}
            currentUid={currentUid}
            actorName={actorName}
            actorAvatar={actorAvatar}
            playersByUid={playersByUid}
            teams={teams}
            onOpenAuthor={onOpenAuthor}
            onMessageUser={onMessageUser}
            onNotify={showToast}
          />
        )}

        {isOwnProfile && (
          <RecruitmentRequestsPanel items={recruitmentItems} currentUid={currentUid} />
        )}
      </div>
    );
  }

  // Render TEAM Profile
  if (mode === 'team' && team) {
    const isManager = team.managerUid === currentUid;
    const isFollowing = followingKeys.has(`team_${team.teamId}`);
    const friendship = friendships.find(
      (f) => f.friendshipId === getFriendshipId(currentUid, team.managerUid)
    );
    const isFriend = friendship?.status === 'accepted';
    const isOutgoingReq = friendship?.status === 'pending' && friendship.requesterUid === currentUid;
    const isIncomingReq = friendship?.status === 'pending' && friendship.recipientUid === currentUid;

    return (
      <div className="space-y-5">
        <div className="rounded-2xl glass-panel overflow-hidden shadow-xl">
          <div className="relative h-44 sm:h-56">
            <SafeCover src={team.coverUrl} alt={`${team.teamName} Banner`} className="w-full h-full" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#0D1322] via-[#0D1322]/30 to-black/30" />
            {(onCloseModal || onBack) && (
              <button
                type="button"
                onClick={() => (onCloseModal ? onCloseModal() : onBack?.())}
                aria-label="Go back"
                className="glass-control absolute top-3 left-3 min-h-[38px] px-3 rounded-xl text-xs font-semibold text-white flex items-center gap-1.5"
              >
                <ArrowLeft className="w-4 h-4 text-sky-300" />
                Back
              </button>
            )}
            {onCloseModal && (
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Close team profile"
                className="glass-control absolute top-3 right-3 min-h-[38px] min-w-[38px] rounded-xl text-white flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="px-5 sm:px-6 pb-6 -mt-14 relative space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                <MediaAvatar src={team.logoUrl} alt={team.teamName} size="xl" variant="team" className="ring-4 ring-[#0F1524]" />
                <div className="pb-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-2xl font-bold text-white text-balance">{team.teamName}</h2>
                    {team.isVerified && <BadgeCheck className="w-5 h-5 text-sky-400 shrink-0" />}
                  </div>
                  <p className="text-sm text-slate-300">
                    {team.orgName} · @{team.teamUsername}
                  </p>
                  <p className="text-xs text-sky-400 mt-0.5 font-medium">
                    {team.gameCategory} · {team.region} · {team.competitiveLevel} ·{' '}
                    {team.isRecruiting ? 'Recruiting Active' : 'Roster Closed'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {isManager ? (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditing((v) => !v)}
                      className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {editing ? 'Close Editor' : 'Edit Team'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenCreate}
                      className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" /> Post / Recruit
                    </button>
                    {isOwnProfile && (
                      <button
                        type="button"
                        onClick={() => logoutUser()}
                        className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-slate-300 flex items-center gap-1.5 transition-colors"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Sign Out
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    {isIncomingReq && friendship ? (
                      <>
                        <button
                          type="button"
                          onClick={async () => {
                            await respondToFriendRequest({
                              friendship,
                              decision: 'accepted',
                              responderName: actorName,
                              responderAvatar: actorAvatar,
                            });
                            showToast(`You and ${team.teamName} are now friends!`);
                          }}
                          className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                        >
                          <Check className="w-4 h-4" /> Accept Friend
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await respondToFriendRequest({
                              friendship,
                              decision: 'declined',
                              responderName: actorName,
                              responderAvatar: actorAvatar,
                            });
                            showToast(`Request declined. Kept as follower.`);
                          }}
                          className="min-h-[40px] px-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-slate-300 transition-colors"
                        >
                          Decline
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={async () => {
                          if (isFriend && friendship) {
                            await cancelOrUnfriend(friendship);
                            showToast(`Unfriended ${team.teamName}.`);
                          } else if (isOutgoingReq && friendship) {
                            await cancelOrUnfriend(friendship);
                            showToast('Friend request cancelled. Still following.');
                          } else {
                            await sendFriendRequest({
                              requesterUid: currentUid,
                              requesterName: actorName,
                              requesterAvatar: actorAvatar,
                              recipientUid: team.managerUid,
                              recipientName: team.teamName,
                              recipientAvatar: team.logoUrl,
                              targetType: 'team',
                              targetId: team.teamId,
                              existing: friendship,
                            });
                            showToast(`Friend request sent to ${team.teamName}! Following until accepted.`);
                          }
                        }}
                        className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                          isFriend
                            ? 'bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                            : isOutgoingReq
                            ? 'bg-white/10 border border-white/15 text-slate-200'
                            : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                        }`}
                      >
                        {isFriend ? <Check className="w-4 h-4" /> : <Users className="w-4 h-4" />}
                        {isFriend ? 'Friends' : isOutgoingReq ? 'Request Sent' : 'Add Friend'}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        toggleFollow({
                          followerUid: currentUid,
                          followerName: actorName,
                          followerAvatar: actorAvatar,
                          targetType: 'team',
                          targetId: team.teamId,
                          targetOwnerUid: team.managerUid,
                          currentlyFollowing: isFollowing,
                        })
                      }
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                        isFollowing ? 'bg-white/10 text-white' : 'bg-sky-600 hover:bg-sky-500 text-white'
                      }`}
                    >
                      {isFollowing ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                      {isFollowing ? 'Following' : 'Follow Team'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onMessageUser(team.managerUid, team.managerName, team.logoUrl, `${team.teamName} Manager`)
                      }
                      className="min-h-[40px] px-4 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                    >
                      <MessageSquare className="w-4 h-4 text-sky-400" /> Message
                    </button>
                  </>
                )}
              </div>
            </div>

            {toast && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300">
                {toast}
              </div>
            )}

            <div
              className={`grid gap-3 pt-4 border-t border-white/[0.08] ${
                isManager ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 max-w-md'
              }`}
            >
              <div className="rounded-xl glass-surface px-3.5 py-2.5">
                <p className="font-mono text-xl font-bold text-white tabular-nums">{team.followersCount}</p>
                <p className="text-[11px] text-slate-400">Followers</p>
              </div>
              <div className="rounded-xl glass-surface px-3.5 py-2.5">
                <p className="font-mono text-xl font-bold text-white tabular-nums">{teamPosts.length}</p>
                <p className="text-[11px] text-slate-400">Posts & Reels</p>
              </div>
              {isManager && (
                <>
                  <div className="rounded-xl glass-surface px-3.5 py-2.5">
                    <p className="font-mono text-xl font-bold text-amber-400 tabular-nums">{team.hypeScore}</p>
                    <p className="text-[11px] text-slate-400">Hype Score</p>
                  </div>
                  <div className="rounded-xl glass-surface px-3.5 py-2.5">
                    <p className="font-mono text-xl font-bold text-rose-400 tabular-nums">{team.hypeCallsReceived}</p>
                    <p className="text-[11px] text-slate-400">Hype Calls</p>
                  </div>
                </>
              )}
            </div>

            {editing ? (
              <form onSubmit={handleSaveTeam} className="space-y-4 pt-4 border-t border-white/[0.08]">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setEditing(false)}
                    className="glass-control min-h-[36px] px-3 rounded-xl text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 text-sky-300" />
                    Back to Team
                  </button>
                  <span className="text-xs font-semibold text-slate-400">Edit Team Details</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={tForm.teamName}
                    onChange={(e) => setTForm({ ...tForm, teamName: e.target.value })}
                    placeholder="Team Name"
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  />
                  <input
                    value={tForm.orgName}
                    onChange={(e) => setTForm({ ...tForm, orgName: e.target.value })}
                    placeholder="Organization Name"
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  />
                  <select
                    value={tForm.gameCategory}
                    onChange={(e) => setTForm({ ...tForm, gameCategory: e.target.value })}
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  >
                    {games.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <select
                    value={tForm.region}
                    onChange={(e) => setTForm({ ...tForm, region: e.target.value })}
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  >
                    {ESPORTS_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <input
                    value={tForm.city}
                    onChange={(e) => setTForm({ ...tForm, city: e.target.value })}
                    placeholder="Area / City (e.g. Dhanmondi, Dhaka)"
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  />
                  <input
                    value={tForm.country}
                    onChange={(e) => setTForm({ ...tForm, country: e.target.value })}
                    placeholder="Country (e.g. Bangladesh)"
                    className="min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                  />
                </div>

                <label className="flex items-center gap-3 min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tForm.isRecruiting}
                    onChange={(e) => setTForm({ ...tForm, isRecruiting: e.target.checked })}
                    className="accent-sky-500 w-4 h-4"
                  />
                  <span className="text-sm text-slate-200">Recruiting Open</span>
                </label>

                <input
                  value={tForm.requiredRoles}
                  onChange={(e) => setTForm({ ...tForm, requiredRoles: e.target.value })}
                  placeholder="Required Roles (comma separated)"
                  className="w-full min-h-[42px] rounded-xl bg-[#080C16] border border-white/10 px-3 text-sm text-white"
                />

                <textarea
                  rows={2}
                  value={tForm.description}
                  onChange={(e) => setTForm({ ...tForm, description: e.target.value })}
                  placeholder="Team Description..."
                  className="w-full rounded-xl bg-[#080C16] border border-white/10 p-3 text-sm text-white"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="min-h-[42px] rounded-xl bg-[#080C16] border border-dashed border-white/15 px-3 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                    <span className="flex items-center gap-2"><Upload className="w-4 h-4" /> Update Logo</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'avatar')} />
                  </label>
                  <label className="min-h-[42px] rounded-xl bg-[#080C16] border border-dashed border-white/15 px-3 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                    <span className="flex items-center gap-2"><Upload className="w-4 h-4" /> Update Cover</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'cover')} />
                  </label>
                </div>

                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="min-h-[44px] px-5 rounded-xl bg-sky-600 hover:bg-sky-500 text-sm font-semibold text-white"
                >
                  {saving ? 'Saving...' : 'Save Team Info'}
                </button>
              </form>
            ) : (
              <div className="space-y-4 pt-3 border-t border-white/[0.08]">
                <p className="text-sm text-slate-200 leading-relaxed">{team.description}</p>
                {(team.city || team.country) && (
                  <p className="text-xs text-slate-400">
                    Location: <span className="text-white">{team.city ? `${team.city}, ` : ''}{team.country || team.region}</span>
                  </p>
                )}
                {team.requiredRoles && team.requiredRoles.length > 0 && (
                  <p className="text-xs text-sky-300">
                    Open Roles: {team.requiredRoles.join(' · ')}
                  </p>
                )}

                {(isManager || members.length > 0) && (
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between">
                      <h3 className="font-display text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-2">
                        <Users className="w-4 h-4 text-sky-400" /> Official Roster ({members.length})
                      </h3>
                      {isManager && (
                        <button
                          type="button"
                          onClick={() => setAddingMember((v) => !v)}
                          className="min-h-[36px] px-3 rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs font-medium text-white flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> Add Player
                        </button>
                      )}
                    </div>

                    {addingMember && (
                      <form onSubmit={handleAddMember} className="rounded-xl bg-[#080C16] border border-white/10 p-3.5 space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <input
                            required
                            value={mName}
                            onChange={(e) => setMName(e.target.value)}
                            placeholder="Player Full Name"
                            className="min-h-[40px] rounded-xl bg-[#0F1524] border border-white/10 px-3 text-xs text-white"
                          />
                          <input
                            required
                            value={mIgn}
                            onChange={(e) => setMIgn(e.target.value)}
                            placeholder="In-Game Name (IGN)"
                            className="min-h-[40px] rounded-xl bg-[#0F1524] border border-white/10 px-3 text-xs text-white"
                          />
                          <select
                            value={mRosterRole}
                            onChange={(e) => setMRosterRole(e.target.value as RosterRole)}
                            className="min-h-[40px] rounded-xl bg-[#0F1524] border border-white/10 px-3 text-xs text-white"
                          >
                            <option value="owner">Team Owner</option>
                            <option value="manager">Team Manager</option>
                            <option value="main">Main Player</option>
                            <option value="substitute">Substitute Player</option>
                          </select>
                          <select
                            value={mGameRole}
                            onChange={(e) => setMGameRole(e.target.value)}
                            className="min-h-[40px] rounded-xl bg-[#0F1524] border border-white/10 px-3 text-xs text-white"
                          >
                            {PLAYER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                          </select>
                        </div>
                        <button
                          type="submit"
                          className="min-h-[38px] px-4 rounded-xl bg-sky-600 text-xs font-semibold text-white"
                        >
                          Confirm Add to Roster
                        </button>
                      </form>
                    )}

                    {members.length === 0 ? (
                      <p className="text-xs text-slate-500">Roster members have not been listed yet.</p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {members.map((m) => (
                          <div
                            key={m.memberId}
                            className="rounded-xl glass-surface p-3 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <MediaAvatar src={m.avatarUrl} alt={m.ign} size="sm" />
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-white truncate">{m.ign}</p>
                                <p className="text-xs text-slate-400 truncate">
                                  {m.rosterRole.toUpperCase()} · {m.inGameRole || m.displayName}
                                </p>
                              </div>
                            </div>
                            {isManager && (
                              <button
                                type="button"
                                onClick={() => removeTeamMember(team.teamId, m.memberId)}
                                aria-label="Remove roster member"
                                className="p-2 text-slate-500 hover:text-rose-400"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* All Posts, Reels & Videos by this Team */}
        <ProfilePostsSection
          profilePosts={teamPosts}
          ownerName={team.teamName}
          isOwnProfile={isManager}
          currentUid={currentUid}
          actorName={actorName}
          actorHandle={actorHandle}
          actorAvatar={actorAvatar}
          actorRole={actorRole}
          isAdmin={isAdmin}
          userReactions={userReactions}
          followingKeys={followingKeys}
          savedPostIds={savedPostIds}
          conversations={conversations}
          playersByUid={playersByUid}
          teams={teams}
          onOpenAuthor={onOpenAuthor}
          onOpenCreate={onOpenCreate}
          onNotify={showToast}
        />

        {isOwnProfile && (
          <FriendsPanel
            friendships={friendships}
            currentUid={currentUid}
            actorName={actorName}
            actorAvatar={actorAvatar}
            playersByUid={playersByUid}
            teams={teams}
            onOpenAuthor={onOpenAuthor}
            onMessageUser={onMessageUser}
            onNotify={showToast}
          />
        )}

        {isOwnProfile && (
          <RecruitmentRequestsPanel items={recruitmentItems} currentUid={currentUid} />
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl glass-panel p-8 text-center space-y-3">
      {(onCloseModal || onBack) && (
        <div className="flex justify-start">
          <button
            type="button"
            onClick={() => (onCloseModal ? onCloseModal() : onBack?.())}
            className="glass-control min-h-[36px] px-3 rounded-xl text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-violet-300" />
            Back
          </button>
        </div>
      )}
      <Shield className="w-8 h-8 text-sky-400 mx-auto" />
      <p className="font-display text-lg font-semibold text-white">Profile Unavailable</p>
      <p className="text-sm text-slate-400">Select a player or team to view their esports profile.</p>
    </div>
  );
};

const ProfilePostsSection: React.FC<{
  profilePosts: Post[];
  ownerName: string;
  isOwnProfile: boolean;
  currentUid: string;
  actorName: string;
  actorHandle: string;
  actorAvatar?: string;
  actorRole: string;
  isAdmin: boolean;
  userReactions: Record<string, Reaction>;
  followingKeys: Set<string>;
  savedPostIds: Set<string>;
  conversations: Conversation[];
  playersByUid: Record<string, PlayerProfile>;
  teams: TeamProfile[];
  onOpenAuthor: (authorType: 'player' | 'team', authorUid: string, teamId?: string) => void;
  onOpenCreate: () => void;
  onNotify: (msg: string) => void;
}> = ({
  profilePosts,
  ownerName,
  isOwnProfile,
  currentUid,
  actorName,
  actorHandle,
  actorAvatar,
  actorRole,
  isAdmin,
  userReactions,
  followingKeys,
  savedPostIds,
  conversations,
  playersByUid,
  teams,
  onOpenAuthor,
  onOpenCreate,
  onNotify,
}) => {
  const [contentFilter, setContentFilter] = useState<'all' | 'reels_videos' | 'posts'>('all');
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);
  const [sharingPost, setSharingPost] = useState<Post | null>(null);
  const [reportingPost, setReportingPost] = useState<Post | null>(null);
  const [reportReason, setReportReason] = useState('Spam or misleading content');
  const [reportSending, setReportSending] = useState(false);

  const videoReels = useMemo(
    () =>
      profilePosts.filter(
        (p) => p.postKind === 'reel' || p.postKind === 'video' || p.mediaType === 'video'
      ),
    [profilePosts]
  );

  const regularPosts = useMemo(
    () =>
      profilePosts.filter(
        (p) => p.postKind !== 'reel' && p.postKind !== 'video' && p.mediaType !== 'video'
      ),
    [profilePosts]
  );

  const visiblePosts =
    contentFilter === 'reels_videos'
      ? videoReels
      : contentFilter === 'posts'
      ? regularPosts
      : profilePosts;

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
      onNotify('Report submitted to moderation team.');
    } finally {
      setReportSending(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="rounded-2xl glass-panel p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-base font-bold text-white flex items-center gap-2">
            <Film className="w-4 h-4 text-violet-400" />
            Posts, Reels & Videos
          </h3>
          <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
            {profilePosts.length} total published by {ownerName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `All (${profilePosts.length})` },
              { id: 'reels_videos', label: `Reels & Videos (${videoReels.length})` },
              { id: 'posts', label: `Posts (${regularPosts.length})` },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setContentFilter(f.id)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                contentFilter === f.id
                  ? 'bg-violet-600 text-white shadow-[0_6px_18px_-6px_rgba(124,58,237,0.65)]'
                  : 'glass-control text-slate-300 hover:text-white'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {visiblePosts.length === 0 ? (
        <div className="rounded-2xl glass-panel p-8 text-center space-y-3">
          <p className="font-display text-base font-semibold text-white">
            {contentFilter === 'reels_videos'
              ? 'No reels or videos published yet'
              : contentFilter === 'posts'
              ? 'No standard posts published yet'
              : `${ownerName} hasn’t published any posts or reels yet`}
          </p>
          {isOwnProfile && (
            <button
              type="button"
              onClick={onOpenCreate}
              className="min-h-[42px] px-5 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white transition-colors"
            >
              + Create Post or Reel
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post) => (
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
              hideFollow={true}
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
        onShareCompleted={onNotify}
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
    </section>
  );
};

const RecruitmentRequestsPanel: React.FC<{
  items: RecruitmentItem[];
  currentUid: string;
}> = ({ items, currentUid }) => {
  return (
    <div className="rounded-2xl glass-panel p-5 space-y-4">
      <h3 className="font-display text-base font-bold text-white">Recruitment Applications & Invitations</h3>
      {items.length === 0 ? (
        <p className="text-xs text-slate-400">No active recruitment requests yet.</p>
      ) : (
        <div className="space-y-2.5">
          {items.map((item) => {
            const isPending = item.status === 'pending';
            const canAcceptReject =
              isPending &&
              ((item.kind === 'application' && item.managerUid === currentUid) ||
                (item.kind === 'invitation' && item.playerUid === currentUid));
            const canWithdraw =
              isPending &&
              ((item.kind === 'application' && item.playerUid === currentUid) ||
                (item.kind === 'invitation' && item.managerUid === currentUid));

            return (
              <div
                key={item.itemId}
                className="rounded-xl bg-[#080C16] border border-white/[0.08] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-white truncate">
                    {item.kind === 'application'
                      ? `${item.playerIgn} applied to ${item.teamName}`
                      : `${item.teamName} invited ${item.playerIgn}`}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {item.game} · {item.role} · Status:{' '}
                    <span
                      className={
                        item.status === 'accepted'
                          ? 'text-emerald-400 font-semibold'
                          : item.status === 'rejected'
                          ? 'text-rose-400 font-semibold'
                          : 'text-amber-300 font-semibold'
                      }
                    >
                      {item.status}
                    </span>
                  </p>
                  {item.message && <p className="text-xs text-slate-300 mt-1">{item.message}</p>}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {canAcceptReject && (
                    <>
                      <button
                        type="button"
                        onClick={() => updateRecruitmentStatus(item, 'accepted', currentUid)}
                        className="min-h-[36px] px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white flex items-center gap-1"
                      >
                        <Check className="w-3.5 h-3.5" /> Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => updateRecruitmentStatus(item, 'rejected', currentUid)}
                        className="min-h-[36px] px-3 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/30 text-xs font-semibold text-rose-300"
                      >
                        Decline
                      </button>
                    </>
                  )}
                  {canWithdraw && (
                    <button
                      type="button"
                      onClick={() => updateRecruitmentStatus(item, 'withdrawn', currentUid)}
                      className="min-h-[36px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs text-slate-300"
                    >
                      Withdraw
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

const FriendsPanel: React.FC<{
  friendships: Friendship[];
  currentUid: string;
  actorName: string;
  actorAvatar?: string;
  playersByUid: Record<string, PlayerProfile>;
  teams: TeamProfile[];
  onOpenAuthor: (authorType: 'player' | 'team', authorUid: string, teamId?: string) => void;
  onMessageUser: (uid: string, name: string, avatar?: string, role?: string) => void;
  onNotify: (msg: string) => void;
}> = ({
  friendships,
  currentUid,
  actorName,
  actorAvatar,
  playersByUid,
  teams,
  onOpenAuthor,
  onMessageUser,
  onNotify,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);

  const incomingRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.recipientUid === currentUid),
    [friendships, currentUid]
  );

  const acceptedFriends = useMemo(
    () => friendships.filter((f) => f.status === 'accepted'),
    [friendships]
  );

  const outgoingRequests = useMemo(
    () => friendships.filter((f) => f.status === 'pending' && f.requesterUid === currentUid),
    [friendships, currentUid]
  );

  const resolveUser = (uid: string, fallbackName: string, fallbackAvatar?: string) => {
    const player = playersByUid[uid];
    if (player) {
      return {
        name: player.ign || fallbackName,
        subtitle: `${player.primaryGame} · ${player.preferredRole}`,
        avatar: player.avatarUrl || fallbackAvatar,
        authorType: 'player' as const,
        authorUid: uid,
        teamId: undefined,
        roleLabel: 'Player',
      };
    }
    const team = teams.find((t) => t.managerUid === uid);
    if (team) {
      return {
        name: team.teamName || fallbackName,
        subtitle: `${team.gameCategory} · Team Manager`,
        avatar: team.logoUrl || fallbackAvatar,
        authorType: 'team' as const,
        authorUid: uid,
        teamId: team.teamId,
        roleLabel: 'Team Manager',
      };
    }
    return {
      name: fallbackName,
      subtitle: 'Esports Member',
      avatar: fallbackAvatar,
      authorType: 'player' as const,
      authorUid: uid,
      teamId: undefined,
      roleLabel: 'Player',
    };
  };

  const handleDecision = async (f: Friendship, decision: 'accepted' | 'declined') => {
    if (busyId) return;
    setBusyId(f.friendshipId);
    try {
      await respondToFriendRequest({
        friendship: f,
        decision,
        responderName: actorName,
        responderAvatar: actorAvatar,
      });
      onNotify(
        decision === 'accepted'
          ? 'Friend request accepted!'
          : 'Request declined. Kept as follower.'
      );
    } catch {
      onNotify('Could not update friend request.');
    } finally {
      setBusyId(null);
    }
  };

  const handleRemove = async (f: Friendship, successMsg: string) => {
    if (busyId) return;
    setBusyId(f.friendshipId);
    try {
      await cancelOrUnfriend(f);
      onNotify(successMsg);
    } catch {
      onNotify('Could not update friend connection.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="rounded-2xl glass-panel p-5 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserCheck className="w-4 h-4 text-emerald-400" />
          <h3 className="font-display text-base font-bold text-white">
            Friends & Requests
          </h3>
        </div>
        <div className="flex items-center gap-2 text-xs tabular-nums">
          <span className="px-2.5 py-1 rounded-lg bg-[#080C16] border border-white/[0.08] text-slate-300 font-medium">
            {acceptedFriends.length} {acceptedFriends.length === 1 ? 'Friend' : 'Friends'}
          </span>
          {incomingRequests.length > 0 && (
            <span className="px-2.5 py-1 rounded-lg bg-violet-600/20 border border-violet-500/30 text-violet-200 font-semibold">
              {incomingRequests.length} Pending
            </span>
          )}
        </div>
      </div>

      {incomingRequests.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Incoming Friend Requests
          </p>
          <div className="space-y-2">
            {incomingRequests.map((f) => {
              const user = resolveUser(f.requesterUid, f.requesterName, f.requesterAvatar);
              const isBusy = busyId === f.friendshipId;
              return (
                <div
                  key={f.friendshipId}
                  className="rounded-xl bg-[#080C16] border border-violet-500/25 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenAuthor(user.authorType, user.authorUid, user.teamId)}
                    className="flex items-center gap-3 min-w-0 text-left"
                  >
                    <MediaAvatar
                      src={user.avatar}
                      alt={user.name}
                      size="sm"
                      variant={user.authorType === 'team' ? 'team' : 'player'}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{user.name}</p>
                      <p className="text-xs text-slate-400 truncate">
                        {user.subtitle} · Already following you
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDecision(f, 'accepted')}
                      className="min-h-[38px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                    >
                      <Check className="w-3.5 h-3.5" /> Accept
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDecision(f, 'declined')}
                      className="min-h-[38px] px-3.5 rounded-xl bg-rose-600/15 hover:bg-rose-600/25 border border-rose-500/30 disabled:opacity-60 text-xs font-semibold text-rose-200 transition-colors"
                    >
                      Decline (Keep Follower)
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
          Your Friends
        </p>
        {acceptedFriends.length === 0 ? (
          <p className="text-xs text-slate-400">
            No friends added yet. Send a friend request from Discover or any player/team profile.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {acceptedFriends.map((f) => {
              const otherIsRecipient = f.requesterUid === currentUid;
              const otherUid = otherIsRecipient ? f.recipientUid : f.requesterUid;
              const fallbackName = otherIsRecipient ? f.recipientName : f.requesterName;
              const fallbackAvatar = otherIsRecipient ? f.recipientAvatar : f.requesterAvatar;
              const user = resolveUser(otherUid, fallbackName, fallbackAvatar);
              const isBusy = busyId === f.friendshipId;

              return (
                <div
                  key={f.friendshipId}
                  className="rounded-xl bg-[#080C16] border border-white/[0.08] p-3 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenAuthor(user.authorType, user.authorUid, user.teamId)}
                    className="flex items-center gap-3 min-w-0 text-left"
                  >
                    <MediaAvatar
                      src={user.avatar}
                      alt={user.name}
                      size="sm"
                      variant={user.authorType === 'team' ? 'team' : 'player'}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-white truncate">{user.name}</p>
                      <p className="text-xs text-slate-400 truncate">{user.subtitle}</p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onMessageUser(otherUid, user.name, user.avatar, user.roleLabel)}
                      aria-label={`Message ${user.name}`}
                      className="min-h-[36px] min-w-[36px] rounded-xl bg-white/[0.05] hover:bg-white/10 border border-white/10 text-slate-200 flex items-center justify-center transition-colors"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRemove(f, 'Removed from friends. Follower link remains.')}
                      className="min-h-[36px] px-2.5 rounded-xl bg-white/[0.04] hover:bg-rose-500/15 border border-white/10 hover:border-rose-500/30 text-xs text-slate-300 hover:text-rose-200 transition-colors"
                    >
                      Unfriend
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {outgoingRequests.length > 0 && (
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Sent Requests ({outgoingRequests.length})
          </p>
          <div className="space-y-2">
            {outgoingRequests.map((f) => {
              const user = resolveUser(f.recipientUid, f.recipientName, f.recipientAvatar);
              const isBusy = busyId === f.friendshipId;
              return (
                <div
                  key={f.friendshipId}
                  className="rounded-xl bg-[#080C16] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <button
                    type="button"
                    onClick={() => onOpenAuthor(user.authorType, user.authorUid, user.teamId)}
                    className="flex items-center gap-2.5 min-w-0 text-left"
                  >
                    <MediaAvatar
                      src={user.avatar}
                      alt={user.name}
                      size="sm"
                      variant={user.authorType === 'team' ? 'team' : 'player'}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                      <p className="text-[11px] text-slate-400 truncate">Pending · Following</p>
                    </div>
                  </button>
                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => handleRemove(f, 'Request cancelled. You remain a follower.')}
                    className="min-h-[34px] px-3 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-xs text-slate-300 shrink-0"
                  >
                    Cancel
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};


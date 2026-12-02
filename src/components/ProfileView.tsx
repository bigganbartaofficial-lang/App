import React, { useEffect, useState } from 'react';
import {
  BadgeCheck,
  Check,
  Edit3,
  Flame,
  LogOut,
  MessageSquare,
  Plus,
  Send,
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
  DEFAULT_GAMES,
  ESPORTS_REGIONS,
  HypeReactionKey,
  PLAYER_AVAILABILITIES,
  PLAYER_ROLES,
  PlayerAvailability,
  PlayerProfile,
  Reaction,
  RecruitmentItem,
  RosterRole,
  TeamMember,
  TeamProfile,
} from '../types/esports';
import {
  addTeamMember,
  createRecruitmentItem,
  makeId,
  removeTeamMember,
  savePlayerProfile,
  saveTeamProfile,
  subscribeTeamMembers,
  toggleFollow,
  toggleHypeReaction,
  updateRecruitmentStatus,
} from '../lib/esportsService';
import { uploadMediaFile } from '../lib/upload';
import { logoutUser } from '../lib/firebase';
import { MediaAvatar, SafeCover } from './MediaAvatar';
import { HypeReactionBar } from './HypeReactionBar';

interface ProfileViewProps {
  mode: 'player' | 'team';
  player: PlayerProfile | null;
  team: TeamProfile | null;
  currentUid: string;
  actorName: string;
  actorAvatar?: string;
  myPlayerProfile: PlayerProfile | null;
  myTeam: TeamProfile | null;
  followingKeys: Set<string>;
  userReactions: Record<string, Reaction>;
  recruitmentItems: RecruitmentItem[];
  gameOptions: string[];
  isOwnProfile: boolean;
  onMessageUser: (uid: string, name: string, avatar?: string, role?: string) => void;
  onHypeCall: (target: {
    targetType: 'player' | 'team';
    targetId: string;
    targetOwnerUid: string;
    targetName: string;
  }) => void;
  onOpenCreate: () => void;
  onCloseModal?: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  mode,
  player,
  team,
  currentUid,
  actorName,
  actorAvatar,
  myPlayerProfile,
  myTeam,
  followingKeys,
  userReactions,
  recruitmentItems,
  gameOptions,
  isOwnProfile,
  onMessageUser,
  onHypeCall,
  onOpenCreate,
  onCloseModal,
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

  // Render PLAYER Profile
  if (mode === 'player' && player) {
    const isOwner = player.uid === currentUid;
    const isFollowing = followingKeys.has(`player_${player.uid}`);
    const playerReaction = userReactions[`player_${player.uid}`];

    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-[#111625] border border-white/[0.08] overflow-hidden">
          <div className="relative h-40 sm:h-52">
            <SafeCover src={player.coverUrl} alt={`${player.ign} Cover`} className="w-full h-full" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111625] via-transparent to-black/30" />
            {onCloseModal && (
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Close profile"
                className="absolute top-3 right-3 min-h-[40px] min-w-[40px] rounded-xl bg-black/60 text-white flex items-center justify-center hover:bg-black"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="px-5 sm:px-6 pb-6 -mt-12 relative space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                <MediaAvatar src={player.avatarUrl} alt={player.ign} size="xl" className="ring-4 ring-[#111625]" />
                <div className="pb-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-2xl font-bold text-white">{player.ign}</h2>
                    {player.isVerified && <BadgeCheck className="w-5 h-5 text-sky-400" />}
                  </div>
                  <p className="text-sm text-slate-300">
                    {player.displayName} · @{player.username}
                  </p>
                  <p className="text-xs text-violet-400 mt-0.5">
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
                      className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {editing ? 'Close Editor' : 'Edit Profile'}
                    </button>
                    <button
                      type="button"
                      onClick={() => logoutUser()}
                      className="min-h-[40px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-300 flex items-center gap-1.5"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Sign Out
                    </button>
                  </>
                ) : (
                  <>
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
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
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
                      className="min-h-[40px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-4 h-4 text-sky-400" /> Message
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onHypeCall({
                          targetType: 'player',
                          targetId: player.uid,
                          targetOwnerUid: player.uid,
                          targetName: player.ign,
                        })
                      }
                      className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      <Flame className="w-4 h-4" /> Hype Call
                    </button>
                    {myTeam && (
                      <button
                        type="button"
                        onClick={async () => {
                          await createRecruitmentItem({
                            kind: 'invitation',
                            team: myTeam,
                            player,
                            role: player.preferredRole,
                            message: `Direct roster invite from ${myTeam.teamName}.`,
                            actorUid: currentUid,
                          });
                          showToast(`Invited ${player.ign} to ${myTeam.teamName}!`);
                        }}
                        className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white flex items-center gap-1.5"
                      >
                        <Send className="w-3.5 h-3.5" /> Invite to Team
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {toast && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300">
                {toast}
              </div>
            )}

            {/* Stats Row */}
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 pt-2 border-t border-white/10">
              <div>
                <p className="font-mono text-xl font-bold text-white tabular-nums">{player.followersCount}</p>
                <p className="text-xs text-slate-400">Followers</p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold text-white tabular-nums">{player.postsCount}</p>
                <p className="text-xs text-slate-400">Posts</p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold text-violet-400 tabular-nums">{player.hypeScore}</p>
                <p className="text-xs text-slate-400">Hype Reactions</p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold text-sky-400 tabular-nums">{player.profileViews}</p>
                <p className="text-xs text-slate-400">Profile Views</p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold text-rose-400 tabular-nums">{player.hypeCallsReceived}</p>
                <p className="text-xs text-slate-400">Hype Calls</p>
              </div>
            </div>

            {!isOwner && (
              <HypeReactionBar
                currentReaction={playerReaction}
                totalCount={player.hypeScore}
                onReact={(key: HypeReactionKey) =>
                  toggleHypeReaction({
                    targetType: 'player',
                    targetId: player.uid,
                    targetOwnerUid: player.uid,
                    userId: currentUid,
                    actorName,
                    actorAvatar,
                    reactionType: key,
                    currentReaction: playerReaction,
                  })
                }
              />
            )}

            {editing ? (
              <form onSubmit={handleSavePlayer} className="space-y-4 pt-4 border-t border-white/10">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={pForm.displayName}
                    onChange={(e) => setPForm({ ...pForm, displayName: e.target.value })}
                    placeholder="Full Name"
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  />
                  <input
                    value={pForm.ign}
                    onChange={(e) => setPForm({ ...pForm, ign: e.target.value })}
                    placeholder="IGN"
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  />
                  <input
                    value={pForm.uidInGame}
                    onChange={(e) => setPForm({ ...pForm, uidInGame: e.target.value })}
                    placeholder="Game UID / ID"
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm font-mono text-white"
                  />
                  <input
                    value={pForm.currentTeamName}
                    onChange={(e) => setPForm({ ...pForm, currentTeamName: e.target.value })}
                    placeholder="Current Team"
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  />
                  <select
                    value={pForm.primaryGame}
                    onChange={(e) => setPForm({ ...pForm, primaryGame: e.target.value })}
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  >
                    {games.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <select
                    value={pForm.preferredRole}
                    onChange={(e) => setPForm({ ...pForm, preferredRole: e.target.value })}
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  >
                    {PLAYER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                  <select
                    value={pForm.availability}
                    onChange={(e) => setPForm({ ...pForm, availability: e.target.value as PlayerAvailability })}
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  >
                    {PLAYER_AVAILABILITIES.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                  <select
                    value={pForm.competitiveLevel}
                    onChange={(e) => setPForm({ ...pForm, competitiveLevel: e.target.value as CompetitiveLevel })}
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  >
                    {COMPETITIVE_LEVELS.map((l) => <option key={l} value={l}>{l}</option>)}
                  </select>
                </div>

                <textarea
                  rows={2}
                  value={pForm.bio}
                  onChange={(e) => setPForm({ ...pForm, bio: e.target.value })}
                  placeholder="Bio..."
                  className="w-full rounded-xl bg-[#0B0F1A] border border-white/10 p-3 text-sm text-white"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <textarea
                    rows={3}
                    value={pForm.achievements}
                    onChange={(e) => setPForm({ ...pForm, achievements: e.target.value })}
                    placeholder="Achievements (one per line)"
                    className="w-full rounded-xl bg-[#0B0F1A] border border-white/10 p-3 text-xs text-white"
                  />
                  <textarea
                    rows={3}
                    value={pForm.tournamentHistory}
                    onChange={(e) => setPForm({ ...pForm, tournamentHistory: e.target.value })}
                    placeholder="Tournament History (one per line)"
                    className="w-full rounded-xl bg-[#0B0F1A] border border-white/10 p-3 text-xs text-white"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-dashed border-white/15 px-3 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                    <span className="flex items-center gap-2"><Upload className="w-4 h-4" /> Update Avatar</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'avatar')} />
                  </label>
                  <label className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-dashed border-white/15 px-3 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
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
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-3 border-t border-white/10">
                <div className="space-y-3">
                  <h3 className="font-display text-sm font-bold text-white uppercase tracking-wider">Competitive Bio</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">{player.bio || 'Ready for competitive roster trials.'}</p>
                  <div className="space-y-1.5 text-xs text-slate-400">
                    <p>UID / Player ID: <span className="font-mono text-white">{player.uidInGame || 'Not listed'}</span></p>
                    <p>Availability: <span className="text-emerald-400 font-medium">{player.availability}</span></p>
                    <p>Region & Country: <span className="text-white">{player.region} · {player.country}</span></p>
                    <p>Experience: <span className="text-white">{player.experienceYears || '1+ Years'}</span></p>
                    <p>Current Team: <span className="text-white">{player.currentTeamName || 'Free Agent'}</span></p>
                    {player.previousTeams && player.previousTeams.length > 0 && (
                      <p>Previous Teams: <span className="text-slate-200">{player.previousTeams.join(', ')}</span></p>
                    )}
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="font-display text-sm font-bold text-white uppercase tracking-wider">Achievements & Tournaments</h3>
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
                    <p className="text-xs text-slate-500">No achievements added yet.</p>
                  )}

                  {player.tournamentHistory && player.tournamentHistory.length > 0 && (
                    <div className="pt-2 space-y-1 text-xs text-slate-400">
                      {player.tournamentHistory.map((t, i) => (
                        <p key={i}>· {t}</p>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Recruitment Invitations & Applications */}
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
    const teamReaction = userReactions[`team_${team.teamId}`];

    return (
      <div className="space-y-5">
        <div className="rounded-2xl bg-[#111625] border border-white/[0.08] overflow-hidden">
          <div className="relative h-40 sm:h-52">
            <SafeCover src={team.coverUrl} alt={`${team.teamName} Banner`} className="w-full h-full" />
            <div className="absolute inset-0 bg-gradient-to-t from-[#111625] via-transparent to-black/30" />
            {onCloseModal && (
              <button
                type="button"
                onClick={onCloseModal}
                aria-label="Close team profile"
                className="absolute top-3 right-3 min-h-[40px] min-w-[40px] rounded-xl bg-black/60 text-white flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>

          <div className="px-5 sm:px-6 pb-6 -mt-12 relative space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="flex items-end gap-4">
                <MediaAvatar src={team.logoUrl} alt={team.teamName} size="xl" variant="team" className="ring-4 ring-[#111625]" />
                <div className="pb-1">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-2xl font-bold text-white">{team.teamName}</h2>
                    {team.isVerified && <BadgeCheck className="w-5 h-5 text-sky-400" />}
                  </div>
                  <p className="text-sm text-slate-300">
                    {team.orgName} · @{team.teamUsername}
                  </p>
                  <p className="text-xs text-sky-400 mt-0.5">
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
                      className="min-h-[40px] px-4 rounded-xl bg-sky-600 hover:bg-sky-500 text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {editing ? 'Close Editor' : 'Edit Team'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenCreate}
                      className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white"
                    >
                      + Recruitment Post
                    </button>
                    {isOwnProfile && (
                      <button
                        type="button"
                        onClick={() => logoutUser()}
                        className="min-h-[40px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-slate-300 flex items-center gap-1.5"
                      >
                        <LogOut className="w-3.5 h-3.5" /> Sign Out
                      </button>
                    )}
                  </>
                ) : (
                  <>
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
                      className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold flex items-center gap-1.5 ${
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
                      className="min-h-[40px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      <MessageSquare className="w-4 h-4 text-sky-400" /> Message Manager
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onHypeCall({
                          targetType: 'team',
                          targetId: team.teamId,
                          targetOwnerUid: team.managerUid,
                          targetName: team.teamName,
                        })
                      }
                      className="min-h-[40px] px-4 rounded-xl bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white flex items-center gap-1.5"
                    >
                      <Flame className="w-4 h-4" /> Hype Call
                    </button>
                    {myPlayerProfile && team.isRecruiting && (
                      <button
                        type="button"
                        onClick={async () => {
                          await createRecruitmentItem({
                            kind: 'application',
                            team,
                            player: myPlayerProfile,
                            role: myPlayerProfile.preferredRole,
                            message: `Applying to ${team.teamName} (${myPlayerProfile.preferredRole})`,
                            actorUid: currentUid,
                          });
                          showToast(`Application submitted to ${team.teamName}!`);
                        }}
                        className="min-h-[40px] px-4 rounded-xl bg-violet-600 hover:bg-violet-500 text-xs font-semibold text-white"
                      >
                        Join Team / Apply
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {toast && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs text-emerald-300">
                {toast}
              </div>
            )}

            <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10">
              <div>
                <p className="font-mono text-xl font-bold text-white tabular-nums">{team.followersCount}</p>
                <p className="text-xs text-slate-400">Followers</p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold text-sky-400 tabular-nums">{team.hypeScore}</p>
                <p className="text-xs text-slate-400">Hype Score</p>
              </div>
              <div>
                <p className="font-mono text-xl font-bold text-rose-400 tabular-nums">{team.hypeCallsReceived}</p>
                <p className="text-xs text-slate-400">Hype Calls</p>
              </div>
            </div>

            {!isManager && (
              <HypeReactionBar
                currentReaction={teamReaction}
                totalCount={team.hypeScore}
                onReact={(key: HypeReactionKey) =>
                  toggleHypeReaction({
                    targetType: 'team',
                    targetId: team.teamId,
                    targetOwnerUid: team.managerUid,
                    userId: currentUid,
                    actorName,
                    actorAvatar,
                    reactionType: key,
                    currentReaction: teamReaction,
                  })
                }
              />
            )}

            {editing ? (
              <form onSubmit={handleSaveTeam} className="space-y-4 pt-4 border-t border-white/10">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <input
                    value={tForm.teamName}
                    onChange={(e) => setTForm({ ...tForm, teamName: e.target.value })}
                    placeholder="Team Name"
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  />
                  <input
                    value={tForm.orgName}
                    onChange={(e) => setTForm({ ...tForm, orgName: e.target.value })}
                    placeholder="Organization Name"
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  />
                  <select
                    value={tForm.gameCategory}
                    onChange={(e) => setTForm({ ...tForm, gameCategory: e.target.value })}
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  >
                    {games.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                  <select
                    value={tForm.region}
                    onChange={(e) => setTForm({ ...tForm, region: e.target.value })}
                    className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                  >
                    {ESPORTS_REGIONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </div>

                <label className="flex items-center gap-3 min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3.5 cursor-pointer">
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
                  className="w-full min-h-[42px] rounded-xl bg-[#0B0F1A] border border-white/10 px-3 text-sm text-white"
                />

                <textarea
                  rows={2}
                  value={tForm.description}
                  onChange={(e) => setTForm({ ...tForm, description: e.target.value })}
                  placeholder="Team Description..."
                  className="w-full rounded-xl bg-[#0B0F1A] border border-white/10 p-3 text-sm text-white"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-dashed border-white/15 px-3 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
                    <span className="flex items-center gap-2"><Upload className="w-4 h-4" /> Update Logo</span>
                    <input type="file" accept="image/*" className="hidden" onChange={(e) => handleUpload(e.target.files?.[0], 'avatar')} />
                  </label>
                  <label className="min-h-[42px] rounded-xl bg-[#0B0F1A] border border-dashed border-white/15 px-3 flex items-center justify-between text-xs text-slate-300 cursor-pointer">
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
              <div className="space-y-4 pt-3 border-t border-white/10">
                <p className="text-sm text-slate-300 leading-relaxed">{team.description}</p>
                {team.requiredRoles && team.requiredRoles.length > 0 && (
                  <p className="text-xs text-sky-300">
                    Open Roles: {team.requiredRoles.join(' · ')}
                  </p>
                )}

                {/* Team Roster Section */}
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-white uppercase tracking-wider flex items-center gap-2">
                      <Users className="w-4 h-4 text-sky-400" /> Official Roster ({members.length})
                    </h3>
                    {isManager && (
                      <button
                        type="button"
                        onClick={() => setAddingMember((v) => !v)}
                        className="min-h-[36px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-white flex items-center gap-1"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Player
                      </button>
                    )}
                  </div>

                  {addingMember && (
                    <form onSubmit={handleAddMember} className="rounded-xl bg-[#0B0F1A] border border-white/10 p-3.5 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <input
                          required
                          value={mName}
                          onChange={(e) => setMName(e.target.value)}
                          placeholder="Player Full Name"
                          className="min-h-[40px] rounded-xl bg-[#111625] border border-white/10 px-3 text-xs text-white"
                        />
                        <input
                          required
                          value={mIgn}
                          onChange={(e) => setMIgn(e.target.value)}
                          placeholder="In-Game Name (IGN)"
                          className="min-h-[40px] rounded-xl bg-[#111625] border border-white/10 px-3 text-xs text-white"
                        />
                        <select
                          value={mRosterRole}
                          onChange={(e) => setMRosterRole(e.target.value as RosterRole)}
                          className="min-h-[40px] rounded-xl bg-[#111625] border border-white/10 px-3 text-xs text-white"
                        >
                          <option value="owner">Team Owner</option>
                          <option value="manager">Team Manager</option>
                          <option value="main">Main Player</option>
                          <option value="substitute">Substitute Player</option>
                        </select>
                        <select
                          value={mGameRole}
                          onChange={(e) => setMGameRole(e.target.value)}
                          className="min-h-[40px] rounded-xl bg-[#111625] border border-white/10 px-3 text-xs text-white"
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
                          className="rounded-xl bg-[#0B0F1A] border border-white/[0.08] p-3 flex items-center justify-between gap-3"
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
              </div>
            )}
          </div>
        </div>

        {isOwnProfile && (
          <RecruitmentRequestsPanel items={recruitmentItems} currentUid={currentUid} />
        )}
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-[#111625] border border-white/10 p-8 text-center space-y-3">
      <Shield className="w-8 h-8 text-sky-400 mx-auto" />
      <p className="font-display text-lg font-semibold text-white">Profile Unavailable</p>
      <p className="text-sm text-slate-400">Select a player or team to view their esports profile.</p>
    </div>
  );
};

const RecruitmentRequestsPanel: React.FC<{
  items: RecruitmentItem[];
  currentUid: string;
}> = ({ items, currentUid }) => {
  return (
    <div className="rounded-2xl bg-[#111625] border border-white/[0.08] p-5 space-y-4">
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
                className="rounded-xl bg-[#0B0F1A] border border-white/[0.08] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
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
